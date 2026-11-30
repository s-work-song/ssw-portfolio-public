"use client";

import { useCallback, useEffect, useRef } from "react";
import { ACTION_ROUTES } from "../constants";
import {
  CHAT_ACTION_PAGE_ENTERED_EVENT,
  normalizeNavigationPath,
  type ChatActionNavigationOptions,
  type ChatActionPageEnteredDetail,
} from "../navigation";
import { logChatFailureLocally } from "../transport/chatFailure";
import type { ActionId } from "../types";
import {
  ACTION_PAGE_ENTRY_FALLBACK_MS,
  createActionNavigation,
  type ActionRouteSnapshot,
  type ActionNavigation,
} from "./actionNavigation";
import type { ChatSharedRefs } from "./useChatSharedRefs";
import { getBasePath } from "../../../lib/env";

interface UseChatActionNavigationOptions extends ActionRouteSnapshot {
  shared: ChatSharedRefs;
}

/**
 * 액션·도구가 지시한 화면 이동과 앵커 스크롤·강조 연출(actionNavigation)을 Provider 수명에 묶는다.
 *
 * 이동 상태는 모두 ref에 있어 부를 때마다 모듈을 묶어도 같은 일을 하고, 렌더 중에는 만들지 않는다.
 * 콜백은 원래 의존하던 렌더 값(모션 억제·페이지 전환·경로·라우터)만 넘긴다. 이동마다 토큰
 * (actionNavigationTokenRef·actionScrollTokenRef)을 올려, 늦게 도착한 콜백이 이미 지난 이동을
 * 되살리지 못하게 한다.
 *
 * 예약한 경로 도착·페이지 진입 신호를 받아 앵커 스크롤을 시작하고, 언마운트 때 남은 프레임·
 * 타이머·강조를 걷는다.
 */
export function useChatActionNavigation({
  shared, motionSuppressed, pageTransition, pathname, router,
}: UseChatActionNavigationOptions) {
  const actionScrollFrameRef = useRef<number | null>(null);
  const actionScrollTimerRef = useRef<number | null>(null);
  const actionTopScrollFrameRef = useRef<number | null>(null);
  const actionPageEntryTimerRef = useRef<number | null>(null);
  const actionTargetHighlightTimerRef = useRef<number | null>(null);
  const chatInputRestoreTimerRef = useRef<number | null>(null);
  const highlightedActionTargetRef = useRef<HTMLElement | null>(null);
  const pendingActionAnchorRef = useRef<string | null>(null);
  const pendingActionPathRef = useRef<string | null>(null);
  const pendingActionAwaitingPageEntryRef = useRef(false);
  const activeActionNavigationRouteRef = useRef<string | null>(null);
  const activeActionNavigationOptionsRef = useRef<ChatActionNavigationOptions | undefined>(undefined);
  const actionNavigationAbortCleanupRef = useRef<(() => void) | null>(null);
  const actionNavigationTokenRef = useRef(0);
  const actionScrollTokenRef = useRef(0);

  /** 이동 모듈을 이 Provider의 ref·브라우저에 묶는다. */
  const actionNavigation = useCallback((): ActionNavigation => createActionNavigation({
    refs: {
      actionScrollFrameRef, actionScrollTimerRef, actionTopScrollFrameRef, actionPageEntryTimerRef,
      actionTargetHighlightTimerRef, chatInputRestoreTimerRef, highlightedActionTargetRef,
      pendingActionAnchorRef, pendingActionPathRef, pendingActionAwaitingPageEntryRef,
      activeActionNavigationRouteRef, activeActionNavigationOptionsRef, actionNavigationAbortCleanupRef,
      actionNavigationTokenRef, actionScrollTokenRef,
      pendingChatNavigationFocusRef: shared.pendingChatNavigationFocusRef,
      isOpenRef: shared.isOpenRef,
      mobileHistoryEntryRef: shared.mobileHistoryEntryRef,
      pendingActionRouteRef: shared.pendingActionRouteRef,
    },
    env: { window, document, basePath: getBasePath(), logChatFailureLocally },
  }), [shared]);

  /** 예약해 둔 앵커로 문서를 스크롤하고 도착 지점을 잠시 강조한다. */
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

  /** 둘러보기가 끝나거나 멈출 때 남은 도착 강조를 거둔다. 지금 강조된 요소를 돌려준다. */
  const clearActionTargetHighlight = useCallback((): HTMLElement | null => {
    if (actionTargetHighlightTimerRef.current !== null) {
      window.clearTimeout(actionTargetHighlightTimerRef.current);
      actionTargetHighlightTimerRef.current = null;
    }
    const highlightedTarget = highlightedActionTargetRef.current;
    highlightedTarget?.removeAttribute("data-chat-action-target");
    highlightedActionTargetRef.current = null;
    return highlightedTarget;
  }, []);

  // 언마운트 때 남은 이동 리스너·프레임·타이머·강조 표시를 걷는다.
  // 하나라도 남으면 사라진 화면을 향해 스크롤과 setState가 일어난다.
  useEffect(() => () => {
    actionNavigationAbortCleanupRef.current?.();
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
  }, []);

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

  return { actionNavigation, navigateToActionTarget, clearActionTargetHighlight };
}

interface UseChatRouteCommandsOptions {
  shared: ChatSharedRefs;
  actionNavigation: () => ActionNavigation;
  navigateToActionTarget: (route: string, options?: ChatActionNavigationOptions) => void;
  beginMobileClose: (consumeHistoryEntry: boolean) => void;
}

/**
 * 바깥(도구·답변 버튼·둘러보기)에 내보내는 이동 명령이다. 패널 수명(모바일 닫기)과 이동 연출을
 * 함께 써야 해서 두 훅 뒤에 둔다.
 */
export function useChatRouteCommands({
  shared, actionNavigation, navigateToActionTarget, beginMobileClose,
}: UseChatRouteCommandsOptions) {
  const { navigateRouteRef } = shared;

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
  }, [navigateRoute, navigateRouteRef]);

  /**
   * 라우트가 바뀔 때마다 아이덴티티가 흔들리지 않는 이동 함수다.
   * WebMCP 도구 등록이 마운트당 한 번만 일어나게 하는 것이 목적이다.
   */
  const stableNavigateRoute = useCallback(
    (route: string, options?: ChatActionNavigationOptions) => navigateRouteRef.current(route, options),
    [navigateRouteRef],
  );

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

  return { stableNavigateRoute, navigateAction, navigateGuidedTourAction };
}
