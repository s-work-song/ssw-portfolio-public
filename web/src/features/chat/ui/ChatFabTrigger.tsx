"use client";

import type { RefObject } from "react";
import styles from "./ChatWidget.module.css";

interface ChatFabTriggerProps {
  triggerRef: RefObject<HTMLButtonElement | null>;
  isOpen: boolean;
  /** 플로팅 버튼이 빠른 메뉴 모드인지다(표시 글자). */
  quickMenuEnabled: boolean;
  quickMenuExpanded: boolean;
  /** 지금 누르면 채팅 대신 빠른 메뉴를 여닫는지다(접근성 이름과 aria-controls). */
  controlsQuickMenu: boolean;
  onClick: () => void;
  /** 누르기 직전의 신호(가리키기·포커스·터치 시작)다. 대화창 코드를 미리 받는 데 쓴다. */
  onIntent?: () => void;
}

/** 화면 구석의 플로팅 버튼이다. 채팅 모드면 패널을, 빠른 메뉴 모드면 메뉴를 여닫는다. */
export function ChatFabTrigger({
  triggerRef, isOpen, quickMenuEnabled, quickMenuExpanded, controlsQuickMenu, onClick, onIntent,
}: Readonly<ChatFabTriggerProps>) {
  return (
    <button
      ref={triggerRef}
      className={`${styles.trigger} ${isOpen ? styles.triggerOpen : ""} ${
        quickMenuExpanded ? styles.triggerMenuOpen : ""
      }`}
      type="button"
      onClick={onClick}
      onPointerEnter={onIntent}
      onFocus={onIntent}
      onTouchStart={onIntent}
      aria-expanded={
        controlsQuickMenu ? quickMenuExpanded : isOpen
      }
      aria-controls={
        controlsQuickMenu
          ? "portfolio-quick-menu"
          : "portfolio-chat-dialog"
      }
      aria-label={
        controlsQuickMenu
          ? quickMenuExpanded
            ? "빠른 메뉴 닫기"
            : "빠른 메뉴 열기"
          : isOpen
            ? "질문하기, 챗봇 닫기"
            : "질문하기, 챗봇 열기"
      }
    >
      <span aria-hidden="true">
        {quickMenuEnabled ? (quickMenuExpanded ? "×" : "•••") : "챗봇"}
      </span>
      <span>
        {quickMenuEnabled
          ? quickMenuExpanded
            ? "메뉴 닫기"
            : "빠른 메뉴"
          : "질문하기"}
      </span>
    </button>
  );
}
