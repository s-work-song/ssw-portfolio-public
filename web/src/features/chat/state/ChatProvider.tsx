"use client";

import { isPortfolioTargetReady } from '../../portfolio-tools/viewTargetVisibility';
import { resolvePortfolioNavigationTarget } from '../../portfolio-tools/experimentNavigation';

import {
  useCallback,
  useEffect,
  useInsertionEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  useIsomorphicLayoutEffect,
  useTheme,
} from "../../settings/state/ThemeContext";
import { chatSettingsDataset } from "../../settings/state/settingsDataset";
import { shouldReduceMotion } from "../../settings/state/motionPreference";
import { useReducedMotion } from "../../settings/state/useReducedMotion";
import {
  resetSeasonSettings,
  setSeasonSnow,
  setSeasonSnowAmount,
  setSeasonSnowBehindCards,
  setSeasonThemePreference,
  setSeasonWeather,
} from "../../seasonal/SeasonController";
import {
  useActiveSeason,
  useSeasonSnow,
  useSeasonSnowAmount,
  useSeasonSnowBehindCards,
  useSeasonThemePreference,
  useSeasonWeather,
} from "../../seasonal/useSeasonSettings";
import { resetBgmPreferences } from "../../bgm/bgmPlayer";
import {
  closeChatSession,
  createChatSession,
  streamChatToolResults,
  streamChatTurn,
  type ChatSession,
} from "../transport/api";
import {
  ACTION_LABELS,
  ACTION_ROUTES,
  CHAT_ANIMATIONS,
  CHAT_ANIMATION_STORAGE_KEY,
  CHAT_STREAM_ANIMATIONS,
  DEFAULT_CHAT_ANIMATION,
  DEFAULT_CHAT_STREAM_ANIMATION,
  SETTINGS_WEBMCP_GUIDE,
  STREAMING_STORAGE_KEY,
  STREAM_ANIMATION_STORAGE_KEY,
} from "../constants";
import {
  ChatActionsContext,
  ChatConversationContext,
  ChatPanelContext,
  ChatRequestStatusContext,
  ChatSettingsContext,
  type ChatActions,
  type ChatConversation,
  type ChatPanelState,
  type ChatRequestStatus,
  type ChatSettings,
} from "./ChatContext";
import { ACTION_PAGE_ENTRY_FALLBACK_MS, createActionNavigation } from "./actionNavigation";
import {
  createChatPanelLifecycle,
  type ChatPanelOpenOptions,
} from "./chatPanelLifecycle";
import {
  createChatTurnLifecycle,
  initialMessages,
  observeChatNavigationArrival,
  type PendingTurn,
} from "./chatTurnLifecycle";
import { ChatWidget } from "../ui/ChatWidget";
import { logChatFailureLocally } from "../transport/chatFailure";
import type { ChatTurnApi } from "../workflow/chatTurn";
import { loadMarkdownRenderer } from "../ui/MessageItem";
import { StreamRenderQueue } from "../streaming/streamRenderQueue";
import { useGuidedTour } from "../onboarding/useGuidedTour";
import { useChatAvailability } from "../transport/useChatAvailability";
import { readPortfolioViewState } from "../../webmcp/portfolioView";
import {
  executePortfolioUiTool as runPortfolioUiTool,
  type PortfolioUiToolExecutor,
  type PortfolioUiToolRuntime,
} from "../../portfolio-tools/portfolioUiToolExecutor";
import { chatDockFitsViewport, type PortfolioChoiceSetting } from "../../portfolio-tools/schema";
import {
  CHAT_ACTION_PAGE_ENTERED_EVENT,
  normalizeNavigationPath,
  type ChatActionNavigationOptions,
  type ChatActionPageEnteredDetail,
} from "../navigation";
import type {
  ActionId,
  AudienceChoice,
  ChatAnimation,
  ChatMessage,
  ChatStreamAnimation,
  ChatUiSettings,
} from "../types";

/** 저장소에서 읽은 값이 지원하는 패널 연출인지 확인한다. */
function isChatAnimation(value: string | null): value is ChatAnimation {
  return (
    value !== null && CHAT_ANIMATIONS.includes(value as ChatAnimation)
  );
}

/** 저장소에서 읽은 값이 지원하는 스트리밍 텍스트 연출인지 확인한다. */
function isStreamAnimation(
  value: string | null,
): value is ChatStreamAnimation {
  return (
    value !== null &&
    CHAT_STREAM_ANIMATIONS.includes(value as ChatStreamAnimation)
  );
}

/** 턴 진행에 쓰는 서버 API 묶음이다. 테스트에서 갈아 끼울 수 있도록 한 객체로 모은다. */
const CHAT_TURN_API: ChatTurnApi = {
  createSession: createChatSession,
  streamTurn: streamChatTurn,
  streamToolResults: streamChatToolResults,
};

/**
 * 챗봇의 모든 상태와 부작용을 한곳에 모아 전역에 공급하는 Provider다.
 *
 * 담당은 크게 다섯 가지다. (1) 대화·요청 수명주기(전송·스트리밍·중단·재시도),
 * (2) 연결 상태 확인, (3) 설정값의 저장소 영속화, (4) 액션·도구가 지시한
 * 화면 이동과 앵커 스크롤 연출, (5) 모델 도구 실행을 실제 UI 변경으로 옮기기.
 *
 * 렌더와 무관하게 최신 값을 읽어야 하는 것(대화 배열, 현재 포인트 색, 이동
 * 함수)은 ref에 담는다. 그래야 전송·요청 함수가 매 delta마다 새로 만들어지지
 * 않고, 그 위에 얹힌 WebMCP 도구 등록도 마운트당 한 번만 일어난다.
 *
 * 언마운트 시 진행 중인 요청·타이머·애니메이션 프레임을 모두 정리한다.
 */
export function ChatProvider({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    mode,
    accent,
    motion,
    pageTransition,
    chatLayout,
    chatFont,
    chatFontSize,
    setMode,
    setAccent,
    setChatLayout,
    setChatFont,
    setChatFontSize,
    resetTheme,
  } = useTheme();
  const seasonTheme = useSeasonThemePreference();
  const activeSeason = useActiveSeason();
  const seasonSnow = useSeasonSnow();
  const seasonPetals = useSeasonWeather("petals");
  const seasonRain = useSeasonWeather("rain");
  const seasonLeaves = useSeasonWeather("leaves");
  const seasonEffectAmount = useSeasonSnowAmount();
  const seasonBehindCards = useSeasonSnowBehindCards();
  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [closeAnimationEpoch, setCloseAnimationEpoch] = useState(0);
  const [panelGeneration, setPanelGeneration] = useState(0);
  const [focusInputOnOpen, setFocusInputOnOpen] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const { availability, refreshAvailability, reportAvailability } = useChatAvailability();
  /** 429 등으로 재시도까지 남은 초다. 0이면 바로 재시도할 수 있다. */
  const [retryWaitSeconds, setRetryWaitSeconds] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [audience, setAudience] = useState<AudienceChoice | null>(null);
  const [streamingEnabled, setStreamingEnabledState] = useState(true);
  const [chatAnimation, setChatAnimationState] = useState<ChatAnimation>(
    DEFAULT_CHAT_ANIMATION,
  );
  const [streamAnimation, setStreamAnimationState] =
    useState<ChatStreamAnimation>(DEFAULT_CHAT_STREAM_ANIMATION);
  const idRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const renderQueueRef = useRef<StreamRenderQueue | null>(null);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const stopRequestedRef = useRef(false);
  const retryRef = useRef<PendingTurn | null>(null);
  // 대화 이력은 서버 채팅(메인·작업 세션)이 보관한다. 브라우저는 접근 권한만 메모리에 둔다.
  const sessionRef = useRef<ChatSession | null>(null);
  /** 페이지를 떠날 때 채팅을 닫았는지다. 뒤로가기로 화면이 복원돼도 서버 대화는 이어지지 않는다. */
  const sessionClosedOnPageHideRef = useRef(false);
  const retryWaitTimerRef = useRef<number | null>(null);
  const retryWaitDeadlineRef = useRef(0);
  /** 서버 not-before는 중단·새 대화와 독립적이며 이 Provider 마운트 동안 유지한다. */
  const requestCooldownDeadlineRef = useRef(0);
  /** 렌더 사이클과 무관하게 최신 대화를 읽기 위한 참조다. */
  const messagesRef = useRef<ChatMessage[]>(messages);
  const mobileHistoryEntryRef = useRef(false);
  const pendingActionRouteRef = useRef<{ route: string; options?: ChatActionNavigationOptions } | null>(null);
  const pendingActionAnchorRef = useRef<string | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const closeAnimationEpochRef = useRef(0);
  const pendingOpenAfterCloseRef = useRef<ChatPanelOpenOptions | null>(null);
  const actionScrollFrameRef = useRef<number | null>(null);
  const actionScrollTimerRef = useRef<number | null>(null);
  const actionTopScrollFrameRef = useRef<number | null>(null);
  const actionPageEntryTimerRef = useRef<number | null>(null);
  const actionTargetHighlightTimerRef = useRef<number | null>(null);
  const chatInputRestoreTimerRef = useRef<number | null>(null);
  const highlightedActionTargetRef = useRef<HTMLElement | null>(null);
  const pendingActionPathRef = useRef<string | null>(null);
  const pendingActionAwaitingPageEntryRef = useRef(false);
  const activeActionNavigationRouteRef = useRef<string | null>(null);
  const activeActionNavigationOptionsRef = useRef<ChatActionNavigationOptions | undefined>(undefined);
  const actionNavigationAbortCleanupRef = useRef<(() => void) | null>(null);
  const actionNavigationTokenRef = useRef(0);
  const actionScrollTokenRef = useRef(0);
  const pendingChatNavigationFocusRef = useRef(false);
  const navigateRouteRef = useRef<(route: string, options?: ChatActionNavigationOptions) => void>(() => undefined);
  /** 설정 초기화 도구가 부르는 최신 초기화 함수다. 초기화 함수가 이 아래 setter들보다 뒤에 정의돼 ref로 잇는다. */
  const resetAllSettingsRef = useRef<() => void>(() => undefined);
  /** 설정 도구가 "요청값 = 실제값"을 확인할 때 읽는 최신 UI 설정이다. */
  const uiSettingsRef = useRef<ChatUiSettings | null>(null);
  /** 아직 결말이 나지 않은 도구 결과 감시자들의 정리 함수다. */
  const toolResultWatchersRef = useRef<Set<() => void>>(new Set());
  const isOpenRef = useRef(false);
  const isClosingRef = useRef(false);
  const cleanupHistoryPopRef = useRef(false);
  const consumeHistoryOnCloseRef = useRef(false);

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

  // 재시도 대기 표시(syncRetryWait·clearRetryWait·beginRetryWait)는 아래 질문 수명
  // 모듈(chatTurnLifecycle)이 맡는다. 언마운트 때 남은 갱신 타이머만 여기서 걷는다.
  useEffect(
    () => () => {
      if (retryWaitTimerRef.current !== null) {
        window.clearInterval(retryWaitTimerRef.current);
        retryWaitTimerRef.current = null;
      }
    },
    [],
  );

  // 채팅 설정의 초기화·복원은 아래 레이아웃 이펙트가 맡는다. 모두 첫 페인트보다
  // 앞서야 해서 아이소모픽 레이아웃 이펙트를 쓴다. useEffect로 처리하면
  // 하이드레이션이 그린 기본값이 한 번 화면에 나갔다가 바뀌어, 설정 화면의
  // 선택 표시가 새로고침마다 깜빡인다. 값이 깨졌으면 기본값으로 덮어써 다음
  // 방문부터는 정상 값이 읽히게 한다.
  //
  // 저장된 스트리밍 사용 여부를 복원한다.
  useIsomorphicLayoutEffect(() => {
    try {
      const stored = window.localStorage.getItem(STREAMING_STORAGE_KEY);
      if (stored === "true" || stored === "false") {
        setStreamingEnabledState(stored === "true");
      } else if (stored !== null) {
        window.localStorage.setItem(STREAMING_STORAGE_KEY, "true");
      }
    } catch {
      // 저장소를 사용할 수 없어도 안전한 기본값인 streaming ON으로 동작한다.
    }
  }, []);

  // 저장된 패널 연출을 복원한다.
  useIsomorphicLayoutEffect(() => {
    try {
      const stored = window.localStorage.getItem(CHAT_ANIMATION_STORAGE_KEY);
      if (isChatAnimation(stored)) {
        setChatAnimationState(stored);
      } else if (stored !== null) {
        window.localStorage.setItem(
          CHAT_ANIMATION_STORAGE_KEY,
          DEFAULT_CHAT_ANIMATION,
        );
      }
    } catch {
      // 저장소를 사용할 수 없어도 기본 연출인 젤리로 계속 동작한다.
    }
  }, []);

  // 저장된 스트리밍 텍스트 연출을 복원한다.
  useIsomorphicLayoutEffect(() => {
    try {
      const stored = window.localStorage.getItem(STREAM_ANIMATION_STORAGE_KEY);
      if (isStreamAnimation(stored)) {
        setStreamAnimationState(stored);
      } else if (stored !== null) {
        window.localStorage.setItem(
          STREAM_ANIMATION_STORAGE_KEY,
          DEFAULT_CHAT_STREAM_ANIMATION,
        );
      }
    } catch {
      // 저장소를 사용할 수 없어도 기본 연출인 단어 페이드로 계속 동작한다.
    }
  }, []);

  // 채팅 설정을 문서 루트의 data 속성으로 내보낸다. 설정 화면의 "선택됨"
  // 표시를 그리는 CSS가 이 속성을 본다. <head>의 부트 스크립트가 하이드레이션
  // 전에 같은 키·같은 값을 이미 심어 두므로, 여기서 덮어써도 화면은 그대로다.
  // 첫 페인트 전에 끝나야 해서 레이아웃 이펙트를 쓴다.
  useIsomorphicLayoutEffect(() => {
    Object.assign(
      document.documentElement.dataset,
      chatSettingsDataset({
        streamingEnabled,
        streamAnimation,
        chatAnimation,
      }),
    );
  }, [chatAnimation, streamAnimation, streamingEnabled]);

  // 언마운트 시 남아 있는 요청·타이머·프레임·강조 표시를 한곳에서 정리한다.
  // 하나라도 남으면 사라진 화면을 향해 setState가 일어난다.
  useEffect(() => {
    mountedRef.current = true;
    // 탭을 닫거나 다른 사이트로 떠나면 서버 채팅을 닫는다. 돌아오면 다음 질문이 새 채팅을 연다.
    const handlePageHide = () => {
      const session = sessionRef.current;
      sessionRef.current = null;
      if (!session) return;
      sessionClosedOnPageHideRef.current = true;
      closeChatSession(session);
    };
    window.addEventListener("pagehide", handlePageHide);

    // 아래 ref들은 DOM이 아니라 질문·패널·이동 수명 모듈(chatTurnLifecycle·chatPanelLifecycle·
    // actionNavigation)이 갈아 끼우는 값이다. 언마운트 순간에 남은 요청·타이머·프레임을 걷으려고
    // 일부러 그때의 값을 읽는다.
    /* eslint-disable react-hooks/exhaustive-deps */
    return () => {
      mountedRef.current = false;
      window.removeEventListener("pagehide", handlePageHide);
      handlePageHide();
      pendingOpenAfterCloseRef.current = null;
      closeAnimationEpochRef.current += 1;
      renderQueueRef.current?.cancel();
      actionNavigationAbortCleanupRef.current?.();
      abortRef.current?.abort();
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (actionScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(actionScrollFrameRef.current);
      }
      if (actionScrollTimerRef.current !== null) {
        window.clearTimeout(actionScrollTimerRef.current);
      }
      if (actionTopScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(actionTopScrollFrameRef.current);
      }
      if (actionPageEntryTimerRef.current !== null) {
        window.clearTimeout(actionPageEntryTimerRef.current);
      }
      if (actionTargetHighlightTimerRef.current !== null) {
        window.clearTimeout(actionTargetHighlightTimerRef.current);
      }
      if (chatInputRestoreTimerRef.current !== null) {
        window.clearTimeout(chatInputRestoreTimerRef.current);
      }
      highlightedActionTargetRef.current?.removeAttribute(
        "data-chat-action-target",
      );
    };
    /* eslint-enable react-hooks/exhaustive-deps */
  }, []);

  /**
   * 모션 정책이 꺼져 있거나 시스템이 모션 줄이기를 요구하면 연출을 생략한다.
   * 설정 화면의 모션 판정과 같은 규칙을 쓰고, 두 애니메이션 설정이 함께 따른다.
   */
  const motionSuppressed = useReducedMotion();

  /** 패널 연출. 모바일 구간은 기존 동작을 유지하므로 이 값을 보지 않는다. */
  const effectiveChatAnimation = useMemo<ChatAnimation>(
    () => (motionSuppressed ? "none" : chatAnimation),
    [chatAnimation, motionSuppressed],
  );

  /** 응답 텍스트 연출. 텍스트 수준이라 모바일에서도 그대로 적용된다. */
  const effectiveStreamAnimation = useMemo<ChatStreamAnimation>(
    () => (motionSuppressed ? "none" : streamAnimation),
    [motionSuppressed, streamAnimation],
  );

  /**
   * 스트리밍 텍스트 연출을 바꾸고 저장소에 남긴다.
   * 허용 목록 밖 값은 무시한다. 이 함수는 도구 실행 경로로도 불린다.
   */
  const setStreamAnimation = useCallback((animation: ChatStreamAnimation) => {
    if (!CHAT_STREAM_ANIMATIONS.includes(animation)) return;
    setStreamAnimationState(animation);
    try {
      window.localStorage.setItem(STREAM_ANIMATION_STORAGE_KEY, animation);
    } catch {
      // 저장 실패가 현재 브라우저 세션의 설정 변경을 막지는 않는다.
    }
  }, []);

  /** 지금 화면 설정이다. 도구가 읽는 ref와 설정 선택지의 현재 값 표시가 같은 값을 쓴다. */
  const uiSettings = useMemo<ChatUiSettings>(() => ({
    theme: mode, accent, chatLayout, chatFont, chatFontSize, streamAnimation,
    seasonTheme,
    activeSeason,
    seasonSnow: seasonSnow ? "on" : "off",
    seasonPetals: seasonPetals ? "on" : "off",
    seasonRain: seasonRain ? "on" : "off",
    seasonLeaves: seasonLeaves ? "on" : "off",
    seasonEffectAmount,
    seasonEffectLayer: seasonBehindCards ? "behind" : "front",
  }), [
    accent, chatFont, chatFontSize, chatLayout, mode, streamAnimation,
    seasonTheme, activeSeason, seasonSnow, seasonPetals, seasonRain, seasonLeaves, seasonEffectAmount, seasonBehindCards,
  ]);
  const portfolioUiToolRuntimeRef = useRef<PortfolioUiToolRuntime | null>(null);
  // 도구 실행에 필요한 setter 묶음을 ref에 갈아 끼운다. 실행기 자체의
  // 아이덴티티는 고정된 채로 최신 setter만 바뀐다.
  useEffect(() => {
    uiSettingsRef.current = uiSettings;
    portfolioUiToolRuntimeRef.current = {
      getSettings: () => uiSettings,
      setMode,
      setAccent,
      setChatLayout,
      setChatFont,
      setChatFontSize,
      setStreamAnimation,
      setSeasonTheme: setSeasonThemePreference,
      setSeasonEffect: (effect, enabled) => {
        if (effect === "snow") setSeasonSnow(enabled);
        else setSeasonWeather(effect, enabled);
      },
      setSeasonEffectAmount: setSeasonSnowAmount,
      setSeasonEffectsBehindCards: setSeasonSnowBehindCards,
      resetSettings: () => resetAllSettingsRef.current(),
      navigateRoute: (route, options) => navigateRouteRef.current(route, options),
    };
  }, [
    setAccent,
    setChatFont,
    setChatFontSize,
    setChatLayout,
    setMode,
    setStreamAnimation,
    uiSettings,
  ]);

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
   * 챗봇과 WebMCP가 공유하는 UI 도구 실행 진입점이다.
   *
   * 실제 setter 묶음은 ref에 담아 두고 여기서 꺼내 쓴다. 덕분에 이 함수의
   * 아이덴티티가 테마·설정 변경마다 흔들리지 않아, 이를 의존성으로 삼는
   * WebMCP 도구 등록이 다시 일어나지 않는다.
   * 런타임이 아직 준비되지 않았으면 오류를 던진다.
   */
  const executePortfolioUiTool = useCallback<PortfolioUiToolExecutor>(
    (command) => {
      const runtime = portfolioUiToolRuntimeRef.current;
      if (!runtime) {
        throw new Error('포트폴리오 UI 도구 실행기를 사용할 수 없습니다.');
      }
      return runPortfolioUiTool(command, runtime);
    },
    [],
  );

  /**
   * 화면 이동과 앵커 스크롤 연출(actionNavigation)을 이 Provider의 ref·브라우저에 묶는다.
   * 이동 상태는 모두 ref에 있어 부를 때마다 묶어도 같은 일을 하고, 렌더 중에는 만들지 않는다.
   * 아래 콜백은 원래 의존하던 렌더 값(모션 억제·페이지 전환·경로·라우터)만 넘긴다.
   */
  const actionNavigation = useCallback(() => createActionNavigation({
    refs: {
      actionScrollFrameRef, actionScrollTimerRef, actionTopScrollFrameRef, actionPageEntryTimerRef,
      actionTargetHighlightTimerRef, chatInputRestoreTimerRef, highlightedActionTargetRef,
      pendingActionAnchorRef, pendingActionPathRef, pendingActionAwaitingPageEntryRef,
      activeActionNavigationRouteRef, activeActionNavigationOptionsRef, actionNavigationAbortCleanupRef,
      actionNavigationTokenRef, actionScrollTokenRef, pendingChatNavigationFocusRef,
      isOpenRef, mobileHistoryEntryRef, pendingActionRouteRef,
    },
    env: { window, document, basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "", logChatFailureLocally },
  }), []);

  /** 예약해 둔 앵커로 문서를 스크롤하고 도착 지점을 잠시 강조한다(actionNavigation). */
  const scrollToPendingActionAnchor = useCallback(
    () => actionNavigation().forMotion({ motionSuppressed }).scrollToPendingActionAnchor(),
    [actionNavigation, motionSuppressed],
  );

  /**
   * 액션·도구가 지시한 경로로 이동한다. 이 포트폴리오의 이동 경로는 모두 여기를 지난다.
   * 이동마다 토큰을 하나 올려, 늦게 도착한 콜백이 이미 지난 이동을 되살리지 못하게 한다.
   */
  const navigateToActionTarget = useCallback(
    (route: string, options?: ChatActionNavigationOptions) => actionNavigation()
      .forRoute({ motionSuppressed, pageTransition, pathname, router })
      .navigateToActionTarget(route, options),
    [actionNavigation, motionSuppressed, pageTransition, pathname, router],
  );

  // 예약한 경로에 실제로 도착했으면 앵커 스크롤을 시작한다. 페이지 진입
  // 신호를 기다리는 경우에도 일정 시간이 지나면 스스로 시작한다.
  useEffect(() => {
    const pendingPath = pendingActionPathRef.current;
    if (
      !pendingPath ||
      normalizeNavigationPath(pathname) !== pendingPath
    ) {
      return;
    }

    if (!pendingActionAwaitingPageEntryRef.current) {
      scrollToPendingActionAnchor();
      return;
    }

    if (actionPageEntryTimerRef.current !== null) {
      window.clearTimeout(actionPageEntryTimerRef.current);
    }
    const navigationToken = actionNavigationTokenRef.current;
    actionPageEntryTimerRef.current = window.setTimeout(() => {
      if (actionNavigationTokenRef.current !== navigationToken) return;
      actionPageEntryTimerRef.current = null;
      pendingActionAwaitingPageEntryRef.current = false;
      scrollToPendingActionAnchor();
    }, ACTION_PAGE_ENTRY_FALLBACK_MS);
  }, [pathname, scrollToPendingActionAnchor]);

  // About 셸이 페이지 진입 연출을 마쳤다고 알리면 그때 앵커 스크롤을 시작한다.
  useEffect(() => {
    const handlePageEntered = (rawEvent: Event) => {
      const event = rawEvent as CustomEvent<ChatActionPageEnteredDetail>;
      const enteredPath = event.detail?.path;
      if (
        !enteredPath ||
        normalizeNavigationPath(enteredPath) !== pendingActionPathRef.current ||
        !pendingActionAwaitingPageEntryRef.current
      ) {
        return;
      }

      if (actionPageEntryTimerRef.current !== null) {
        window.clearTimeout(actionPageEntryTimerRef.current);
        actionPageEntryTimerRef.current = null;
      }
      pendingActionAwaitingPageEntryRef.current = false;
      scrollToPendingActionAnchor();
    };

    window.addEventListener(
      CHAT_ACTION_PAGE_ENTERED_EVENT,
      handlePageEntered,
    );
    return () =>
      window.removeEventListener(
        CHAT_ACTION_PAGE_ENTERED_EVENT,
        handlePageEntered,
      );
  }, [scrollToPendingActionAnchor]);

  /**
   * 패널 열기·닫기 수명(chatPanelLifecycle)을 이 Provider의 ref·상태·브라우저에 묶는다.
   * 수명 상태는 모두 ref에 있어 부를 때마다 묶어도 같은 일을 하고, 렌더 중에는 만들지 않는다.
   * 아래 콜백은 원래 의존하던 렌더 값만 넘겨, 아이덴티티가 바뀌는 시점도 그대로다.
   */
  const chatPanel = useCallback(() => createChatPanelLifecycle({
    refs: {
      mountedRef, isOpenRef, isClosingRef, mobileHistoryEntryRef, cleanupHistoryPopRef,
      consumeHistoryOnCloseRef, closeTimerRef, closeAnimationEpochRef, pendingOpenAfterCloseRef,
      pendingActionRouteRef,
    },
    state: { setIsOpen, setIsClosing, setCloseAnimationEpoch, setPanelGeneration, setFocusInputOnOpen },
    env: { window, loadMarkdownRenderer, shouldReduceMotion },
  }), []);

  /**
   * 채팅 패널을 연다. 카드 질문의 명시 열기(reopenAfterClose)는 닫힘·모바일 history 정리가
   * 끝난 뒤 한 번 이어 연다. 모바일은 뒤로가기로 패널만 닫히게 히스토리 항목을 하나 넣는다.
   */
  const open = useCallback(
    (options?: ChatPanelOpenOptions) => chatPanel().open(options, { availability, refreshAvailability }),
    [availability, chatPanel, refreshAvailability],
  );

  /**
   * 퇴장 연출이 끝난 시점에 패널을 실제로 내린다. 세대를 넘기지 않은 마무리(animationend)는
   * 이 렌더의 닫힘 세대만 끝내므로, 이전 닫기의 늦은 이벤트는 새 패널을 닫지 못한다.
   */
  const completeCloseAnimation = useCallback(
    (epoch?: number) => chatPanel().completeCloseAnimation(epoch, {
      availability, refreshAvailability, closeAnimationEpoch, navigateToActionTarget,
    }),
    [availability, chatPanel, closeAnimationEpoch, navigateToActionTarget, refreshAvailability],
  );

  /** 모바일 패널의 닫힘을 시작한다. consumeHistoryEntry는 열 때 넣은 히스토리 항목을 되돌릴지다. */
  const beginMobileClose = useCallback(
    (consumeHistoryEntry: boolean) => chatPanel().beginMobileClose(consumeHistoryEntry, {
      availability, refreshAvailability, closeAnimationEpoch, navigateToActionTarget, motion,
    }),
    [availability, chatPanel, closeAnimationEpoch, motion, navigateToActionTarget, refreshAvailability],
  );

  /**
   * 채팅 패널을 닫는다. 모바일은 히스토리 항목을 되돌리며, PC는 연출 길이만큼 DOM을 남겼다가
   * 닫는다. 닫기 요청은 예약된 이동과 예약된 다시 열기를 취소한다.
   */
  const close = useCallback(
    () => chatPanel().close({
      availability, refreshAvailability, closeAnimationEpoch, navigateToActionTarget, motion, effectiveChatAnimation,
    }),
    [availability, chatPanel, closeAnimationEpoch, effectiveChatAnimation, motion, navigateToActionTarget, refreshAvailability],
  );

  /** 열려 있으면 닫고, 닫혀 있으면 연다. */
  const toggle = useCallback(
    () => chatPanel().toggle({
      availability, refreshAvailability, closeAnimationEpoch, navigateToActionTarget, motion, effectiveChatAnimation,
    }),
    [availability, chatPanel, closeAnimationEpoch, effectiveChatAnimation, motion, navigateToActionTarget, refreshAvailability],
  );

  // 모바일 뒤로가기를 패널 닫기로 해석한다. 우리가 되돌린 히스토리라면
  // 닫기 대신 예약해 둔 이동과 다시 열기를 이어 간다.
  useEffect(() => {
    const handlePopState = () => chatPanel().handlePopState({
      availability, refreshAvailability, closeAnimationEpoch, navigateToActionTarget, motion,
    });
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [availability, chatPanel, closeAnimationEpoch, motion, navigateToActionTarget, refreshAvailability]);

  /**
   * 이동 도구가 정말 목적지에 닿았는지 지켜본다. 판정은 observeChatNavigationArrival이 맡고,
   * 여기서는 실제 브라우저와 감시자 목록(언마운트 때 모두 걷는다)을 넘긴다.
   */
  const observeNavigationArrival = useCallback(
    (route: string, startedAt: number, signal: AbortSignal): Promise<"arrived" | "failed"> =>
      observeChatNavigationArrival(route, startedAt, signal, {
        window,
        document,
        basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
        watchers: toolResultWatchersRef.current,
        resolveTarget: resolvePortfolioNavigationTarget,
        isTargetReady: isPortfolioTargetReady,
        now: () => performance.now(),
      }),
    [],
  );

  /**
   * 질문 수명(전송·스트리밍·중단·재시도·새 대화)을 다루는 모듈을 이 Provider의 ref·상태·브라우저에
   * 묶는다. 수명 상태는 모두 ref에 있어 부를 때마다 묶어도 같은 일을 하고, 렌더 중에는 만들지
   * 않는다. 렌더마다 달라지는 값(스트리밍 사용 여부·연결 상태)은 아래 콜백이 그 렌더의 값으로 넘긴다.
   */
  const chatTurns = useCallback(() => createChatTurnLifecycle({
    refs: {
      inFlightRef, stopRequestedRef, abortRef, mountedRef, renderQueueRef, retryRef,
      retryWaitDeadlineRef, requestCooldownDeadlineRef, retryWaitTimerRef, sessionRef,
      sessionClosedOnPageHideRef, pendingChatNavigationFocusRef, pendingOpenAfterCloseRef,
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
  }), [executePortfolioUiTool, nextId, observeNavigationArrival, reportAvailability]);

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

  /** 스트리밍 사용 여부를 바꾸고 저장소에 남긴다. */
  const setStreamingEnabled = useCallback((enabled: boolean) => {
    setStreamingEnabledState(enabled);
    try {
      window.localStorage.setItem(STREAMING_STORAGE_KEY, String(enabled));
    } catch {
      // 저장 실패가 현재 브라우저 세션의 설정 변경을 막지는 않는다.
    }
  }, []);

  /** 패널 연출을 바꾸고 저장소에 남긴다. 허용 목록 밖 값은 무시한다. */
  const setChatAnimation = useCallback((animation: ChatAnimation) => {
    if (!CHAT_ANIMATIONS.includes(animation)) return;
    setChatAnimationState(animation);
    try {
      window.localStorage.setItem(CHAT_ANIMATION_STORAGE_KEY, animation);
    } catch {
      // 저장 실패가 현재 브라우저 세션의 설정 변경을 막지는 않는다.
    }
  }, []);

  /**
   * 이 브라우저에 저장한 사이트 설정을 모두 기본값으로 되돌린다.
   * 설정 화면의 "설정 초기화" 버튼과 reset_portfolio_settings 도구가 이 함수 하나를 쓴다.
   * 저장하는 설정을 새로 더하면 그 설정을 쥔 모듈의 초기화도 여기에 함께 부른다.
   * - 테마·포인트 색상·모션·전환·플로팅 버튼·채팅 배치·글꼴·패널 너비·글로우: ThemeContext
   * - 응답 스트리밍·채팅창·응답 텍스트 연출: 이 Provider
   * - 시즌 테마·계절 효과(효과별 켜기·끄기, 양, 카드 뒤 숨기기): SeasonController
   * - 배경음악 음량·판: bgmPlayer(재생 여부는 저장하지 않으므로 건드리지 않는다)
   */
  const resetAllSettings = useCallback(() => {
    resetTheme();
    setStreamingEnabled(true);
    setChatAnimation(DEFAULT_CHAT_ANIMATION);
    setStreamAnimation(DEFAULT_CHAT_STREAM_ANIMATION);
    resetSeasonSettings();
    resetBgmPreferences();
  }, [resetTheme, setChatAnimation, setStreamAnimation, setStreamingEnabled]);
  useEffect(() => {
    resetAllSettingsRef.current = resetAllSettings;
  }, [resetAllSettings]);

  /**
   * 이동 요청을 받아 지금 화면에 맞는 방식으로 처리한다. 모바일에서 패널이 열려 있으면
   * 목적지를 예약해 두고 패널부터 닫는다. 그 밖에는 곧바로 이동한다.
   */
  const navigateRoute = useCallback(
    (route: string, options?: ChatActionNavigationOptions) =>
      actionNavigation().navigateRoute(route, options, { beginMobileClose, navigateToActionTarget }),
    [actionNavigation, beginMobileClose, navigateToActionTarget],
  );
  // 이동 함수의 최신 구현을 ref에 비춘다. 도구와 컨텍스트에는 아이덴티티가
  // 고정된 래퍼만 노출한다.
  useEffect(() => {
    navigateRouteRef.current = navigateRoute;
  }, [navigateRoute]);

  /**
   * 라우트가 바뀔 때마다 아이덴티티가 흔들리지 않는 이동 함수다.
   * WebMCP 도구 등록이 마운트당 한 번만 일어나게 하는 것이 목적이다.
   */
  const stableNavigateRoute = useCallback(
    (route: string, options?: ChatActionNavigationOptions) => navigateRouteRef.current(route, options),
    [],
  );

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

  /**
   * 액션 식별자를 경로로 바꿔 이동한다(답변 아래 버튼용).
   * 표에 없는 식별자면 아무 일도 하지 않는다.
   */
  const navigateAction = useCallback(
    (id: ActionId) => {
      const route = ACTION_ROUTES[id];
      if (route) stableNavigateRoute(route);
    },
    [stableNavigateRoute],
  );

  /**
   * 둘러보기 단계의 이동이다. 패널을 닫는 우회 없이 곧바로 목적지로 간다.
   *
   * 둘러보기는 카드가 이동을 이끄는 흐름이라, 모바일에서 패널을 닫았다가
   * 여는 동작이 오히려 흐름을 끊는다.
   */
  const navigateGuidedTourAction = useCallback(
    (id: ActionId) => {
      const route = ACTION_ROUTES[id];
      if (route) navigateToActionTarget(route);
    },
    [navigateToActionTarget],
  );

  const {
    state: guidedTour,
    step: guidedTourStep,
    inviteVisible: guidedTourInviteVisible,
    isNavigating: guidedTourNavigating,
    start: startGuidedTour,
    advance: advanceGuidedTour,
    previous: previousGuidedTourStep,
    skip: skipGuidedTourInteraction,
    stop: stopGuidedTour,
    dismissInvite: dismissGuidedTourInvite,
    returnToCurrentStep: returnToGuidedTourStep,
    beginQuestion: beginGuidedTourQuestion,
    completeQuestion: completeGuidedTourQuestion,
  } = useGuidedTour({
    pathname,
    availability,
    navigateAction: navigateGuidedTourAction,
  });

  // 둘러보기가 끝나거나 멈추면 남아 있는 강조 표시와 포커스를 거둔다.
  // 강조된 요소에 포커스가 남으면 투어가 끝난 뒤에도 화면이 붙잡힌 것처럼 보인다.
  useEffect(() => {
    if (guidedTour.status === "active") return;

    if (actionTargetHighlightTimerRef.current !== null) {
      window.clearTimeout(actionTargetHighlightTimerRef.current);
      actionTargetHighlightTimerRef.current = null;
    }
    const highlightedTarget = highlightedActionTargetRef.current;
    highlightedTarget?.removeAttribute("data-chat-action-target");
    highlightedActionTargetRef.current = null;
    document
      .querySelectorAll<HTMLElement>('[data-guided-tour-active="true"]')
      .forEach((target) =>
        target.removeAttribute("data-guided-tour-active"),
      );

    const activeElement = document.activeElement;
    if (
      activeElement instanceof HTMLElement &&
      (activeElement === highlightedTarget ||
        activeElement.hasAttribute("data-guided-tour-target"))
    ) {
      activeElement.blur();
    }
  }, [guidedTour.status]);

  /**
   * 조작 함수의 지금 구현이다. 렌더마다 그 렌더의 상태를 잡고 새로 만들어진다.
   * 바깥에는 아래 고정 전달 함수(actions)만 내보내고, 전달 함수는 불릴 때 이 묶음의
   * 가장 최근 반영본을 찾아 넘긴다.
   */
  const latestActions: ChatActions = {
    open,
    close,
    completeCloseAnimation,
    toggle,
    selectAudience: setAudience,
    setStreamingEnabled,
    setChatAnimation,
    setStreamAnimation,
    resetAllSettings,
    refreshAvailability,
    resetConversation,
    showSettingsWebMcpGuide,
    sendMessage,
    stopGenerating,
    chooseSetting,
    retry,
    navigateRoute: stableNavigateRoute,
    executePortfolioUiTool,
    navigateAction,
    startGuidedTour,
    advanceGuidedTour,
    previousGuidedTourStep,
    skipGuidedTourInteraction,
    stopGuidedTour,
    dismissGuidedTourInvite,
    returnToGuidedTourStep,
    beginGuidedTourQuestion,
    completeGuidedTourQuestion,
  };
  const latestActionsRef = useRef(latestActions);
  // 삽입 이펙트는 커밋 때 모든 레이아웃·패시브 이펙트보다 먼저 돈다. 그래서 자식 위젯의
  // 이펙트나 그 뒤의 이벤트가 명령을 불러도 방금 반영된 렌더의 구현을 만난다.
  useInsertionEffect(() => {
    latestActionsRef.current = latestActions;
  });
  /**
   * 마운트 동안 객체와 각 함수의 참조가 바뀌지 않는 명령 묶음이다. 각 함수는 불릴 때
   * 지금 구현(latestActions의 최근 반영본)을 찾아 넘긴다. 이벤트 처리기에서 동기로 부르면
   * 그 처리기가 붙은 렌더의 구현과 같은 구현이 불린다. 렌더에 묶인 값을 지켜야 하는
   * 명령(닫힘 연출의 세대)은 부르는 쪽이 그 값을 인자로 넘긴다.
   */
  const [actions] = useState<ChatActions>(() => {
    const latest = () => latestActionsRef.current;
    return {
      open: (options) => latest().open(options),
      close: () => latest().close(),
      completeCloseAnimation: (epoch) => latest().completeCloseAnimation(epoch),
      toggle: () => latest().toggle(),
      selectAudience: (choice) => latest().selectAudience(choice),
      setStreamingEnabled: (enabled) => latest().setStreamingEnabled(enabled),
      setChatAnimation: (animation) => latest().setChatAnimation(animation),
      setStreamAnimation: (animation) => latest().setStreamAnimation(animation),
      resetAllSettings: () => latest().resetAllSettings(),
      refreshAvailability: (options) => latest().refreshAvailability(options),
      resetConversation: () => latest().resetConversation(),
      showSettingsWebMcpGuide: () => latest().showSettingsWebMcpGuide(),
      sendMessage: (content, responseMode) => latest().sendMessage(content, responseMode),
      stopGenerating: () => latest().stopGenerating(),
      chooseSetting: (setting, value) => latest().chooseSetting(setting, value),
      retry: () => latest().retry(),
      navigateRoute: (route) => latest().navigateRoute(route),
      executePortfolioUiTool: (command) => latest().executePortfolioUiTool(command),
      navigateAction: (id) => latest().navigateAction(id),
      startGuidedTour: () => latest().startGuidedTour(),
      advanceGuidedTour: () => latest().advanceGuidedTour(),
      previousGuidedTourStep: () => latest().previousGuidedTourStep(),
      skipGuidedTourInteraction: () => latest().skipGuidedTourInteraction(),
      stopGuidedTour: () => latest().stopGuidedTour(),
      dismissGuidedTourInvite: () => latest().dismissGuidedTourInvite(),
      returnToGuidedTourStep: () => latest().returnToGuidedTourStep(),
      beginGuidedTourQuestion: (targetId) => latest().beginGuidedTourQuestion(targetId),
      completeGuidedTourQuestion: (targetId) => latest().completeGuidedTourQuestion(targetId),
    };
  });

  // 아래 값들은 바뀌는 빈도에 따라 갈래를 나눠 내려보낸다. 한 갈래가 바뀌어도 다른 갈래만
  // 읽는 소비자는 다시 그려지지 않는다.
  const conversation = useMemo<ChatConversation>(
    () => ({ messages, audience }),
    [audience, messages],
  );
  const requestStatus = useMemo<ChatRequestStatus>(
    () => ({ availability, isLoading, retryWaitSeconds }),
    [availability, isLoading, retryWaitSeconds],
  );
  const settings = useMemo<ChatSettings>(
    () => ({
      streamingEnabled,
      chatAnimation,
      effectiveChatAnimation,
      streamAnimation,
      effectiveStreamAnimation,
      uiSettings,
    }),
    [chatAnimation, effectiveChatAnimation, effectiveStreamAnimation, streamAnimation, streamingEnabled, uiSettings],
  );
  const panel = useMemo<ChatPanelState>(
    () => ({
      isOpen,
      isClosing,
      closeAnimationEpoch,
      panelGeneration,
      focusInputOnOpen,
      guidedTour,
      guidedTourStep,
      guidedTourInviteVisible,
      guidedTourNavigating,
    }),
    [
      closeAnimationEpoch, focusInputOnOpen, guidedTour, guidedTourInviteVisible, guidedTourNavigating,
      guidedTourStep, isClosing, isOpen, panelGeneration,
    ],
  );

  return (
    <ChatActionsContext.Provider value={actions}>
      <ChatSettingsContext.Provider value={settings}>
        <ChatRequestStatusContext.Provider value={requestStatus}>
          <ChatPanelContext.Provider value={panel}>
            <ChatConversationContext.Provider value={conversation}>
              {children}
              <ChatWidget />
            </ChatConversationContext.Provider>
          </ChatPanelContext.Provider>
        </ChatRequestStatusContext.Provider>
      </ChatSettingsContext.Provider>
    </ChatActionsContext.Provider>
  );
}
