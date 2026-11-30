/**
 * 채팅 패널 DOM에 붙는 일(젤리 엔진 수명, 목록 바닥 고정, 포커스 복원, 둘러보기 카드 높이,
 * 입력창 전송)의 본문이다.
 *
 * React를 모르는 순수 함수다. ChatWidget의 effect·핸들러가 그때의 DOM·ref·값을 넘겨 부르고,
 * 정리 함수가 있으면 그대로 effect의 정리로 돌려준다. 언제 다시 붙일지(의존성)는 ChatWidget이
 * 정한다. 패널을 다시 열 때마다 DOM 세대(panelGeneration)가 바뀌면 ChatWidget이 이전 정리를
 * 부른 뒤 새 DOM으로 다시 붙인다.
 */
import type { ChatAvailability } from "../types";

/** 바닥에서 이만큼 안쪽이면 바닥을 보고 있는 것으로 본다. */
export const BOTTOM_PIN_THRESHOLD_PX = 64;
/** 손가락을 이만큼 넘게 아래로 끌어야 목록을 위로 올린 것으로 본다. 탭의 미세한 흔들림은 무시한다. */
export const TOUCH_SCROLL_UP_SLOP_PX = 6;

interface Ref<T> {
  current: T;
}

type FrameWindow = Pick<Window, "requestAnimationFrame" | "cancelAnimationFrame">;
type TimerWindow = Pick<Window, "setTimeout" | "clearTimeout">;

/** 젤리 엔진(lib/ElasticJellyPanel)에서 이 모듈이 쓰는 부분이다. */
export interface JellyPanelEngine {
  open(options: { animate: boolean }): void;
  destroy(): void;
}

export type JellyPanelConstructor = new (
  trigger: HTMLElement,
  panel: HTMLElement,
  options: { onSurfaceReadyChange: (ready: boolean) => void },
) => JellyPanelEngine;

/**
 * 젤리 연출을 패널 DOM 하나에 붙인다. 고정 패널에서 플로팅으로 막 바뀐 경우에는 위치
 * 전환 애니메이션을 한 프레임 끄고 시작해 패널이 화면을 가로지르지 않게 한다.
 *
 * 엔진은 지연 로딩이다. 정리한 뒤에 늦게 불러와져도 이전 DOM에는 엔진을 만들지 않는다.
 * 불러오지 못하거나 초기화에 실패하면 onUnavailable로 알려 평범한 패널로 되돌린다.
 */
export function connectJellyPanel({
  window, panel, trigger, transitionedFromDock, load, jellyRef, onSurfaceReadyChange, onUnavailable,
}: {
  window: FrameWindow;
  panel: HTMLElement;
  trigger: HTMLElement;
  transitionedFromDock: boolean;
  load: () => Promise<{ default: JellyPanelConstructor }>;
  jellyRef: Ref<JellyPanelEngine | null>;
  onSurfaceReadyChange: (ready: boolean) => void;
  onUnavailable: () => void;
}): () => void {
  let layoutTransitionResetFrame = 0;
  if (transitionedFromDock) {
    panel.style.transition = "none";
    void panel.offsetHeight;
    layoutTransitionResetFrame = window.requestAnimationFrame(() =>
      panel.style.removeProperty("transition"),
    );
  }

  // 젤리 엔진은 캔버스 물리 계산이라 무겁고 이 연출에서만 쓴다. 첫 화면
  // 번들에 싣지 않고 패널이 실제로 열릴 때 불러온다.
  let cancelled = false;
  let engine: JellyPanelEngine | null = null;
  void load()
    .then(({ default: JellyPanel }) => {
      if (cancelled) return;
      try {
        engine = new JellyPanel(trigger, panel, {
          onSurfaceReadyChange,
        });
        jellyRef.current = engine;
        engine.open({ animate: !transitionedFromDock });
      } catch (initError) {
        console.error("젤리 패널 애니메이션을 시작하지 못했습니다.", initError);
        engine?.destroy();
        engine = null;
        jellyRef.current = null;
        onUnavailable();
      }
    })
    .catch((loadError: unknown) => {
      if (cancelled) return;
      console.error(
        "젤리 패널 애니메이션 모듈을 불러오지 못했습니다.",
        loadError,
      );
      onUnavailable();
    });

  return () => {
    cancelled = true;
    window.cancelAnimationFrame(layoutTransitionResetFrame);
    panel.style.removeProperty("transition");
    engine?.destroy();
    jellyRef.current = null;
    // 엔진이 수축을 마치기 전에 정리되면 FAB에 남는 인라인 레이어 값을 되돌린다.
    trigger.style.zIndex = "";
  };
}

/**
 * 새 답변·오류가 생기거나 패널이 열릴 때 목록을 바닥에 붙인다.
 *
 * 열림 여부가 같아도 패널 DOM 세대가 바뀌었으면 새 목록이라 바닥 고정을 처음부터 다시 잡는다.
 * 방문자가 새 질문을 보냈으면 위로 올려 둔 상태여도 다시 붙인다. 보낸 질문과 답변이
 * 시작되는 자리를 보여 줘야 한다. 같은 목록에서 사용자가 올려 둔 의도는 그대로 둔다.
 */
export function updateBottomPinForCommit({
  isOpen, panelGeneration, userMessageCount, messageListRef, wasOpenForScrollRef,
  scrollPanelGenerationRef, userMessageCountRef, lastListScrollTopRef, isBottomPinnedRef, schedulePinnedScroll,
}: {
  isOpen: boolean;
  panelGeneration: number;
  userMessageCount: number;
  messageListRef: Ref<Pick<HTMLElement, "scrollTop"> | null>;
  wasOpenForScrollRef: Ref<boolean>;
  scrollPanelGenerationRef: Ref<number>;
  userMessageCountRef: Ref<number>;
  lastListScrollTopRef: Ref<number>;
  isBottomPinnedRef: Ref<boolean>;
  schedulePinnedScroll: () => void;
}): void {
  const justOpened = isOpen && (!wasOpenForScrollRef.current
    || scrollPanelGenerationRef.current !== panelGeneration);
  const sentQuestion = userMessageCount > userMessageCountRef.current;
  userMessageCountRef.current = userMessageCount;
  if (justOpened) {
    lastListScrollTopRef.current = messageListRef.current?.scrollTop ?? 0;
  }
  if (justOpened || sentQuestion) isBottomPinnedRef.current = true;
  if (isOpen && isBottomPinnedRef.current) schedulePinnedScroll();
  wasOpenForScrollRef.current = isOpen;
  scrollPanelGenerationRef.current = panelGeneration;
}

/**
 * 목록 스크롤을 보고 바닥 고정 여부를 갱신한다.
 * 키보드 전환처럼 우리가 일으킨 스크롤 동안에는(보존 기간) 판단을 미룬다.
 * 그 사이의 좌표로 판단하면 사용자가 올린 것으로 잘못 읽는다.
 *
 * 바닥 근처인지만 보면 문턱 안쪽으로 조금 올린 것은 고정으로 남아, 답변이
 * 자랄 때마다 다시 끌려 내려간다. 그래서 위로 움직였으면 문턱 안쪽이어도 푼다.
 * 답변이 짧아져 브라우저가 scrollTop을 깎은 경우는 여전히 바닥이라 풀지 않는다.
 */
export function updatePinAfterListScroll({
  messageListRef, lastListScrollTopRef, isBottomPinnedRef, preservePinUntilRef, now, cancelPinnedScroll,
}: {
  messageListRef: Ref<Pick<HTMLElement, "scrollTop" | "scrollHeight" | "clientHeight"> | null>;
  lastListScrollTopRef: Ref<number>;
  isBottomPinnedRef: Ref<boolean>;
  preservePinUntilRef: Ref<number>;
  now: number;
  cancelPinnedScroll: () => void;
}): void {
  const list = messageListRef.current;
  if (!list) return;
  const previousScrollTop = lastListScrollTopRef.current;
  lastListScrollTopRef.current = list.scrollTop;
  if (
    isBottomPinnedRef.current &&
    now < preservePinUntilRef.current
  ) {
    return;
  }
  const distance = list.scrollHeight - list.scrollTop - list.clientHeight;
  const movedUp = list.scrollTop < previousScrollTop - 1 && distance > 1;
  isBottomPinnedRef.current =
    !movedUp && distance <= BOTTOM_PIN_THRESHOLD_PX;
  if (!isBottomPinnedRef.current) cancelPinnedScroll();
}

/**
 * 사용자가 위로 올리기 시작하면 scroll 이벤트를 기다리지 않고 바닥 고정을 푼다.
 * 이미 맨 위면 풀지 않는다. 짧은 대화에서 휠만 굴렸는데 고정이 풀리면 뒤이은
 * 답변이 길어져도 따라 내려가지 않는다.
 */
export function releasePinForUpwardScroll({
  messageListRef, isBottomPinnedRef, handleUserScrollIntent,
}: {
  messageListRef: Ref<Pick<HTMLElement, "scrollTop"> | null>;
  isBottomPinnedRef: Ref<boolean>;
  handleUserScrollIntent: () => void;
}): void {
  handleUserScrollIntent();
  const list = messageListRef.current;
  if (list && list.scrollTop > 0) isBottomPinnedRef.current = false;
}

/** 휠을 위로 굴렸는지다. Ctrl+휠은 화면 확대라 목록 스크롤이 아니다. */
export function wheelScrollsListUp(event: Pick<globalThis.WheelEvent, "deltaY" | "ctrlKey">): boolean {
  return event.deltaY < 0 && !event.ctrlKey;
}

/** 손가락을 아래로 끌었는지다. 그러면 목록은 위로 올라간다. */
export function touchDragsListUp(startY: number, event: { touches: ArrayLike<{ clientY: number }> }): boolean {
  const y = event.touches[0]?.clientY;
  return y !== undefined && y - startY > TOUCH_SCROLL_UP_SLOP_PX;
}

/**
 * 패널 밖 카드가 붙어 패널이 줄어드는 동안, 줄어드는 속도에 맞춰 목록을
 * 따라 내린다. 한 번에 내리면 레이아웃이 바뀌는 도중이라 어긋난다.
 * 정리하면 남은 프레임·타이머를 걷어, 교체된 이전 목록을 붙잡지 않는다.
 */
export function followShrinkingPanel({
  window, list, durationMs,
}: {
  window: FrameWindow & TimerWindow & { performance: Pick<Performance, "now"> };
  list: Pick<HTMLElement, "scrollTop" | "scrollHeight" | "clientHeight">;
  durationMs: number;
}): () => void {
  const initialScrollTop = list.scrollTop;
  const startedAt = window.performance.now();
  let frame = 0;
  const followShrinkingPanel = (now: number) => {
    const progress = Math.min(
      1,
      (now - startedAt) / durationMs,
    );
    const eased = 1 - (1 - progress) ** 3;
    const maxScrollTop = Math.max(
      0,
      list.scrollHeight - list.clientHeight,
    );
    list.scrollTop =
      initialScrollTop + (maxScrollTop - initialScrollTop) * eased;
    if (progress < 1) {
      frame = window.requestAnimationFrame(followShrinkingPanel);
    }
  };
  frame = window.requestAnimationFrame(followShrinkingPanel);
  const settleTimer = window.setTimeout(() => {
    list.scrollTop = list.scrollHeight;
  }, durationMs + 80);

  return () => {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(settleTimer);
  };
}

/**
 * 열면 입력창으로, 닫으면 플로팅 버튼으로 포커스를 옮긴다. 모바일에서는
 * 요청한 경우에만 입력창을 잡는다. 여는 즉시 키보드가 올라오면 패널이 가려진다.
 * 정리하면 아직 실행되지 않은 포커스 프레임을 걷어, 교체된 이전 입력창을 잡지 않는다.
 */
export function scheduleOpenFocus({
  window, isOpen, isClosing, availability, isMobile, focusInputOnOpen, wasOpenRef, inputRef, triggerRef,
}: {
  window: FrameWindow;
  isOpen: boolean;
  isClosing: boolean;
  availability: ChatAvailability;
  isMobile: boolean;
  focusInputOnOpen: boolean;
  wasOpenRef: Ref<boolean>;
  inputRef: Ref<Pick<HTMLElement, "focus"> | null>;
  triggerRef: Ref<Pick<HTMLElement, "focus"> | null>;
}): () => void {
  let focusFrame = 0;
  if (
    isOpen &&
    !isClosing &&
    availability === "online" &&
    (!isMobile || focusInputOnOpen)
  ) {
    focusFrame = window.requestAnimationFrame(() => inputRef.current?.focus());
  } else if (!isOpen && wasOpenRef.current) {
    focusFrame = window.requestAnimationFrame(() => triggerRef.current?.focus());
  }
  wasOpenRef.current = isOpen;
  return () => window.cancelAnimationFrame(focusFrame);
}

/**
 * 응답이 끝나면 입력창으로 포커스를 되돌린다. 다만 응답 중에 사용자가
 * 패널 밖으로 나갔다면 끌어오지 않는다. 읽던 자리를 뺏는 셈이 된다.
 *
 * 패널 DOM 세대가 바뀌면 이전 패널의 기록은 버린다. 새 패널에서 시작한 응답만 복원한다.
 */
export function trackResponseFocusRestore({
  window, document, panelGeneration, isLoading, isOpen, isClosing, availability,
  focusPanelGenerationRef, focusWasInsidePanelDuringLoadingRef, wasLoadingRef, panelRef, inputRef,
}: {
  window: FrameWindow & { Node: typeof Node };
  document: Pick<Document, "activeElement" | "body" | "documentElement">;
  panelGeneration: number;
  isLoading: boolean;
  isOpen: boolean;
  isClosing: boolean;
  availability: ChatAvailability;
  focusPanelGenerationRef: Ref<number>;
  focusWasInsidePanelDuringLoadingRef: Ref<boolean>;
  wasLoadingRef: Ref<boolean>;
  panelRef: Ref<Pick<HTMLElement, "contains"> | null>;
  inputRef: Ref<Pick<HTMLElement, "focus"> | null>;
}): (() => void) | undefined {
  if (focusPanelGenerationRef.current !== panelGeneration) {
    focusPanelGenerationRef.current = panelGeneration;
    focusWasInsidePanelDuringLoadingRef.current = false;
    wasLoadingRef.current = isLoading;
    return;
  }
  const wasLoading = wasLoadingRef.current;
  const panel = panelRef.current;
  const activeElement = document.activeElement;

  if (!wasLoading && isLoading) {
    focusWasInsidePanelDuringLoadingRef.current = Boolean(
      panel && activeElement instanceof window.Node && panel.contains(activeElement),
    );
  }

  let restoreFrame = 0;
  if (wasLoading && !isLoading) {
    const shouldRestoreInputFocus = Boolean(
      panel &&
        (focusWasInsidePanelDuringLoadingRef.current ||
          (activeElement instanceof window.Node && panel.contains(activeElement))),
    );
    focusWasInsidePanelDuringLoadingRef.current = false;

    if (
      shouldRestoreInputFocus &&
      isOpen &&
      !isClosing &&
      availability === "online"
    ) {
      restoreFrame = window.requestAnimationFrame(() => {
        const currentPanel = panelRef.current;
        const currentInput = inputRef.current;
        const currentActiveElement = document.activeElement;
        const focusStayedInPanel = Boolean(
          currentPanel &&
            currentActiveElement instanceof window.Node &&
            currentPanel.contains(currentActiveElement),
        );
        const focusWasReleasedWithControl =
          currentActiveElement === document.body ||
          currentActiveElement === document.documentElement;

        if (currentInput && (focusStayedInPanel || focusWasReleasedWithControl)) {
          currentInput.focus({ preventScroll: true });
        }
      });
    }
  }

  wasLoadingRef.current = isLoading;
  return () => window.cancelAnimationFrame(restoreFrame);
}

/**
 * 도구가 화면을 옮긴 뒤 보내는 복원 신호(eventName)를 받아 입력창을 다시 잡는다.
 * 정리하면 리스너와 아직 실행되지 않은 포커스 프레임을 함께 걷는다.
 */
export function listenChatInputRestore({
  window, eventName, canRestore, inputRef,
}: {
  window: FrameWindow & Pick<Window, "addEventListener" | "removeEventListener">;
  eventName: string;
  canRestore: boolean;
  inputRef: Ref<Pick<HTMLElement, "focus"> | null>;
}): () => void {
  let restoreFrame = 0;
  const restoreChatInputFocus = () => {
    if (!canRestore) return;
    window.cancelAnimationFrame(restoreFrame);
    restoreFrame = window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
  };
  window.addEventListener(
    eventName,
    restoreChatInputFocus,
  );
  return () => {
    window.cancelAnimationFrame(restoreFrame);
    window.removeEventListener(
      eventName,
      restoreChatInputFocus,
    );
  };
}

/**
 * 패널 밖 둘러보기 카드의 높이를 CSS 변수로 알려, 본문이 카드에 가리지 않게 한다.
 * 교체되지 않는 바깥 카드 DOM만 관측한다. ResizeObserver가 없는 환경에서는 한 번만 재고 만다.
 */
export function observeExternalGuideHeight({
  window, root, guide,
}: {
  window: FrameWindow & { ResizeObserver?: typeof ResizeObserver };
  root: Pick<HTMLElement, "style">;
  guide: Element;
}): () => void {
  const updateHeight = (height: number) => {
    root.style.setProperty(
      "--guided-tour-external-height",
      `${Math.ceil(height)}px`,
    );
  };
  const Observer = window.ResizeObserver;
  if (typeof Observer === "undefined") {
    const frame = window.requestAnimationFrame(() =>
      updateHeight(guide.getBoundingClientRect().height),
    );
    return () => {
      window.cancelAnimationFrame(frame);
      root.style.removeProperty("--guided-tour-external-height");
    };
  }

  const observer = new Observer(([entry]) => {
    if (!entry) return;
    const borderSize = entry.borderBoxSize[0]?.blockSize;
    updateHeight(borderSize ?? entry.contentRect.height);
  });
  observer.observe(guide);
  return () => {
    observer.disconnect();
    root.style.removeProperty("--guided-tour-external-height");
  };
}

/** 전송 버튼을 막을지다. 보낼 수 없는 상태이거나 공백만 있으면 막는다. 입력창 자체는 막지 않는다. */
export function composerSubmitDisabled(canSend: boolean, draft: string): boolean {
  return !canSend || draft.trim().length === 0;
}

/**
 * 입력창의 질문을 보낸다.
 * 공백만 있거나 보낼 수 없는 상태(응답 중·대기 중·오프라인)면 초안과 입력 이력을 그대로 둔다.
 * 보낼 때는 전송 직전에 비워, 답변을 기다리는 동안 같은 질문을 다시 보내지 않게 한다.
 */
export async function submitChatDraft({
  draft, canSend, resetInputHistoryNavigation, setDraft, sendMessage,
}: {
  draft: string;
  canSend: boolean;
  resetInputHistoryNavigation: (draft: string) => void;
  setDraft: (draft: string) => void;
  sendMessage: (message: string) => Promise<void>;
}): Promise<void> {
  const message = draft.trim();
  if (!message || !canSend) return;
  resetInputHistoryNavigation("");
  setDraft("");
  await sendMessage(message);
}

/**
 * 빠른 시작을 실행한다. 질문 전송과 콘텐츠 이동을 함께 시작한다. 보낼 수 없으면 아무것도 하지 않는다.
 *
 * 이동은 다음 프레임으로 미룬다. 같은 프레임에 라우팅까지 밀어 넣으면
 * 방금 추가한 사용자 말풍선이 그려지기 전에 화면이 흔들리기 때문이다.
 */
export function startQuickAction<Action extends string>({
  canSend, setActiveQuickDestination, sendMessage, requestAnimationFrame, navigateAction,
}: {
  canSend: boolean;
  setActiveQuickDestination: (action: Action) => void;
  sendMessage: (prompt: string, responseMode: "explanation") => Promise<void>;
  requestAnimationFrame: (callback: () => void) => number;
  navigateAction: (action: Action) => void;
}, prompt: string, actionId: Action): void {
  if (!canSend) return;
  setActiveQuickDestination(actionId);
  void sendMessage(prompt, "explanation");
  requestAnimationFrame(() => navigateAction(actionId));
}

/** 온보딩에서 관점을 고르면 저장하고 그 관점의 첫 질문을 바로 보낸다. 보낼 수 없으면 고르지도 않는다. */
export function chooseAudience<Choice extends string>({
  canSend, selectAudience, sendMessage,
}: {
  canSend: boolean;
  selectAudience: (choice: Choice) => void;
  sendMessage: (prompt: string, responseMode: "explanation") => Promise<void>;
}, choice: Choice, prompt: string): void {
  if (!canSend) return;
  selectAudience(choice);
  void sendMessage(prompt, "explanation");
}
