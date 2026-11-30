"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MotionSetting } from "../../settings/state/motionPreference";
import { shouldReduceMotion } from "../../settings/state/motionPreference";
import type { ChatActionNavigationOptions } from "../navigation";
import type { ChatAnimation, ChatAvailability } from "../types";
import { preloadChatPanelAndMarkdown } from "../ui/chatPanelLoader";
import {
  createChatPanelLifecycle,
  type ChatPanelOpenOptions,
} from "./chatPanelLifecycle";
import type { ChatSharedRefs } from "./useChatSharedRefs";

interface UseChatPanelLifecycleOptions {
  shared: ChatSharedRefs;
  availability: ChatAvailability;
  refreshAvailability: () => Promise<unknown>;
  motion: MotionSetting;
  effectiveChatAnimation: ChatAnimation;
  navigateToActionTarget: (route: string, options?: ChatActionNavigationOptions) => void;
}

/**
 * 패널 열기·닫기 수명(chatPanelLifecycle)을 Provider의 상태·브라우저에 묶는다.
 *
 * 수명 상태는 모두 ref에 있어 부를 때마다 묶어도 같은 일을 하고, 렌더 중에는 만들지 않는다.
 * 각 콜백은 원래 의존하던 렌더 값만 넘겨, 아이덴티티가 바뀌는 시점도 그대로다.
 * 닫힘 연출의 끝(타이머·animationend)은 closeAnimationEpochRef로 걸러, 이전 닫기의 늦은
 * 콜백이 새로 연 패널을 닫거나 다음 닫기를 앞당기지 못한다. 모바일 뒤로가기(popstate)는
 * 패널 닫기로 해석한다.
 */
export function useChatPanelLifecycle({
  shared, availability, refreshAvailability, motion, effectiveChatAnimation, navigateToActionTarget,
}: UseChatPanelLifecycleOptions) {
  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [closeAnimationEpoch, setCloseAnimationEpoch] = useState(0);
  const [panelGeneration, setPanelGeneration] = useState(0);
  const [focusInputOnOpen, setFocusInputOnOpen] = useState(true);
  const isClosingRef = useRef(false);
  const cleanupHistoryPopRef = useRef(false);
  const consumeHistoryOnCloseRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const closeAnimationEpochRef = useRef(0);

  const chatPanel = useCallback(() => createChatPanelLifecycle({
    refs: {
      mountedRef: shared.mountedRef,
      isOpenRef: shared.isOpenRef,
      isClosingRef,
      mobileHistoryEntryRef: shared.mobileHistoryEntryRef,
      cleanupHistoryPopRef,
      consumeHistoryOnCloseRef,
      closeTimerRef,
      closeAnimationEpochRef,
      pendingOpenAfterCloseRef: shared.pendingOpenAfterCloseRef,
      pendingActionRouteRef: shared.pendingActionRouteRef,
    },
    state: { setIsOpen, setIsClosing, setCloseAnimationEpoch, setPanelGeneration, setFocusInputOnOpen },
    // 여는 순간 대화창 코드와 마크다운 렌더러를 함께 받는다. 첫 답변이 완성될 때 서식이 바로 붙는다.
    env: { window, loadMarkdownRenderer: preloadChatPanelAndMarkdown, shouldReduceMotion },
  }), [shared]);

  // 언마운트 때 예약된 다시 열기와 닫힘 타이머를 걷고 닫힘 세대를 올려, 남은 콜백이 아무 일도
  // 하지 않게 한다.
  useEffect(() => () => {
    shared.pendingOpenAfterCloseRef.current = null;
    closeAnimationEpochRef.current += 1;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
  }, [shared]);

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

  return {
    isOpen,
    isClosing,
    closeAnimationEpoch,
    panelGeneration,
    focusInputOnOpen,
    open,
    close,
    toggle,
    completeCloseAnimation,
    beginMobileClose,
  };
}
