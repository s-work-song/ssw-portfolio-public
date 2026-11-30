"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { shouldReduceMotion, type MotionSetting } from "../../settings/state/motionPreference";

/** 빠른 메뉴가 접히는 연출 길이다. 이후 DOM에서 제거한다. */
const QUICK_MENU_EXIT_DURATION_MS = 520;

interface UseQuickMenuOptions {
  /** 플로팅 버튼이 빠른 메뉴 모드인지다. */
  enabled: boolean;
  /** 채팅 패널과 함께 보일 수 있는지다(패널이 닫혔거나 고정 패널일 때). */
  canCoexistWithChat: boolean;
  fabAnim: string;
  motion: MotionSetting;
  /** 바깥 클릭 판정에 쓰는 위젯 뿌리다. */
  rootRef: RefObject<HTMLElement | null>;
  /** Escape로 닫으면 포커스를 돌려줄 플로팅 버튼이다. */
  triggerRef: RefObject<HTMLElement | null>;
}

/**
 * 플로팅 버튼의 빠른 메뉴 상태다. 열림·접히는 중·퇴장 타이머와, 열려 있는 동안의 바깥 클릭·
 * Escape 닫기를 맡는다. 접히는 연출 동안 DOM을 남겨 두고(rendered), 모션을 줄이면 즉시 지운다.
 */
export function useQuickMenu({
  enabled, canCoexistWithChat, fabAnim, motion, rootRef, triggerRef,
}: UseQuickMenuOptions) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef(0);
  const expanded = enabled && open && canCoexistWithChat;
  const rendered = enabled && (open || closing) && canCoexistWithChat;
  /** 플로팅 버튼이 채팅 대신 빠른 메뉴를 여닫는지다. */
  const controlsTrigger = enabled && canCoexistWithChat;

  /** 빠른 메뉴 퇴장 타이머를 정리한다. */
  const clearCloseTimer = useCallback(() => {
    window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = 0;
  }, []);

  /** 빠른 메뉴를 연출 없이 즉시 닫는다(다른 화면으로 넘어갈 때 쓴다). */
  const dismissImmediately = useCallback(() => {
    clearCloseTimer();
    setOpen(false);
    setClosing(false);
  }, [clearCloseTimer]);

  /** 빠른 메뉴를 연다. 닫히는 중이었다면 그 연출을 취소한다. */
  const openMenu = useCallback(() => {
    clearCloseTimer();
    setClosing(false);
    setOpen(true);
  }, [clearCloseTimer]);

  /**
   * 빠른 메뉴를 닫는다.
   * 모션이 억제된 환경에서는 즉시 지우고, 그렇지 않으면 퇴장 연출이 끝날
   * 때까지 DOM을 남겼다가 타이머로 정리한다.
   */
  const closeMenu = useCallback(() => {
    if (!open) return;

    setOpen(false);
    clearCloseTimer();
    if (fabAnim === "none" || shouldReduceMotion(motion)) {
      setClosing(false);
      return;
    }

    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setClosing(false);
      closeTimerRef.current = 0;
    }, QUICK_MENU_EXIT_DURATION_MS);
  }, [clearCloseTimer, fabAnim, motion, open]);

  // 언마운트 시 빠른 메뉴 퇴장 타이머를 정리한다.
  useEffect(
    () => () => {
      clearCloseTimer();
    },
    [clearCloseTimer],
  );

  // 빠른 메뉴가 열려 있는 동안 바깥 클릭과 Escape로 닫는다. Escape로 닫으면
  // 포커스를 버튼으로 돌려 키보드 흐름이 끊기지 않게 한다.
  useEffect(() => {
    if (!expanded) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        closeMenu();
      }
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeMenu();
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [closeMenu, expanded, rootRef, triggerRef]);

  return {
    enabled,
    expanded,
    rendered,
    closing,
    controlsTrigger,
    open: openMenu,
    close: closeMenu,
    dismissImmediately,
  };
}

export type QuickMenuState = ReturnType<typeof useQuickMenu>;
