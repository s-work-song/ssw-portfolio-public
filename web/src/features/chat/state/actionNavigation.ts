/**
 * 채팅 액션·도구가 지시한 화면 이동과 앵커 스크롤 연출을 맡는다.
 *
 * React를 모르는 순수 모듈이다. ChatProvider가 ref와 브라우저를 넘겨 만들고, 렌더마다
 * 달라지는 값(모션 억제·페이지 전환 설정·현재 경로·라우터)은 forMotion·forRoute에 그 렌더의
 * 값으로 넘긴다. Provider의 콜백은 원래 의존하던 값만 넘기므로 아이덴티티가 바뀌는 시점도 같다.
 *
 * 늦게 도착한 콜백은 토큰으로 거른다. 이동마다 actionNavigationTokenRef를, 스크롤 시도마다
 * actionScrollTokenRef를 올리므로 이미 지난 이동의 타이머·프레임·애니메이션 완료는
 * 새 이동을 완료하거나 지우거나 문서를 움직이지 못한다.
 */
import { MOBILE_QUERY } from "../constants.ts";
import {
  CHAT_ACTION_IN_PAGE_TAB_EVENT,
  CHAT_ACTION_NAVIGATE_EVENT,
  CHAT_ACTION_RESTORE_CHAT_INPUT_EVENT,
  CHAT_ACTION_TARGET_ABANDONED_EVENT,
  CHAT_ACTION_TARGET_ARRIVED_EVENT,
  CHAT_ACTION_TARGET_PREPARE_EVENT,
  aboutTabPathFromPath,
  normalizeNavigationPath,
  pathWithoutHash,
  type ChatActionInPageTabDetail,
  type ChatActionNavigateDetail,
  type ChatActionNavigationOptions,
  type ChatActionTargetArrivedDetail,
  type ChatActionTargetPrepareDetail,
} from "../navigation.ts";
import { navigationPathMatches } from "../workflow/toolNavigationObservation.ts";
import { MOBILE_HISTORY_MARKER, type PendingActionRoute } from "./chatPanelLifecycle.ts";
import { isPortfolioTargetAligned, isPortfolioTargetReady } from "../../portfolio-tools/viewTargetVisibility.ts";
import { createTargetLayoutStabilityCheck, resolvePortfolioNavigationTarget } from "../../portfolio-tools/experimentNavigation.ts";
import { agentExperimentViewTargetForAnchor } from "../../experiments/data/agentExperimentViewTargets.ts";
import type { PageTransition } from "../../settings/state/ThemeContext";

/**
 * 도구가 지시한 이동 경로가 이 포트폴리오 내부 경로인지 확인한다.
 * 기록 상세의 예전 주소는 `/about-me/log/view/?slug=...#section` 형태라 질의 문자열까지
 * 허용하되, `//호스트`와 스킴이 붙은 절대 주소는 통과시키지 않는다.
 */
export const SAFE_ROUTE_PATTERN =
  /^\/(?!\/)[\w\-/]*(\?[\w\-=&%.+]{0,256})?(#[\w\-]{0,64})?$/u;
/**
 * 액션 이동 시 문서 스크롤 연출의 길이 범위와 거리 환산 계수다.
 * 짧은 이동은 최소 시간을 보장해 뚝 끊기지 않게 하고, 먼 이동은 최대 시간에서
 * 잘라 답답해지지 않게 한다.
 */
const ACTION_SCROLL_MIN_DURATION_MS = 420;
const ACTION_SCROLL_MAX_DURATION_MS = 900;
const ACTION_SCROLL_MS_PER_PIXEL = 0.45;
/** 목적지 요소가 DOM에 나타나기를 기다리는 상한이다. 넘기면 포기한다. */
export const ACTION_TARGET_WAIT_TIMEOUT_MS = 3_000;
/** 페이지 진입 신호가 오지 않아도 이 시간 뒤에는 스크롤을 시작한다. */
export const ACTION_PAGE_ENTRY_FALLBACK_MS = 720;

/** 출발과 도착을 모두 부드럽게 만드는 가감속 곡선이다. */
export function easeInOutCubic(progress: number): number {
  return progress < 0.5
    ? 4 * progress * progress * progress
    : 1 - Math.pow(-2 * progress + 2, 3) / 2;
}

/** 빠르게 출발해 부드럽게 멈추는 감속 곡선이다. */
export function easeOutCubic(progress: number): number {
  return 1 - Math.pow(1 - progress, 3);
}

/**
 * 스크롤 거리에 비례한 연출 시간을 정한다.
 * 최소·최대 사이로 잘라, 아주 짧은 이동도 최대한 눈에 보이게 하고 아주 긴
 * 이동도 지루해지지 않게 한다.
 */
export function scrollDurationForDistance(distance: number): number {
  return Math.min(
    ACTION_SCROLL_MAX_DURATION_MS,
    Math.max(
      ACTION_SCROLL_MIN_DURATION_MS,
      Math.abs(distance) * ACTION_SCROLL_MS_PER_PIXEL,
    ),
  );
}



interface Ref<T> {
  current: T;
}

/** Provider가 가진 ref 중 이동 연출이 읽고 쓰는 것들이다. 이름은 Provider와 같다. */
export interface ActionNavigationRefs {
  actionScrollFrameRef: Ref<number | null>;
  actionScrollTimerRef: Ref<number | null>;
  actionTopScrollFrameRef: Ref<number | null>;
  actionPageEntryTimerRef: Ref<number | null>;
  actionTargetHighlightTimerRef: Ref<number | null>;
  chatInputRestoreTimerRef: Ref<number | null>;
  highlightedActionTargetRef: Ref<HTMLElement | null>;
  pendingActionAnchorRef: Ref<string | null>;
  pendingActionPathRef: Ref<string | null>;
  pendingActionAwaitingPageEntryRef: Ref<boolean>;
  activeActionNavigationRouteRef: Ref<string | null>;
  activeActionNavigationOptionsRef: Ref<ChatActionNavigationOptions | undefined>;
  actionNavigationAbortCleanupRef: Ref<(() => void) | null>;
  /** 이동마다 올리는 토큰이다. 지난 이동의 콜백은 이 값이 달라 아무 일도 하지 않는다. */
  actionNavigationTokenRef: Ref<number>;
  /** 스크롤 시도마다 올리는 토큰이다. 지난 스크롤의 프레임·재시도는 이 값이 달라 멈춘다. */
  actionScrollTokenRef: Ref<number>;
  pendingChatNavigationFocusRef: Ref<boolean>;
  isOpenRef: Ref<boolean>;
  mobileHistoryEntryRef: Ref<boolean>;
  pendingActionRouteRef: Ref<PendingActionRoute | null>;
}

/** 스크롤 연출의 시간과 곡선이다. 테스트는 시간을 고정값으로 바꿔 쓴다. */
export interface ActionScrollTiming {
  duration(distance: number): number;
  easeInOut(progress: number): number;
  easeOut(progress: number): number;
}

export interface ActionNavigationEnvironment {
  window: Window & typeof globalThis;
  document: Document;
  basePath: string;
  logChatFailureLocally(stage: "navigation", error: unknown): void;
  timing?: ActionScrollTiming;
}

/** 스크롤 연출이 그 렌더에서 보는 값이다. */
export interface ActionScrollSnapshot {
  motionSuppressed: boolean;
}

/** 경로 이동이 그 렌더에서 보는 값이다. */
export interface ActionRouteSnapshot extends ActionScrollSnapshot {
  pageTransition: PageTransition;
  pathname: string;
  router: { prefetch(path: string): void; push(path: string, options?: { scroll?: boolean }): void };
}

/** 모바일에서 패널부터 닫고 이동할 때 쓰는 Provider 콜백이다. */
export interface ActionRouteCollaborators {
  beginMobileClose(consumeHistoryEntry: boolean): void;
  navigateToActionTarget(route: string, options?: ChatActionNavigationOptions): void;
}

const DEFAULT_TIMING: ActionScrollTiming = {
  duration: scrollDurationForDistance,
  easeInOut: easeInOutCubic,
  easeOut: easeOutCubic,
};

export interface ActionNavigationDeps {
  refs: ActionNavigationRefs;
  env: ActionNavigationEnvironment;
}

export function createActionNavigation({ refs, env }: ActionNavigationDeps) {
  const {
    actionScrollFrameRef, actionScrollTimerRef, actionTopScrollFrameRef, actionPageEntryTimerRef,
    actionTargetHighlightTimerRef, chatInputRestoreTimerRef, highlightedActionTargetRef,
    pendingActionAnchorRef, pendingActionPathRef, pendingActionAwaitingPageEntryRef,
    activeActionNavigationRouteRef, activeActionNavigationOptionsRef, actionNavigationAbortCleanupRef,
    actionNavigationTokenRef, actionScrollTokenRef, pendingChatNavigationFocusRef,
    isOpenRef, mobileHistoryEntryRef, pendingActionRouteRef,
  } = refs;
  const { window, document } = env;
  const timing = env.timing ?? DEFAULT_TIMING;

  /**
   * 도구가 화면을 옮긴 뒤 채팅 입력창으로 포커스를 되돌린다.
   *
   * 이동을 요청한 사람은 곧바로 다음 말을 이어 가려 하므로, 도착 직후 입력창이
   * 다시 잡혀야 한다. 이동 예약이 없었다면 아무 일도 하지 않는다. 도착 애니메이션
   * 위에서 포커스를 옮기면 스크롤이 튀어, 짧게 지연한 뒤 이벤트로 알린다.
   */
  const restoreChatInputAfterNavigation = () => {
    if (!pendingChatNavigationFocusRef.current) return;
    pendingChatNavigationFocusRef.current = false;
    if (chatInputRestoreTimerRef.current !== null) {
      window.clearTimeout(chatInputRestoreTimerRef.current);
    }
    chatInputRestoreTimerRef.current = window.setTimeout(() => {
      chatInputRestoreTimerRef.current = null;
      window.dispatchEvent(new Event(CHAT_ACTION_RESTORE_CHAT_INPUT_EVENT));
    }, 220);
  };


  /**
   * 끝난 이동의 타이머·프레임·취소 구독만 정리한다. 오래된 콜백은 토큰으로 걸러낸다.
   * 앵커에 도착하지 못한 채 끝났으면 그 사실을 알려, 도착을 기다리던 쪽(둘러보기)이 바로 잠금을 풀게 한다.
   */
  const clearActionNavigation = (arrived = false) => {
    const abandonedAnchor = arrived ? null : pendingActionAnchorRef.current;
    actionScrollTokenRef.current += 1;
    if (actionScrollFrameRef.current !== null) window.cancelAnimationFrame(actionScrollFrameRef.current);
    if (actionTopScrollFrameRef.current !== null) window.cancelAnimationFrame(actionTopScrollFrameRef.current);
    if (actionScrollTimerRef.current !== null) window.clearTimeout(actionScrollTimerRef.current);
    if (actionPageEntryTimerRef.current !== null) window.clearTimeout(actionPageEntryTimerRef.current);
    actionScrollFrameRef.current = null;
    actionTopScrollFrameRef.current = null;
    actionScrollTimerRef.current = null;
    actionPageEntryTimerRef.current = null;
    pendingActionAnchorRef.current = null;
    pendingActionPathRef.current = null;
    pendingActionAwaitingPageEntryRef.current = false;
    activeActionNavigationRouteRef.current = null;
    activeActionNavigationOptionsRef.current = undefined;
    actionNavigationAbortCleanupRef.current?.();
    actionNavigationAbortCleanupRef.current = null;
    if (abandonedAnchor) {
      window.dispatchEvent(new CustomEvent<ChatActionTargetArrivedDetail>(
        CHAT_ACTION_TARGET_ABANDONED_EVENT,
        { detail: { anchor: abandonedAnchor } },
      ));
    }
  };


  /** 그 렌더의 모션 억제 여부로 스크롤 연출과 앵커 스크롤을 묶는다. */
  const forMotion = ({ motionSuppressed }: ActionScrollSnapshot) => {
    /**
     * 라우트와 해시가 함께 바뀌는 채팅 액션에서는 브라우저의 native smooth
     * scroll이 중간 프레임을 생략하기도 한다. 문서 스크롤을 직접 보간해
     * 이동 거리에 관계없이 출발과 도착을 눈으로 따라갈 수 있게 한다.
     */
    const animateDocumentScroll =
      (
        requestedTop: number,
        setFrame: (frame: number | null) => void,
        onComplete: () => void,
        easing: "ease-in-out" | "ease-out" = "ease-in-out",
        canContinue: () => boolean = () => true,
      ) => {
        if (!canContinue()) return;
        const scroller = document.scrollingElement;
        if (!scroller) {
          setFrame(null);
          onComplete();
          return;
        }

        const startTop = scroller.scrollTop;
        const maximumTop = Math.max(0, scroller.scrollHeight - window.innerHeight);
        const targetTop = Math.min(maximumTop, Math.max(0, requestedTop));
        const distance = targetTop - startTop;

        if (motionSuppressed || Math.abs(distance) <= 1) {
          scroller.scrollTo({ top: targetTop, behavior: "instant" });
          setFrame(null);
          onComplete();
          return;
        }

        const duration = timing.duration(distance);
        const startedAt = window.performance.now();
        const step = (timestamp: number) => {
          if (!canContinue()) return;
          const progress = Math.min(1, (timestamp - startedAt) / duration);
          const easedProgress =
            easing === "ease-out"
              ? timing.easeOut(progress)
              : timing.easeInOut(progress);
          scroller.scrollTo({
            top: startTop + distance * easedProgress,
            behavior: "instant",
          });

          if (progress >= 1) {
            scroller.scrollTo({ top: targetTop, behavior: "instant" });
            setFrame(null);
            onComplete();
            return;
          }
          setFrame(window.requestAnimationFrame(step));
        };

        setFrame(window.requestAnimationFrame(step));
      };


    /**
     * 예약해 둔 앵커로 문서를 스크롤하고 도착 지점을 잠시 강조한다.
     *
     * 앵커 요소는 페이지 전환 직후 아직 없을 수 있어 50ms 간격으로 최대 3초까지
     * 기다린다. 페이지·패널 진입 애니메이션이 재생 중이면 끝나기를 기다린 뒤
     * 위치를 잰다. 애니메이션 도중의 좌표로 스크롤하면 엉뚱한 곳에서 멈춘다.
     *
     * 도착하면 포커스·강조를 먼저 적용하고 도착 이벤트를 알린다. 강조는 1.65초
     * 뒤에 거두며 모션 억제 시 실험 목적지만 정적인 테두리로 표시한다. 끝내 요소를 찾지 못하면
     * 예약을 비우고 조용히 포기한다.
     */
    const scrollToPendingActionAnchor = () => {
      const anchor = pendingActionAnchorRef.current;
      if (!anchor) return;
      const navigationToken = actionNavigationTokenRef.current;
      const scrollToken = ++actionScrollTokenRef.current;
      const options = activeActionNavigationOptionsRef.current;
      const targetPath = pendingActionPathRef.current;
      const experimentDestination = agentExperimentViewTargetForAnchor(anchor);
      const checkStableLayout = createTargetLayoutStabilityCheck();
      const hasStableTargetLayout = (target: HTMLElement | null) => !experimentDestination
        || checkStableLayout(target, window.performance.now(),
          document.scrollingElement?.scrollTop ?? window.scrollY, window.innerWidth, window.innerHeight);
      const isCurrent = () => actionNavigationTokenRef.current === navigationToken
        && actionScrollTokenRef.current === scrollToken && pendingActionAnchorRef.current === anchor;
      if (actionScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(actionScrollFrameRef.current);
      }
      if (actionScrollTimerRef.current !== null) {
        window.clearTimeout(actionScrollTimerRef.current);
      }

      const targetHash = `#${encodeURIComponent(anchor)}`;
      if (window.location.hash !== targetHash) {
        const oldUrl = window.location.href;
        const targetUrl = new URL(oldUrl);
        targetUrl.hash = targetHash;
        const nextUrl = `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`;
        window.history.pushState(window.history.state, "", nextUrl);
        window.dispatchEvent(
          new window.HashChangeEvent("hashchange", {
            oldURL: oldUrl,
            newURL: targetUrl.href,
          }),
        );
      }

      const canContinue = () => {
        if (!isCurrent()) return false;
        if (options?.signal?.aborted || window.location.hash !== targetHash
          || !targetPath || !navigationPathMatches(targetPath, window.location.pathname, env.basePath)) {
          clearActionNavigation();
          return false;
        }
        return true;
      };
      if (!canContinue()) return;
      // URL이 그대로여도 이전 수동 선택을 복원한 뒤 실제 본문 커밋을 기다린다.
      window.dispatchEvent(new CustomEvent<ChatActionTargetPrepareDetail>(CHAT_ACTION_TARGET_PREPARE_EVENT, {
        detail: { anchor, signal: options?.signal },
      }));
      const startedAt = window.performance.now();
      const abandonPendingAction = () => {
        if (!isCurrent()) return;
        clearActionNavigation();
        restoreChatInputAfterNavigation();
      };
      const retryOrAbandon = () => {
        if (!canContinue()) return;
        if (
          window.performance.now() - startedAt <
          ACTION_TARGET_WAIT_TIMEOUT_MS
        ) {
          actionScrollTimerRef.current = window.setTimeout(scroll, 50);
        } else {
          abandonPendingAction();
        }
      };
      const completeTargetArrival = (target: HTMLElement) => {
        if (!canContinue()) return;
        const scroller = document.scrollingElement;
        const scrollTop = scroller?.scrollTop ?? window.scrollY;
        const maximumScrollTop = Math.max(
          0,
          (scroller?.scrollHeight ?? document.documentElement.scrollHeight) -
            window.innerHeight,
        );
        const targetStyle = window.getComputedStyle(target);
        const rootStyle = window.getComputedStyle(document.documentElement);
        const expectedTop =
          (Number.parseFloat(targetStyle.scrollMarginTop) || 0) +
          (Number.parseFloat(rootStyle.scrollPaddingTop) || 0);
        if (
          options?.isTargetReady?.() === false ||
          resolvePortfolioNavigationTarget(anchor) !== target ||
          !isPortfolioTargetReady(target) ||
          !hasStableTargetLayout(target) ||
          !isPortfolioTargetAligned(
            target,
            expectedTop,
            scrollTop,
            maximumScrollTop,
          )
        ) {
          retryOrAbandon();
          return;
        }
        clearActionNavigation(true);
        target.focus({ preventScroll: true });
        if (!motionSuppressed || experimentDestination) {
          if (actionTargetHighlightTimerRef.current !== null) {
            window.clearTimeout(actionTargetHighlightTimerRef.current);
          }
          highlightedActionTargetRef.current?.removeAttribute("data-chat-action-target");
          highlightedActionTargetRef.current = target;
          target.setAttribute("data-chat-action-target", motionSuppressed ? "static" : "true");
          actionTargetHighlightTimerRef.current = window.setTimeout(() => {
            target.removeAttribute("data-chat-action-target");
            if (highlightedActionTargetRef.current === target) highlightedActionTargetRef.current = null;
            actionTargetHighlightTimerRef.current = null;
          }, 1_650);
        }
        window.dispatchEvent(
          new CustomEvent<ChatActionTargetArrivedDetail>(
            CHAT_ACTION_TARGET_ARRIVED_EVENT,
            { detail: { anchor } },
          ),
        );
        restoreChatInputAfterNavigation();
      };

      const scroll = () => {
        if (!canContinue()) return;
        const target = resolvePortfolioNavigationTarget(anchor);
        if (!target || options?.isTargetReady?.() === false || !isPortfolioTargetReady(target)) {
          hasStableTargetLayout(null);
          retryOrAbandon();
          return;
        }
        if (!hasStableTargetLayout(target)) {
          retryOrAbandon();
          return;
        }

        const transitionElements = [
          target,
          target.closest<HTMLElement>(".about-page-content"),
          target.closest<HTMLElement>(".research-panel-content"),
        ].filter((element): element is HTMLElement => element !== null);
        const runningAnimations = motionSuppressed
          ? []
          : transitionElements.flatMap((element) =>
              element.getAnimations().filter((animation) => {
                const name = (animation as CSSAnimation).animationName ?? "";
                return (
                  animation.playState === "running" &&
                  (name.startsWith("about-page-") ||
                    name.startsWith("research-panel-"))
                );
              }),
            );
        if (runningAnimations.length > 0) {
          void Promise.allSettled(
            runningAnimations.map((animation) => animation.finished),
          ).then(() => {
            if (canContinue()) scroll();
          });
          return;
        }

        actionScrollTimerRef.current = null;
        const scroller = document.scrollingElement;
        const scrollTop = scroller?.scrollTop ?? window.scrollY;
        const targetStyle = window.getComputedStyle(target);
        const rootStyle = window.getComputedStyle(document.documentElement);
        const scrollMarginTop =
          Number.parseFloat(targetStyle.scrollMarginTop) || 0;
        const scrollPaddingTop =
          Number.parseFloat(rootStyle.scrollPaddingTop) || 0;
        const targetTop =
          scrollTop +
          target.getBoundingClientRect().top -
          scrollMarginTop -
          scrollPaddingTop;
        animateDocumentScroll(
          targetTop,
          (frame) => {
            if (isCurrent()) actionScrollFrameRef.current = frame;
          },
          () => {
            if (canContinue()) completeTargetArrival(target);
          },
          "ease-in-out",
          canContinue,
        );
      };
      actionScrollFrameRef.current = window.requestAnimationFrame(() => {
        if (!canContinue()) return;
        actionScrollFrameRef.current = window.requestAnimationFrame(scroll);
      });
    };


    return { animateDocumentScroll, scrollToPendingActionAnchor };
  };

  /** 그 렌더의 경로·설정·라우터로 경로 이동을 묶는다. */
  const forRoute = ({ motionSuppressed, pageTransition, pathname, router }: ActionRouteSnapshot) => {
    const { animateDocumentScroll, scrollToPendingActionAnchor } = forMotion({ motionSuppressed });
    /**
     * 액션·도구가 지시한 경로로 이동한다. 이 포트폴리오의 이동 경로는 모두 여기를 지난다.
     *
     * 먼저 경로가 내부 경로 형태인지 확인하고, 아니면 경고만 남기고 무시한다.
     * 같은 경로로의 중복 요청도 무시해 이동이 겹치지 않게 한다.
     *
     * 해시가 없으면 라우터에 맡기고 끝난다. 해시가 있고 같은 페이지면 곧바로
     * 앵커 스크롤로 넘어간다. 다른 About 탭으로 넘어갈 때는 셸이 전환 연출을
     * 맡을 수 있도록 취소 가능한 이벤트를 먼저 던지고, 아무도 처리하지 않았을
     * 때만 라우터로 직접 이동한다. 탭 전환 연출을 쓰는 경우에는 문서를 맨 위로
     * 먼저 올린다. 전환이 스크롤 중간에서 시작하면 새 페이지가 잘린 채 나타난다.
     *
     * 이동마다 토큰을 하나 올려, 늦게 도착한 콜백이 이미 지난 이동을 되살리지 못하게 한다.
     */
    const navigateToActionTarget =
      (route: string, options?: ChatActionNavigationOptions) => {
        if (options?.signal?.aborted) return;
        if (!SAFE_ROUTE_PATTERN.test(route)) {
          env.logChatFailureLocally("navigation", null);
          return;
        }
        // 새 DOM 준비 조건이 있는 요청은 같은 경로라도 별도 작업이다. 옛 도착을 재사용하지 않는다.
        if (activeActionNavigationRouteRef.current === route && !options) return;
        clearActionNavigation();
        activeActionNavigationRouteRef.current = route;
        activeActionNavigationOptionsRef.current = options;
        actionNavigationTokenRef.current += 1;
        const navigationToken = actionNavigationTokenRef.current;
        const isCurrent = () => actionNavigationTokenRef.current === navigationToken
          && !options?.signal?.aborted;
        const cancel = () => {
          if (actionNavigationTokenRef.current !== navigationToken) return;
          actionNavigationTokenRef.current += 1;
          pendingChatNavigationFocusRef.current = false;
          clearActionNavigation();
        };
        const cancelForScrollKey = (event: KeyboardEvent) => {
          if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) return;
          if ((event.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
          cancel();
        };
        const cancelForPointer = (event: PointerEvent) => {
          // 둘러보기 카드는 이동 중 버튼을 잠근다. 잠긴 버튼을 다시 눌러도 진행 중인 이동은 이어 간다.
          if ((event.target as HTMLElement | null)?.closest?.('[data-guided-tour-card]')) return;
          cancel();
        };
        options?.signal?.addEventListener("abort", cancel, { once: true });
        // 새 클릭·수동 스크롤은 도구의 예약된 이동보다 우선한다. 자체 스크롤 이벤트는 듣지 않는다.
        window.addEventListener('wheel', cancel, { passive: true });
        window.addEventListener('touchmove', cancel, { passive: true });
        window.addEventListener('pointerdown', cancelForPointer, { passive: true });
        window.addEventListener('keydown', cancelForScrollKey);
        actionNavigationAbortCleanupRef.current = () => {
          options?.signal?.removeEventListener("abort", cancel);
          window.removeEventListener('wheel', cancel);
          window.removeEventListener('touchmove', cancel);
          window.removeEventListener('pointerdown', cancelForPointer);
          window.removeEventListener('keydown', cancelForScrollKey);
        };

        const hashIndex = route.indexOf("#");
        const actionAnchor =
          hashIndex >= 0
            ? decodeURIComponent(route.slice(hashIndex + 1))
            : null;
        pendingActionAnchorRef.current = actionAnchor;
        const routePath = pathWithoutHash(route);
        pendingActionPathRef.current = routePath;
        if (!actionAnchor) {
          clearActionNavigation();
          router.prefetch(routePath);
          if (routePath === normalizeNavigationPath(pathname)) {
            window.scrollTo({ top: 0, behavior: "auto" });
          } else {
            router.push(routePath, { scroll: true });
          }
          return;
        }
        if (
          actionAnchor &&
          routePath === normalizeNavigationPath(pathname)
        ) {
          pendingActionAwaitingPageEntryRef.current = false;
          // 화면 안 탭이 바뀌는 이동은 페이지 간 이동처럼 탭 막대까지 먼저 올라간 뒤
          // 탭을 바꾼다. 스크롤과 탭 전환이 겹치면 무엇이 바뀌었는지 보이지 않는다.
          const tabQuery = new CustomEvent<ChatActionInPageTabDetail>(
            CHAT_ACTION_IN_PAGE_TAB_EVENT,
            { detail: { anchor: actionAnchor, tabBar: null } },
          );
          window.dispatchEvent(tabQuery);
          const tabBar = tabQuery.detail.tabBar;
          if (!tabBar || motionSuppressed || pageTransition === "none") {
            scrollToPendingActionAnchor();
            return;
          }
          const tabBarTop = tabBar.getBoundingClientRect().top;
          const tabBarMargin =
            Number.parseFloat(window.getComputedStyle(tabBar).scrollMarginTop) || 0;
          // 탭 막대가 이미 화면 위쪽 절반에 보이면 올라갈 필요가 없다.
          if (tabBarTop >= tabBarMargin - 1 && tabBarTop <= window.innerHeight / 2) {
            scrollToPendingActionAnchor();
            return;
          }
          const currentTop = document.scrollingElement?.scrollTop ?? window.scrollY;
          animateDocumentScroll(
            currentTop + tabBarTop - tabBarMargin,
            (frame) => {
              if (isCurrent()) actionTopScrollFrameRef.current = frame;
            },
            () => {
              if (isCurrent()) scrollToPendingActionAnchor();
            },
            "ease-out",
            isCurrent,
          );
          return;
        }

        const currentTabPath = aboutTabPathFromPath(pathname);
        const targetTabPath = aboutTabPathFromPath(routePath);
        const attractTab =
          currentTabPath !== null &&
          targetTabPath !== null &&
          currentTabPath !== targetTabPath;
        const shouldStageTab =
          attractTab &&
          !motionSuppressed &&
          pageTransition !== "none";

        router.prefetch(routePath);

        const dispatchNavigation = () => {
          if (!isCurrent()) return;
          const event = new CustomEvent<ChatActionNavigateDetail>(
            CHAT_ACTION_NAVIGATE_EVENT,
            {
              cancelable: true,
              detail: { route, attractTab: shouldStageTab },
            },
          );
          pendingActionAwaitingPageEntryRef.current =
            !motionSuppressed &&
            pageTransition !== "none";
          const handledByAboutLayout = !window.dispatchEvent(event);
          if (!handledByAboutLayout) {
            pendingActionAwaitingPageEntryRef.current = false;
            router.push(routePath, { scroll: false });
          }
        };

        if (!shouldStageTab) {
          dispatchNavigation();
          return;
        }

        const currentScrollTop =
          document.scrollingElement?.scrollTop ?? window.scrollY;
        if (Math.abs(currentScrollTop) < 1) {
          dispatchNavigation();
          return;
        }

        animateDocumentScroll(
          0,
          (frame) => {
            if (isCurrent()) actionTopScrollFrameRef.current = frame;
          },
          () => {
            if (isCurrent()) dispatchNavigation();
          },
          "ease-out",
          isCurrent,
        );
      };


    return { navigateToActionTarget };
  };

  /**
   * 이동 요청을 받아 지금 화면에 맞는 방식으로 처리한다.
   *
   * 모바일에서 패널이 열려 있으면 목적지를 예약해 두고 패널부터 닫는다.
   * 전체 화면을 덮은 패널 뒤에서 페이지가 바뀌면 사용자가 이동을 놓치기
   * 때문이다. 그 밖에는 곧바로 이동한다.
   */
  const navigateRoute = (
    route: string,
    options: ChatActionNavigationOptions | undefined,
    { beginMobileClose, navigateToActionTarget }: ActionRouteCollaborators,
  ) => {
      if (options?.signal?.aborted) return;
      if (
        window.matchMedia(MOBILE_QUERY).matches &&
        isOpenRef.current
      ) {
        pendingActionRouteRef.current = { route, options };
        beginMobileClose(
          mobileHistoryEntryRef.current &&
            window.history.state?.[MOBILE_HISTORY_MARKER] === true,
        );
        return;
      }
      navigateToActionTarget(route, options);
    };

  return {
    restoreChatInputAfterNavigation,
    clearActionNavigation,
    forMotion,
    forRoute,
    navigateRoute,
  };
}

export type ActionNavigation = ReturnType<typeof createActionNavigation>;
