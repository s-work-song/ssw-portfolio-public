"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { isPortfolioTargetReady } from "../../portfolio-tools/viewTargetVisibility";
import { resolvePortfolioNavigationTarget } from "../../portfolio-tools/experimentNavigation";
import type { PortfolioUiToolExecutor } from "../../portfolio-tools/portfolioUiToolExecutor";
import { chatDockFitsViewport, type PortfolioChoiceSetting } from "../../portfolio-tools/schema";
import { readPortfolioViewState } from "../../webmcp/portfolioView";
import {
  closeChatSession,
  createChatSession,
  streamChatToolResults,
  streamChatTurn,
  type ChatSession,
} from "../transport/api";
import { logChatFailureLocally } from "../transport/chatFailure";
import { ACTION_LABELS, SETTINGS_WEBMCP_GUIDE } from "../constants";
import { StreamRenderQueue } from "../streaming/streamRenderQueue";
import type { ChatTurnApi } from "../workflow/chatTurn";
import type { AudienceChoice, ChatAvailability, ChatMessage, ChatUiSettings } from "../types";
import {
  createChatTurnLifecycle,
  initialMessages,
  observeChatNavigationArrival,
  type ChatTurnEnvironment,
  type PendingTurn,
} from "./chatTurnLifecycle";
import type { ChatSharedRefs } from "./useChatSharedRefs";
import { getBasePath } from "../../../lib/env";

/** 턴 진행에 쓰는 서버 API 묶음이다. 테스트에서 갈아 끼울 수 있도록 한 객체로 모은다. */
const CHAT_TURN_API: ChatTurnApi = {
  createSession: createChatSession,
  streamTurn: streamChatTurn,
  streamToolResults: streamChatToolResults,
};

interface UseChatSessionTurnOptions {
  shared: ChatSharedRefs;
  availability: ChatAvailability;
  reportAvailability: ChatTurnEnvironment["reportAvailability"];
  streamingEnabled: boolean;
  executePortfolioUiTool: PortfolioUiToolExecutor;
  uiSettingsRef: RefObject<ChatUiSettings | null>;
}

/**
 * 서버 채팅 세션과 질문 수명(전송·스트리밍·중단·재시도·429 쿨다운·새 대화)을 Provider에 묶는다.
 *
 * 수명 모듈(chatTurnLifecycle)은 ref·상태 setter·브라우저를 받아 만든다. 수명 상태는 모두 ref에
 * 있어 부를 때마다 묶어도 같은 일을 하고, 렌더 중에는 만들지 않는다. 렌더마다 달라지는
 * 값(스트리밍 사용 여부·연결 상태)은 각 명령이 그 렌더의 값으로 넘긴다. 늦게 도착한 응답은
 * 모듈이 abortRef의 컨트롤러로 걸러 낸다.
 *
 * 대화 이력은 서버 채팅(메인·작업 세션)이 보관한다. 브라우저는 접근 권한만 메모리에 둔다.
 * 탭을 닫거나 다른 사이트로 떠나면(pagehide) 서버 채팅을 닫고, 언마운트 때 진행 중인 요청·
 * 렌더 큐·재시도 타이머·도구 결과 감시자를 걷는다.
 */
export function useChatSessionTurn({
  shared, availability, reportAvailability, streamingEnabled, executePortfolioUiTool, uiSettingsRef,
}: UseChatSessionTurnOptions) {
  const [isLoading, setIsLoading] = useState(false);
  /** 429 등으로 재시도까지 남은 초다. 0이면 바로 재시도할 수 있다. */
  const [retryWaitSeconds, setRetryWaitSeconds] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [audience, setAudience] = useState<AudienceChoice | null>(null);
  const idRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const renderQueueRef = useRef<StreamRenderQueue | null>(null);
  const inFlightRef = useRef(false);
  const stopRequestedRef = useRef(false);
  const retryRef = useRef<PendingTurn | null>(null);
  const sessionRef = useRef<ChatSession | null>(null);
  /** 페이지를 떠날 때 채팅을 닫았는지다. 뒤로가기로 화면이 복원돼도 서버 대화는 이어지지 않는다. */
  const sessionClosedOnPageHideRef = useRef(false);
  const retryWaitTimerRef = useRef<number | null>(null);
  const retryWaitDeadlineRef = useRef(0);
  /** 서버 not-before는 중단·새 대화와 독립적이며 이 Provider 마운트 동안 유지한다. */
  const requestCooldownDeadlineRef = useRef(0);
  /** 렌더 사이클과 무관하게 최신 대화를 읽기 위한 참조다. */
  const messagesRef = useRef<ChatMessage[]>(messages);
  /** 아직 결말이 나지 않은 도구 결과 감시자들의 정리 함수다. */
  const toolResultWatchersRef = useRef<Set<() => void>>(new Set());

  /**
   * 말풍선에 붙일 고유 id를 만든다.
   *
   * 렌더와 무관한 카운터를 쓰므로 같은 내용이 두 번 와도 키가 겹치지 않는다.
   * 대화가 초기화돼도 카운터는 이어져, 되살아난 이전 키와 충돌하지 않는다.
   */
  const nextId = useCallback((prefix: string) => {
    idRef.current += 1;
    return `${prefix}-${idRef.current}`;
  }, []);

  // 요청 함수가 messages를 의존성으로 갖지 않도록 최신 대화를 ref에 비춘다.
  // 그러지 않으면 delta마다 sendMessage가 새로 만들어져 도구 등록까지 흔들린다.
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // 재시도 대기 표시(syncRetryWait·clearRetryWait·beginRetryWait)는 질문 수명 모듈이 맡는다.
  // 언마운트 때 남은 갱신 타이머만 여기서 걷는다.
  useEffect(
    () => () => {
      if (retryWaitTimerRef.current !== null) {
        window.clearInterval(retryWaitTimerRef.current);
        retryWaitTimerRef.current = null;
      }
    },
    [],
  );

  // 탭을 닫거나 다른 사이트로 떠나면 서버 채팅을 닫는다. 돌아오면 다음 질문이 새 채팅을 연다.
  // 언마운트 때도 같은 일을 하고, 남은 렌더 큐와 요청을 멈춘다.
  useEffect(() => {
    const handlePageHide = () => {
      const session = sessionRef.current;
      sessionRef.current = null;
      if (!session) return;
      sessionClosedOnPageHideRef.current = true;
      closeChatSession(session);
    };
    window.addEventListener("pagehide", handlePageHide);
    // 렌더 큐와 요청 컨트롤러는 DOM이 아니라 질문 수명 모듈이 갈아 끼우는 값이다. 언마운트 순간에
    // 남은 것을 멈추려고 일부러 그때의 값을 읽는다.
    /* eslint-disable react-hooks/exhaustive-deps */
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      handlePageHide();
      renderQueueRef.current?.cancel();
      abortRef.current?.abort();
    };
    /* eslint-enable react-hooks/exhaustive-deps */
  }, []);

  // 결말을 기다리던 도구 결과 감시자는 언마운트와 함께 모두 걷는다.
  // 남겨 두면 사라진 말풍선을 향해 타이머와 리스너가 계속 살아 있다.
  useEffect(
    () => () => {
      const watchers = toolResultWatchersRef.current;
      watchers.forEach((dispose) => dispose());
      watchers.clear();
    },
    [],
  );

  /**
   * 이동 도구가 정말 목적지에 닿았는지 지켜본다. 판정은 observeChatNavigationArrival이 맡고,
   * 여기서는 실제 브라우저와 감시자 목록(언마운트 때 모두 걷는다)을 넘긴다.
   */
  const observeNavigationArrival = useCallback(
    (route: string, startedAt: number, signal: AbortSignal): Promise<"arrived" | "failed"> =>
      observeChatNavigationArrival(route, startedAt, signal, {
        window,
        document,
        basePath: getBasePath(),
        watchers: toolResultWatchersRef.current,
        resolveTarget: resolvePortfolioNavigationTarget,
        isTargetReady: isPortfolioTargetReady,
        now: () => performance.now(),
      }),
    [],
  );

  const chatTurns = useCallback(() => createChatTurnLifecycle({
    refs: {
      inFlightRef, stopRequestedRef, abortRef, mountedRef: shared.mountedRef, renderQueueRef, retryRef,
      retryWaitDeadlineRef, requestCooldownDeadlineRef, retryWaitTimerRef, sessionRef,
      sessionClosedOnPageHideRef,
      pendingChatNavigationFocusRef: shared.pendingChatNavigationFocusRef,
      pendingOpenAfterCloseRef: shared.pendingOpenAfterCloseRef,
      messagesRef, uiSettingsRef,
    },
    state: { setMessages, setIsLoading, setRetryWaitSeconds, setAudience },
    env: {
      api: CHAT_TURN_API,
      closeChatSession,
      createRenderQueue: (append) => new StreamRenderQueue(append),
      executePortfolioUiTool,
      currentPathname: () => window.location.pathname,
      readPortfolioViewState,
      observeNavigationArrival,
      chatDockFitsViewport,
      reportAvailability,
      logChatFailureLocally,
      nextId,
      now: () => Date.now(),
      monotonicNow: () => performance.now(),
      setInterval: (callback, delay) => window.setInterval(callback, delay),
      clearInterval: (id) => window.clearInterval(id),
    },
  }), [executePortfolioUiTool, nextId, observeNavigationArrival, reportAvailability, shared, uiSettingsRef]);

  /** 사용자 질문을 보낸다. 요청할 수 없는 상태·진행 중 요청·대기 중이면 무시한다. */
  const sendMessage = useCallback(
    (content: string, responseMode: "default" | "explanation" = "default") =>
      chatTurns().sendMessage(content, responseMode, { availability, streamingEnabled }),
    [availability, chatTurns, streamingEnabled],
  );

  /** 마지막 실패를 같은 말풍선에서 다시 보낸다. 재시도할 재료가 없거나 대기 중이면 무시한다. */
  const retry = useCallback(
    () => chatTurns().retry({ availability, streamingEnabled }),
    [availability, chatTurns, streamingEnabled],
  );

  /** 진행 중인 응답 생성을 사용자의 뜻으로 중단한다. 서버는 연결이 끊긴 것을 보고 그 턴을 멈춘다. */
  const stopGenerating = useCallback(() => chatTurns().stopGenerating(), [chatTurns]);

  /** 답변 말풍선의 설정 선택지 버튼이다. 대화 턴 없이 같은 UI 실행기로 설정을 바로 바꾼다. */
  const chooseSetting = useCallback(
    (setting: PortfolioChoiceSetting, value: string) => chatTurns().chooseSetting(setting, value),
    [chatTurns],
  );

  /** 대화를 처음 상태로 되돌린다. 서버 채팅도 닫아 다음 질문은 새 채팅에서 시작한다. */
  const resetConversation = useCallback(() => chatTurns().resetConversation(), [chatTurns]);

  /**
   * 설정·WebMCP 안내를 서버를 거치지 않고 답변 말풍선으로 끼워 넣는다.
   *
   * 고정된 안내문이라 모델에게 물을 이유가 없고, 오프라인에서도 보여야 한다.
   * 설정 페이지로 가는 액션 버튼을 함께 붙인다.
   */
  const showSettingsWebMcpGuide = useCallback(() => {
    const action = {
      id: "settings" as const,
      label: ACTION_LABELS.settings,
    };
    setMessages((current) => [
      ...current,
      {
        id: nextId("assistant"),
        role: "assistant",
        content: SETTINGS_WEBMCP_GUIDE,
        kind: "message",
        generationState: "complete",
        segments: [
          {
            markdown: SETTINGS_WEBMCP_GUIDE,
            actions: [action],
          },
        ],
      },
    ]);
  }, [nextId]);

  return {
    messages,
    audience,
    isLoading,
    retryWaitSeconds,
    selectAudience: setAudience,
    sendMessage,
    retry,
    stopGenerating,
    chooseSetting,
    resetConversation,
    showSettingsWebMcpGuide,
  };
}
