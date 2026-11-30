"use client";

import { useCallback, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import {
  CHAT_DOCK_DEFAULT_WIDTH,
  CHAT_DOCK_MAX_WIDTH,
  CHAT_DOCK_MIN_WIDTH,
  useChatDockWidth,
} from "../../settings/state/ThemeContext";

/** 드래그·키보드 조절 중 문서 루트에 붙는 표시다(조절 중 전환 연출을 끈다). */
function clearResizingMark() {
  delete document.documentElement.dataset.chatDockResizing;
}

/**
 * 고정 패널 왼쪽 가장자리의 너비 조절 손잡이다. 포인터로 끌거나, 좌우 화살표(Shift는 크게)·
 * Home·End로 조절하고, 두 번 누르면 기본 너비로 돌아간다. 손잡이 요소에 그대로 펼쳐 붙일
 * 속성(접근성 값 포함)을 돌려준다.
 */
export function useDockResize() {
  const { chatDockWidth, setChatDockWidth } = useChatDockWidth();

  /** 너비 조절을 시작한다. 마우스는 왼쪽 버튼만 받는다. */
  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    document.documentElement.dataset.chatDockResizing = "true";
  }, []);

  /** 드래그하는 동안 화면 오른쪽 끝과의 거리로 패널 너비를 정한다. */
  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    setChatDockWidth(window.innerWidth - event.clientX);
  }, [setChatDockWidth]);

  /** 너비 조절을 끝내고 포인터 캡처와 조절 중 표시를 거둔다. */
  const finish = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    clearResizingMark();
  }, []);

  /**
   * 키보드로 고정 패널 너비를 조절한다.
   * 좌우 화살표로 조금씩(Shift는 크게), Home·End로 최소·최대까지 간다.
   * 마우스를 쓰지 않는 사용자도 같은 조절을 할 수 있게 하는 장치다.
   */
  const onKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 40 : 12;
    let nextWidth: number | null = null;

    if (event.key === "ArrowLeft") nextWidth = chatDockWidth + step;
    if (event.key === "ArrowRight") nextWidth = chatDockWidth - step;
    if (event.key === "Home") nextWidth = CHAT_DOCK_MIN_WIDTH;
    if (event.key === "End") nextWidth = CHAT_DOCK_MAX_WIDTH;
    if (nextWidth === null) return;

    event.preventDefault();
    setChatDockWidth(nextWidth);
  }, [chatDockWidth, setChatDockWidth]);

  const onDoubleClick = useCallback(() => setChatDockWidth(CHAT_DOCK_DEFAULT_WIDTH), [setChatDockWidth]);

  return {
    role: "separator",
    "aria-label": "채팅 고정 패널 너비 조절",
    "aria-orientation": "vertical",
    "aria-valuemin": CHAT_DOCK_MIN_WIDTH,
    "aria-valuemax": CHAT_DOCK_MAX_WIDTH,
    "aria-valuenow": chatDockWidth,
    tabIndex: 0,
    title: "좌우로 드래그해 너비 조절 · 두 번 클릭해 기본값 복원",
    onPointerDown,
    onPointerMove,
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: clearResizingMark,
    onDoubleClick,
    onKeyDown,
  } as const;
}
