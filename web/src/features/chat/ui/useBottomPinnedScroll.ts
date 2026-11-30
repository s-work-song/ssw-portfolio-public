"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type TouchEvent,
  type WheelEvent,
} from "react";
import { shouldReduceMotion, type MotionSetting } from "../../settings/state/motionPreference";
import {
  BOTTOM_PIN_THRESHOLD_PX,
  followShrinkingPanel,
  releasePinForUpwardScroll as releaseListPinForUpwardScroll,
  touchDragsListUp,
  updateBottomPinForCommit,
  updatePinAfterListScroll,
  wheelScrollsListUp,
} from "./chatPanelDom";

/** 모바일 키보드가 뷰포트를 줄인 뒤 안정될 때까지 기다리는 시간이다. */
const KEYBOARD_SETTLE_DELAY_MS = 220;
/** 둘러보기 카드가 붙고 떨어질 때 패널 레이아웃이 바뀌는 시간이다. */
const TOUR_LAYOUT_TRANSITION_MS = 420;
/** 고정 패널과 플로팅을 오간 뒤 패널 크기 전환(420ms)과 줄바꿈이 자리 잡기를 기다리는 시간이다. */
const LAYOUT_SWITCH_SETTLE_MS = 520;

interface UseBottomPinnedScrollOptions {
  isOpen: boolean;
  isClosing: boolean;
  isMobile: boolean;
  isDocked: boolean;
  motion: MotionSetting;
  panelGeneration: number;
  guidedTourInternal: boolean;
  guidedTourExternal: boolean;
  isLoading: boolean;
  /** 방문자가 보낸 질문 수다. 늘면 위로 올려 둔 상태여도 다시 바닥에 붙인다. */
  userMessageCount: number;
  messageCount: number;
  lastMessageLength: number;
}

/**
 * 대화 목록을 바닥에 붙여 두는 스크롤 고정이다.
 *
 * 새 답변이 자라도 바닥을 놓치지 않게 여러 프레임에 걸쳐 맞추고, 사용자가 손가락·휠로 위로 올리면
 * 곧바로 고정을 푼다. 키보드 전환·고정 패널과 플로팅 전환·둘러보기 카드 배치처럼 우리가 일으킨
 * 스크롤 동안에는(보존 기간) 고정 판단을 미룬다. 목록 요소에 붙일 처리기와 입력창 포커스·블러
 * 처리기를 돌려준다.
 */
export function useBottomPinnedScroll({
  isOpen, isClosing, isMobile, isDocked, motion, panelGeneration, guidedTourInternal, guidedTourExternal,
  isLoading, userMessageCount, messageCount, lastMessageLength,
}: UseBottomPinnedScrollOptions) {
  const messageListRef = useRef<HTMLDivElement>(null);
  const wasDockedForScrollRef = useRef(isDocked);
  const wasOpenForScrollRef = useRef(false);
  const scrollPanelGenerationRef = useRef(panelGeneration);
  const isBottomPinnedRef = useRef(true);
  const preservePinUntilRef = useRef(0);
  const firstPinFrameRef = useRef(0);
  const secondPinFrameRef = useRef(0);
  const pinSettleTimerRef = useRef(0);
  const lastListScrollTopRef = useRef(0);
  const touchStartYRef = useRef(0);
  const userMessageCountRef = useRef(0);

  /** 예약된 바닥 고정 스크롤(프레임·타이머)을 모두 취소한다. */
  const cancelPinnedScroll = useCallback(() => {
    window.cancelAnimationFrame(firstPinFrameRef.current);
    window.cancelAnimationFrame(secondPinFrameRef.current);
    window.clearTimeout(pinSettleTimerRef.current);
    firstPinFrameRef.current = 0;
    secondPinFrameRef.current = 0;
    pinSettleTimerRef.current = 0;
  }, []);

  /**
   * 대화 목록이 바닥 근처인지 본다.
   * 목록이 아직 없으면 true로 본다. 첫 렌더에서 고정을 풀어 버리면 인사말부터
   * 스크롤이 어긋나기 때문이다.
   */
  const isMessageListNearBottom = useCallback(() => {
    const list = messageListRef.current;
    if (!list) return true;
    const distance = list.scrollHeight - list.scrollTop - list.clientHeight;
    return distance <= BOTTOM_PIN_THRESHOLD_PX;
  }, []);

  /**
   * 목록을 바닥에 붙인다. 한 번이 아니라 여러 프레임에 걸쳐 맞춘다.
   *
   * 답변이 자라고 마크다운이 그려지고 키보드가 접히는 일이 서로 다른 프레임에
   * 일어나서, 한 번만 맞추면 곧바로 어긋난다. 연속 두 프레임과 키보드 안정
   * 지연 뒤 한 번 더 맞춰 그 흔들림을 흡수한다.
   * 사용자가 위로 올려 둔 상태(고정 해제)면 아무 일도 하지 않는다.
   */
  const schedulePinnedScroll = useCallback(() => {
    cancelPinnedScroll();
    if (!isOpen || isClosing || !isBottomPinnedRef.current) return;

    const align = () => {
      const list = messageListRef.current;
      if (!list || !isBottomPinnedRef.current) return;
      list.scrollTop = list.scrollHeight;
    };
    const alignAcrossFrames = () => {
      align();
      firstPinFrameRef.current = window.requestAnimationFrame(() => {
        align();
        secondPinFrameRef.current = window.requestAnimationFrame(align);
      });
    };

    alignAcrossFrames();
    pinSettleTimerRef.current = window.setTimeout(
      alignAcrossFrames,
      KEYBOARD_SETTLE_DELAY_MS,
    );
  }, [cancelPinnedScroll, isClosing, isOpen]);

  /**
   * 목록 스크롤을 보고 바닥 고정 여부를 갱신한다.
   * 키보드 전환처럼 우리가 일으킨 스크롤 동안에는(보존 기간) 판단을 미룬다.
   * 그 사이의 좌표로 판단하면 사용자가 올린 것으로 잘못 읽는다.
   *
   * 바닥 근처인지만 보면 문턱(64px) 안쪽으로 조금 올린 것은 고정으로 남아, 답변이
   * 자랄 때마다 다시 끌려 내려간다. 그래서 위로 움직였으면 문턱 안쪽이어도 푼다.
   * 답변이 짧아져 브라우저가 scrollTop을 깎은 경우는 여전히 바닥이라 풀지 않는다.
   */
  const handleMessageScroll = useCallback(() => updatePinAfterListScroll({
    messageListRef, lastListScrollTopRef, isBottomPinnedRef, preservePinUntilRef,
    now: Date.now(), cancelPinnedScroll,
  }), [cancelPinnedScroll]);

  /** 입력창에 포커스가 들어올 때, 키보드가 올라오기 전의 위치를 보존한다. */
  const handleInputFocus = useCallback(() => {
    // 키보드가 viewport를 줄이기 전에 사용자가 하단을 보고 있었는지 먼저 보존한다.
    isBottomPinnedRef.current = isMessageListNearBottom();
    if (isBottomPinnedRef.current) {
      preservePinUntilRef.current = Date.now() + 500;
      schedulePinnedScroll();
    }
  }, [isMessageListNearBottom, schedulePinnedScroll]);

  /**
   * 손가락·휠로 사용자가 직접 스크롤하면 고정 보존을 즉시 해제한다.
   * 사용자가 위를 읽고 있는데 자동 스크롤이 끌어내리는 일을 막는다.
   */
  const handleUserScrollIntent = useCallback(() => {
    preservePinUntilRef.current = 0;
    cancelPinnedScroll();
  }, [cancelPinnedScroll]);

  /**
   * 사용자가 위로 올리기 시작하면 scroll 이벤트를 기다리지 않고 바닥 고정을 푼다.
   * 답변이 자라는 동안에는 delta마다 바닥 맞춤이 다시 예약되어, 올리기 시작한 첫
   * 몇 프레임 사이에 목록이 바닥으로 되돌아가고 브라우저의 부드러운 스크롤도 끊긴다.
   * 이미 맨 위면 풀지 않는다. 짧은 대화에서 휠만 굴렸는데 고정이 풀리면 뒤이은
   * 답변이 길어져도 따라 내려가지 않는다.
   */
  const releasePinForUpwardScroll = useCallback(() => releaseListPinForUpwardScroll({
    messageListRef, isBottomPinnedRef, handleUserScrollIntent,
  }), [handleUserScrollIntent]);

  /** 휠을 위로 굴리면 고정을 푼다. Ctrl+휠은 화면 확대라 목록 스크롤이 아니다. */
  const handleMessageWheel = useCallback(
    (event: WheelEvent<HTMLDivElement>) => {
      if (wheelScrollsListUp(event)) releasePinForUpwardScroll();
      else handleUserScrollIntent();
    },
    [handleUserScrollIntent, releasePinForUpwardScroll],
  );

  const handleMessageTouchStart = useCallback(
    (event: TouchEvent<HTMLDivElement>) => {
      touchStartYRef.current = event.touches[0]?.clientY ?? 0;
      handleUserScrollIntent();
    },
    [handleUserScrollIntent],
  );

  /** 손가락을 아래로 끌면 목록은 위로 올라가므로 고정을 푼다. */
  const handleMessageTouchMove = useCallback(
    (event: TouchEvent<HTMLDivElement>) => {
      if (touchDragsListUp(touchStartYRef.current, event)) releasePinForUpwardScroll();
    },
    [releasePinForUpwardScroll],
  );

  /** 키보드가 접히며 늘어난 영역만큼 다시 바닥으로 맞춘다. */
  const handleInputBlur = useCallback(() => {
    if (!isBottomPinnedRef.current) return;
    preservePinUntilRef.current = Date.now() + 500;
    schedulePinnedScroll();
  }, [schedulePinnedScroll]);

  // 새 답변·오류가 생기거나 패널이 열릴 때 목록을 바닥에 붙인다.
  // 방문자가 새 질문을 보냈으면 위로 올려 둔 상태여도 다시 붙인다. 보낸 질문과
  // 답변이 시작되는 자리를 보여 줘야 한다.
  useLayoutEffect(() => {
    updateBottomPinForCommit({
      isOpen, panelGeneration, userMessageCount, messageListRef, wasOpenForScrollRef,
      scrollPanelGenerationRef, userMessageCountRef, lastListScrollTopRef, isBottomPinnedRef, schedulePinnedScroll,
    });
    // 배열 자체가 아니라 길이와 마지막 말풍선의 길이만 본다. delta마다 새
    // 배열이 오지만 스크롤이 필요한 변화는 이 둘로 충분히 잡힌다.
  }, [
    isLoading,
    isOpen,
    messageCount,
    lastMessageLength,
    panelGeneration,
    schedulePinnedScroll,
    userMessageCount,
  ]);

  // 고정 패널과 플로팅을 오가면 목록 폭이 바뀌어 줄바꿈과 전체 높이가 달라진다. 이때
  // 브라우저가 스크롤을 보정하며 내는 scroll 이벤트를 사용자가 올린 것으로 읽으면 바닥
  // 고정이 풀려 이후 답변도 따라 내려가지 않는다. 바닥을 보고 있었다면 새 배치가 자리
  // 잡을 때까지 고정을 지키고, 자리 잡은 뒤 한 번 더 맞춘다.
  useLayoutEffect(() => {
    if (wasDockedForScrollRef.current === isDocked) return;
    wasDockedForScrollRef.current = isDocked;
    if (!isOpen || isClosing || !isBottomPinnedRef.current) return;
    preservePinUntilRef.current = Date.now() + LAYOUT_SWITCH_SETTLE_MS;
    schedulePinnedScroll();
    const settleTimer = window.setTimeout(schedulePinnedScroll, LAYOUT_SWITCH_SETTLE_MS);
    return () => window.clearTimeout(settleTimer);
  }, [isClosing, isDocked, isOpen, schedulePinnedScroll]);

  // 패널 안에 둘러보기 카드가 붙으면 그 카드가 보이도록 목록을 내린다.
  useEffect(() => {
    if (!guidedTourInternal || !isOpen || isClosing) return;

    const reduceMotion = shouldReduceMotion(motion);
    isBottomPinnedRef.current = true;
    preservePinUntilRef.current = Date.now() + 700;
    const frame = window.requestAnimationFrame(() => {
      const list = messageListRef.current;
      list?.scrollTo({
        top: list.scrollHeight,
        behavior: reduceMotion ? "auto" : "smooth",
      });
    });
    const settleTimer = window.setTimeout(() => {
      const list = messageListRef.current;
      if (list) list.scrollTop = list.scrollHeight;
    }, 480);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settleTimer);
    };
  }, [guidedTourInternal, isClosing, isOpen, motion, panelGeneration]);

  // 패널 밖 카드가 붙어 패널이 줄어드는 동안, 줄어드는 속도에 맞춰 목록을
  // 따라 내린다. 한 번에 내리면 레이아웃이 바뀌는 도중이라 어긋난다.
  useEffect(() => {
    if (!guidedTourExternal || !isOpen || isClosing) return;

    const list = messageListRef.current;
    if (!list) return;
    const reduceMotion = shouldReduceMotion(motion);
    isBottomPinnedRef.current = true;
    preservePinUntilRef.current =
      Date.now() + TOUR_LAYOUT_TRANSITION_MS + 200;

    if (reduceMotion) {
      list.scrollTop = list.scrollHeight;
      return;
    }

    return followShrinkingPanel({ window, list, durationMs: TOUR_LAYOUT_TRANSITION_MS });
  }, [guidedTourExternal, isClosing, isOpen, motion, panelGeneration]);

  // 모바일에서 키보드가 오르내려 뷰포트가 바뀌어도 바닥 고정을 유지한다.
  useEffect(() => {
    if (!isMobile || !isOpen || isClosing) return;

    const keepPinnedDuringViewportChange = () => {
      if (!isBottomPinnedRef.current) return;
      preservePinUntilRef.current = Date.now() + 320;
      schedulePinnedScroll();
    };
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", keepPinnedDuringViewportChange);
    viewport?.addEventListener("scroll", keepPinnedDuringViewportChange);
    window.addEventListener("resize", keepPinnedDuringViewportChange);
    window.addEventListener(
      "orientationchange",
      keepPinnedDuringViewportChange,
    );

    return () => {
      viewport?.removeEventListener("resize", keepPinnedDuringViewportChange);
      viewport?.removeEventListener("scroll", keepPinnedDuringViewportChange);
      window.removeEventListener("resize", keepPinnedDuringViewportChange);
      window.removeEventListener(
        "orientationchange",
        keepPinnedDuringViewportChange,
      );
      cancelPinnedScroll();
    };
  }, [cancelPinnedScroll, isClosing, isMobile, isOpen, schedulePinnedScroll]);

  return {
    messageListRef,
    listHandlers: {
      onScroll: handleMessageScroll,
      onTouchStart: handleMessageTouchStart,
      onTouchMove: handleMessageTouchMove,
      onWheel: handleMessageWheel,
    },
    handleInputFocus,
    handleInputBlur,
  };
}
