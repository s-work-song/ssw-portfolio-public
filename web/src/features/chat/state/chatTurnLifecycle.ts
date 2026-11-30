/**
 * 질문 한 번의 수명(전송·스트리밍·중단·재시도·새 대화)과 재시도 대기 표시를 맡는다.
 *
 * React를 모르는 순수 모듈이다. ChatProvider가 ref·상태 setter·서버 API·화면 도구 실행기를
 * 한 번 넘겨 만들고, 렌더마다 달라지는 값(스트리밍 사용 여부·연결 상태)은 호출할 때 넘긴다.
 * 그래서 Provider의 useCallback 의존성과 같은 시점의 값으로 같은 일을 하고, 테스트는 이
 * 모듈을 그대로 불러 실제 수명을 검사한다.
 *
 * 늦게 도착한 응답은 `abortRef.current === controller`로 걸러낸다. 새 질문·중단·새 대화가
 * 컨트롤러를 바꾸면 이전 턴의 콜백은 화면을 바꾸지 못한다.
 */
import type { ChatSession } from "../transport/api.ts";
import { ChatApiError } from "../transport/sse.ts";
import {
  chatFailureRetryAfterMs,
  chatRetryWaitSeconds,
  failedChatMessage,
} from "../transport/chatFailure.ts";
import { canSendUnverifiedExplanation, chatFailureAvailability } from "../transport/chatAvailability.ts";
import { ChatTurnError, runChatTurn, type ChatTurnApi } from "../workflow/chatTurn.ts";
import { runBrowserToolCalls, TOOL_OBSERVATION_MIN_DELAY_MS } from "../workflow/browserToolRunner.ts";
import { observeToolNavigation } from "../workflow/toolNavigationObservation.ts";
import { pathWithoutHash, CHAT_ACTION_TARGET_ARRIVED_EVENT, type ChatActionTargetArrivedDetail } from "../navigation.ts";
import { CHOICE_SETTING_TARGETS, type PortfolioChoiceSetting } from "../../portfolio-tools/schema.ts";
import type { PortfolioUiToolExecutor } from "../../portfolio-tools/portfolioUiToolExecutor.ts";
import { GREETING } from "../constants.ts";
import type {
  AudienceChoice,
  ChatAvailability,
  ChatMessage,
  ChatPortfolioViewState,
  ChatStatusResponse,
  ChatUiSettings,
  ToolResult,
} from "../types";

/** 재시도 대기 남은 시간을 화면에 보여줄 때 쓰는 갱신 주기다. */
export const RETRY_WAIT_TICK_MS = 250;
/**
 * 이동 도구의 도착 신호를 기다리는 상한이다.
 * 페이지 진입 대기(720ms) + 앵커 대기(3초) + 스크롤 연출(최대 900ms)을
 * 모두 더한 최악의 정상 경로보다 넉넉해, 넘기면 정말 도착하지 못한 것이다.
 */
export const TOOL_ARRIVAL_TIMEOUT_MS = 8_000;

/** 서버 채팅이 만료돼 새 채팅으로 이어 갈 때 화면에 남기는 안내다. */
export const SESSION_RENEWED_NOTICE =
  "이전 대화가 만료되어 새 대화로 이어서 답합니다. 앞선 대화 내용은 이어지지 않습니다.";

/**
 * 새 대화의 시작 상태를 만든다. 인사말 말풍선 하나뿐이다.
 * 대화 초기화 때마다 새 배열을 만들어, 이전 대화의 객체가 남지 않게 한다.
 */
export function initialMessages(): ChatMessage[] {
  return [
    {
      id: "chat-greeting",
      role: "assistant",
      content: GREETING,
      kind: "greeting",
    },
  ];
}

/** 실패한 질문을 같은 말풍선에서 다시 보내기 위한 재료다. */
export interface PendingTurn {
  message: string;
  userMessageId: string;
  /** 상태 확인 전 카드 설명처럼 보낼 때 허용된 조건을 재시도에도 그대로 적용한다. */
  responseMode: "default" | "explanation";
  assistantMessageId?: string;
}

interface Ref<T> {
  current: T;
}

/** 답변 글을 화면 속도에 맞춰 흘리는 큐(StreamRenderQueue)에서 이 모듈이 쓰는 부분이다. */
export interface ChatRenderQueue {
  enqueue(text: string): void;
  cancel(): void;
  drain(): Promise<void>;
}

/** Provider가 가진 ref 중 턴 수명이 읽고 쓰는 것들이다. 이름은 Provider와 같다. */
export interface ChatTurnRefs {
  inFlightRef: Ref<boolean>;
  stopRequestedRef: Ref<boolean>;
  abortRef: Ref<AbortController | null>;
  mountedRef: Ref<boolean>;
  renderQueueRef: Ref<ChatRenderQueue | null>;
  retryRef: Ref<PendingTurn | null>;
  retryWaitDeadlineRef: Ref<number>;
  /** 서버 not-before는 중단·새 대화와 독립적이며 Provider 마운트 동안 유지한다. */
  requestCooldownDeadlineRef: Ref<number>;
  retryWaitTimerRef: Ref<number | null>;
  sessionRef: Ref<ChatSession | null>;
  /** 페이지를 떠날 때 채팅을 닫았는지다. 뒤로가기로 화면이 복원돼도 서버 대화는 이어지지 않는다. */
  sessionClosedOnPageHideRef: Ref<boolean>;
  pendingChatNavigationFocusRef: Ref<boolean>;
  /** 새 대화는 닫힘 연출 뒤에 예약된 패널 열기도 취소한다. */
  pendingOpenAfterCloseRef: Ref<unknown>;
  messagesRef: Ref<ChatMessage[]>;
  uiSettingsRef: Ref<ChatUiSettings | null>;
}

type StateUpdate<T> = T | ((current: T) => T);

/** Provider의 상태 setter들이다. */
export interface ChatTurnState {
  setMessages(update: StateUpdate<ChatMessage[]>): void;
  setIsLoading(loading: boolean): void;
  setRetryWaitSeconds(seconds: number): void;
  setAudience(audience: AudienceChoice | null): void;
}

/** 서버·브라우저·시간처럼 바깥에 닿는 것들이다. 테스트는 이것만 대역으로 바꾼다. */
export interface ChatTurnEnvironment {
  api: ChatTurnApi;
  closeChatSession(session: ChatSession): void;
  createRenderQueue(append: (text: string) => void): ChatRenderQueue;
  executePortfolioUiTool: PortfolioUiToolExecutor;
  /** 요청 순간의 실제 경로(window.location.pathname)다. */
  currentPathname(): string;
  readPortfolioViewState(pathname: string): ChatPortfolioViewState;
  /** 이동 도구가 정말 목적지에 닿았는지 지켜본다(observeChatNavigationArrival). */
  observeNavigationArrival(route: string, startedAt: number, signal: AbortSignal): Promise<"arrived" | "failed">;
  chatDockFitsViewport(): boolean;
  reportAvailability(status: ChatStatusResponse["status"]): void;
  logChatFailureLocally(stage: "request" | "tool", error: unknown): void;
  nextId(prefix: string): string;
  /** 벽시계(Date.now)다. 서버 대기 시각과 비교한다. */
  now(): number;
  /** 도구 실행의 단조 시계(performance.now)다. */
  monotonicNow(): number;
  setInterval(callback: () => void, delay: number): number;
  clearInterval(id: number): void;
}

/** 렌더마다 달라질 수 있는 값이다. Provider는 그 렌더의 값을 넘긴다. */
export interface ChatTurnSnapshot {
  availability: ChatAvailability;
  streamingEnabled: boolean;
}

export interface ChatTurnLifecycleDeps {
  refs: ChatTurnRefs;
  state: ChatTurnState;
  env: ChatTurnEnvironment;
}

export function createChatTurnLifecycle({ refs, state, env }: ChatTurnLifecycleDeps) {
  const {
    inFlightRef, stopRequestedRef, abortRef, mountedRef, renderQueueRef, retryRef,
    retryWaitDeadlineRef, requestCooldownDeadlineRef, retryWaitTimerRef, sessionRef,
    sessionClosedOnPageHideRef, pendingChatNavigationFocusRef, pendingOpenAfterCloseRef,
    messagesRef, uiSettingsRef,
  } = refs;

  const stopRetryWaitTimer = () => {
    if (retryWaitTimerRef.current !== null) {
      env.clearInterval(retryWaitTimerRef.current);
      retryWaitTimerRef.current = null;
    }
  };

  /** 현재 재시도와 독립 서버 cooldown 중 더 늦은 시각을 화면에 반영한다. */
  const syncRetryWait = () => {
    stopRetryWaitTimer();
    const update = () => {
      const remaining = chatRetryWaitSeconds(
        Math.max(retryWaitDeadlineRef.current, requestCooldownDeadlineRef.current), env.now(),
      );
      state.setRetryWaitSeconds(remaining);
      if (remaining === 0) stopRetryWaitTimer();
      return remaining;
    };
    if (update() > 0) retryWaitTimerRef.current = env.setInterval(update, RETRY_WAIT_TICK_MS);
  };

  /** 현재 flow의 대기만 취소한다. 서버가 정한 다음 전송 가능 시각은 지우지 않는다. */
  const clearRetryWait = () => {
    retryWaitDeadlineRef.current = 0;
    syncRetryWait();
  };

  /** 자동 복구·수동 재시도 버튼에 같은 남은 대기 시간을 표시한다. */
  const beginRetryWait = (durationMs: number) => {
    retryWaitDeadlineRef.current = durationMs > 0 ? env.now() + durationMs : 0;
    syncRetryWait();
  };

  /** 서버 채팅을 닫는다. 새 대화·페이지 이탈·언마운트에서 부른다. 실패해도 서버 TTL이 정리한다. */
  const closeSession = () => {
    const session = sessionRef.current;
    sessionRef.current = null;
    if (session) env.closeChatSession(session);
  };

  /**
   * 질문 한 번의 전체 수명주기를 실행한다.
   *
   * 빈 답변 말풍선을 먼저 만들고, 서버가 보내는 delta를 렌더 큐로 이어 붙인다.
   * 서버가 브라우저 도구를 요청하면 순서대로 실행·관측해 결과를 돌려주고 같은 턴을
   * 이어 간다(대화 이력은 서버가 보관한다). 끝맺음은 세 갈래다. 정상 완료면 서버가
   * 확정한 답으로 말풍선을 마무리하고, 사용자가 중단했으면 받은 글을 남긴 채 중단 표시를
   * 붙이며, 실패하면 실패 안내를 남긴다. 화면 도구를 실행하지 않은 일시적 실패만
   * 같은 질문을 다시 보낼 수 있다(이미 바뀐 화면을 다시 조작하지 않기 위해서다).
   */
  const performTurn = async (pending: PendingTurn, { streamingEnabled }: Pick<ChatTurnSnapshot, "streamingEnabled">) => {
    if (inFlightRef.current || !mountedRef.current) return;
    const controller = new AbortController();
    abortRef.current = controller;
    inFlightRef.current = true;
    stopRequestedRef.current = false;
    state.setIsLoading(true);
    clearRetryWait();

    const isActive = () => mountedRef.current && abortRef.current === controller && !controller.signal.aborted;
    const messageId = pending.assistantMessageId ?? env.nextId("assistant");
    pending.assistantMessageId = messageId;
    const hadConversation = messagesRef.current.some((item) => item.role === "user" && item.id !== pending.userMessageId);
    const toolResults = new Map<string, ToolResult>();
    const update = (patch: (message: ChatMessage) => ChatMessage) => {
      if (!mountedRef.current || abortRef.current !== controller) return;
      state.setMessages((current) => current.map((item) => (item.id === messageId ? patch(item) : item)));
    };
    state.setMessages((current) => {
      const message: ChatMessage = {
        id: messageId, role: "assistant", content: "", kind: "message", generationState: "streaming",
      };
      return current.some((item) => item.id === messageId)
        ? current.map((item) => (item.id === messageId ? message : item))
        : [...current, message];
    });

    const renderQueue = streamingEnabled
      ? env.createRenderQueue((text: string) => {
        if (text) update((message) => ({ ...message, content: `${message.content}${text}` }));
      })
      : null;
    renderQueueRef.current?.cancel();
    renderQueueRef.current = renderQueue;

    // 이전 대화가 서버에서 사라졌다. 모델은 앞선 내용을 모르므로 화면에서 알린다.
    const showRenewedNotice = () => {
      if (!isActive() || !hadConversation) return;
      const notice: ChatMessage = {
        id: env.nextId("notice"), role: "assistant", kind: "chat_notice", generated: false,
        content: SESSION_RENEWED_NOTICE, generationState: "complete",
      };
      state.setMessages((current) => {
        const index = current.findIndex((item) => item.id === messageId);
        return index < 0 ? [...current, notice] : [...current.slice(0, index), notice, ...current.slice(index)];
      });
    };
    if (sessionClosedOnPageHideRef.current && !sessionRef.current) showRenewedNotice();
    sessionClosedOnPageHideRef.current = false;

    try {
      const { answer, suggestedQuestions } = await runChatTurn({
        api: env.api,
        message: pending.message,
        signal: controller.signal,
        getSession: () => sessionRef.current,
        setSession: (session) => { sessionRef.current = session; },
        clientState: () => ({
          uiSettings: uiSettingsRef.current,
          viewState: env.readPortfolioViewState(env.currentPathname()),
        }),
        onEvent: (event) => {
          if (!isActive()) return;
          if (event.type === "status") update((message) => ({ ...message, statusStage: event.stage }));
          else if (event.type === "delta") renderQueue?.enqueue(event.text);
        },
        runTools: (calls, signal) => runBrowserToolCalls(calls, {
          execute: env.executePortfolioUiTool,
          readSettings: () => uiSettingsRef.current,
          readViewState: () => env.readPortfolioViewState(env.currentPathname()),
          observeNavigation: env.observeNavigationArrival,
          // 앵커가 있는 이동만 도착 뒤 입력창 포커스를 되돌린다.
          beforeNavigate: () => { pendingChatNavigationFocusRef.current = true; },
          report: (result) => {
            if (!isActive()) return;
            toolResults.set(result.callId, result);
            const snapshot = [...toolResults.values()];
            update((message) => ({ ...message, toolResults: snapshot, statusStage: "working" }));
          },
          // 선택지는 이 답변 말풍선에 띄우기만 한다. 버튼은 chooseSetting이 턴과 무관하게 처리한다.
          showChoice: ({ callId, setting }) => update((message) => ({ ...message, settingChoice: { callId, setting } })),
          chatDockFits: env.chatDockFitsViewport,
          now: env.monotonicNow,
        }, signal),
        onSessionRenewed: showRenewedNotice,
      });
      await renderQueue?.drain();
      if (!isActive()) throw new DOMException("The operation was aborted.", "AbortError");
      env.reportAvailability("online");
      retryRef.current = null;
      update((message) => ({
        ...message,
        content: answer,
        generationState: "complete",
        statusStage: undefined,
        ...(suggestedQuestions.length > 0 ? { suggestedQuestions } : {}),
        ...(toolResults.size > 0 ? { toolResults: [...toolResults.values()] } : {}),
      }));
    } catch (requestError) {
      if (!mountedRef.current || abortRef.current !== controller) return;
      renderQueue?.cancel();
      const aborted = controller.signal.aborted
        || (requestError instanceof DOMException && requestError.name === "AbortError");
      if (aborted) {
        if (stopRequestedRef.current) {
          retryRef.current = null;
          state.setMessages((current) => current.map((item) => item.id === messageId
            ? { ...item, generationState: "stopped", retryAllowed: false, statusStage: undefined }
            : item));
        }
        return;
      }
      // 화면 도구를 이미 실행했다면 같은 질문을 다시 보내 조작을 반복하지 않는다.
      const toolsExecuted = requestError instanceof ChatTurnError && requestError.toolsExecuted;
      const retryAllowed = requestError instanceof ChatApiError && requestError.retryable && !toolsExecuted;
      const serverDelay = chatFailureRetryAfterMs(requestError);
      if (serverDelay > 0) {
        requestCooldownDeadlineRef.current = Math.max(requestCooldownDeadlineRef.current, env.now() + serverDelay);
      }
      const failureAvailability = chatFailureAvailability(requestError);
      if (failureAvailability) env.reportAvailability(failureAvailability);
      env.logChatFailureLocally("request", requestError);
      retryRef.current = retryAllowed ? pending : null;
      const failureNotice = requestError instanceof ChatApiError ? requestError.message : undefined;
      state.setMessages((current) => current.map((item) => item.id === messageId
        ? failedChatMessage({
          ...item, retryAllowed, statusStage: undefined,
          ...(failureNotice ? { failureNotice } : {}),
          ...(toolResults.size > 0 ? { toolResults: [...toolResults.values()] } : {}),
        }, false)
        : item));
      if (retryAllowed) beginRetryWait(serverDelay);
      else clearRetryWait();
    } finally {
      if (renderQueueRef.current === renderQueue) renderQueueRef.current = null;
      if (abortRef.current === controller) {
        abortRef.current = null;
        inFlightRef.current = false;
        stopRequestedRef.current = false;
        if (mountedRef.current) state.setIsLoading(false);
      }
    }
  };

  /**
   * 추론 서버가 오프라인으로 보여도 대화가 시작된 뒤에는 다시 보내 볼 수 있다.
   * 성공하면 상태가 온라인으로 돌아온다.
   */
  const canRequest = (availability: ChatAvailability) =>
    availability === "online" ||
    (availability === "offline" &&
      messagesRef.current.some((chatMessage) => chatMessage.role === "user"));

  /** 서버 cooldown이나 재시도 대기가 끝나기 전이면 true다. */
  const isWaiting = () =>
    env.now() < Math.max(requestCooldownDeadlineRef.current, retryWaitDeadlineRef.current);

  /**
   * 사용자 질문을 보낸다.
   *
   * 공백만 있는 입력, 요청할 수 없는 상태, 이미 진행 중인 요청은 무시한다.
   * responseMode는 화면 쪽 힌트이며 서버로 보내지 않는다. 고른 관점이나 빠른 시작의
   * 의도는 질문 문구 자체에 담겨 있다.
   */
  const sendMessage = async (
    content: string,
    responseMode: "default" | "explanation",
    snapshot: ChatTurnSnapshot,
  ) => {
    const message = content.trim();
    if (!mountedRef.current || !message || inFlightRef.current) return;
    if ((!canRequest(snapshot.availability) && !canSendUnverifiedExplanation(snapshot.availability, responseMode)) ||
      isWaiting()) {
      return;
    }
    const userMessageId = env.nextId("user");
    state.setMessages((current) => [
      ...current,
      { id: userMessageId, role: "user", content: message, kind: "message" },
    ]);
    const pending: PendingTurn = { message, userMessageId, responseMode };
    retryRef.current = pending;
    await performTurn(pending, snapshot);
  };

  /** 마지막 실패를 같은 말풍선에서 다시 보낸다. 재시도할 재료가 없거나 대기 중이면 무시한다. */
  const retry = async (snapshot: ChatTurnSnapshot) => {
    const pending = retryRef.current;
    if (!pending || !mountedRef.current || inFlightRef.current
      || (!canRequest(snapshot.availability) && !canSendUnverifiedExplanation(snapshot.availability, pending.responseMode))
      || isWaiting()) return;
    await performTurn(pending, snapshot);
  };

  /**
   * 진행 중인 응답 생성을 사용자의 뜻으로 중단한다.
   * 렌더 큐를 먼저 비워 이미 받은 글이 계속 흘러나오지 않게 하고 요청을 취소한다.
   * 서버는 연결이 끊긴 것을 보고 그 턴을 멈춘다.
   */
  const stopGenerating = () => {
    if (!inFlightRef.current || !abortRef.current) return;
    stopRequestedRef.current = true;
    renderQueueRef.current?.cancel();
    abortRef.current.abort();
  };

  /**
   * 답변 말풍선의 설정 선택지 버튼이다. 대화 턴 없이 같은 UI 실행기로 설정을 바로 바꾼다.
   * 바뀐 값은 다음 질문의 clientState로 서버에 전해진다.
   */
  const chooseSetting = (setting: PortfolioChoiceSetting, value: string) => {
    const { tool, argument } = CHOICE_SETTING_TARGETS[setting];
    Promise.resolve()
      .then(() => env.executePortfolioUiTool({ name: tool, input: { [argument]: value } }))
      .catch((error: unknown) => env.logChatFailureLocally("tool", error));
  };

  /**
   * 대화를 처음 상태로 되돌린다. 서버 채팅도 닫아 다음 질문은 새 채팅에서 시작한다.
   * 진행 중인 요청은 중단 안내 없이 조용히 정리한다.
   */
  const resetConversation = () => {
    stopRequestedRef.current = false;
    renderQueueRef.current?.cancel();
    abortRef.current?.abort();
    closeSession();
    pendingOpenAfterCloseRef.current = null;
    retryRef.current = null;
    clearRetryWait();
    state.setAudience(null);
    state.setMessages(initialMessages());
  };

  return {
    syncRetryWait,
    clearRetryWait,
    beginRetryWait,
    /** 언마운트 때 남은 재시도 대기 타이머를 걷는다. */
    disposeRetryWait: stopRetryWaitTimer,
    closeSession,
    performTurn,
    canRequest,
    sendMessage,
    retry,
    stopGenerating,
    chooseSetting,
    resetConversation,
  };
}

export type ChatTurnLifecycle = ReturnType<typeof createChatTurnLifecycle>;

/** 이동 도착 관측이 쓰는 브라우저 부분이다. */
export interface NavigationArrivalEnvironment {
  window: Pick<Window, "addEventListener" | "removeEventListener" | "setTimeout" | "clearTimeout"> & {
    location: Pick<Location, "pathname">;
  };
  document: Pick<Document, "getElementById" | "querySelector">;
  basePath: string;
  /** 아직 결말이 나지 않은 도구 결과 감시자들의 정리 함수다. 언마운트 때 모두 걷는다. */
  watchers: Set<() => void>;
  resolveTarget(anchor: string): HTMLElement | null;
  isTargetReady(target: HTMLElement): boolean;
  now(): number;
  /** 관측 판정기. 기본은 실제 observeToolNavigation이다. */
  observe?: typeof observeToolNavigation;
}

/**
 * 이동 도구가 정말 목적지에 닿았는지 지켜본다.
 *
 * 앵커가 있는 경로는 도착 이벤트를 기다린다. 앵커가 없는 경로(설정 페이지·연구 전체)도
 * 경로와 본문이 실제로 준비될 때까지 기다린다. 상한을 넘기면 실패로 판정한다.
 */
export function observeChatNavigationArrival(
  route: string,
  startedAt: number,
  signal: AbortSignal,
  environment: NavigationArrivalEnvironment,
): Promise<"arrived" | "failed"> {
  const { window, document, watchers } = environment;
  const hashIndex = route.indexOf("#");
  const anchor = hashIndex >= 0 ? decodeURIComponent(route.slice(hashIndex + 1)) : null;
  const observation = (environment.observe ?? observeToolNavigation)({
    route,
    basePath: environment.basePath,
    startedAt,
    minimumDelayMs: TOOL_OBSERVATION_MIN_DELAY_MS,
    timeoutMs: TOOL_ARRIVAL_TIMEOUT_MS,
    signal,
    now: environment.now,
    schedule: (callback, delay) => {
      const timer = window.setTimeout(callback, delay);
      return () => window.clearTimeout(timer);
    },
    read: () => {
      // URL이 먼저 바뀌어도 이전 페이지의 main을 도착으로 보지 않는다.
      const target = anchor
        ? environment.resolveTarget(anchor)
        : pathWithoutHash(route) === "/about-me/research"
          ? document.getElementById("research-experiments")?.closest("main")
          : document.querySelector<HTMLElement>('[data-option="theme-mode"]')?.closest("main");
      return {
        pathname: window.location.pathname,
        targetReady: !!target && environment.isTargetReady(target),
      };
    },
    subscribe: (arrived) => {
      const handleArrived = (event: Event) => {
        const detail = (event as CustomEvent<ChatActionTargetArrivedDetail>).detail;
        if (detail?.anchor) arrived(detail.anchor);
      };
      window.addEventListener(CHAT_ACTION_TARGET_ARRIVED_EVENT, handleArrived);
      return () => window.removeEventListener(CHAT_ACTION_TARGET_ARRIVED_EVENT, handleArrived);
    },
  });
  watchers.add(observation.cancel);
  return observation.completion.finally(() => watchers.delete(observation.cancel));
}
