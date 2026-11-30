"use client";

import { TONE_OPTIONS } from "../constants";
import type { ChatAvailability } from "../types";
import styles from "./ChatWidget.module.css";

interface ChatPanelHeaderProps {
  availability: ChatAvailability;
  /** 첫 인사말 상태라 새로 시작할 대화가 없는지다. */
  resetDisabled: boolean;
  onResetConversation: () => void;
  onClose: () => void;
}

/** 패널 머리다. 제목, (온라인일 때) 말투 표시, 새 대화·닫기 버튼을 둔다. */
export function ChatPanelHeader({
  availability, resetDisabled, onResetConversation, onClose,
}: Readonly<ChatPanelHeaderProps>) {
  return (
    <header className={styles.header}>
      <div>
        <span className={styles.eyebrow}>PORTFOLIO LLM</span>
        <h2 id="portfolio-chat-title">포트폴리오 챗봇</h2>
      </div>
      <div className={styles.headerControls}>
        {availability === "online" && (
          <label>
            <span className={styles.visuallyHidden}>말투 선택</span>
            <select
              value="official"
              disabled
              title="현재 공식 안내자로 고정되어 있습니다."
              aria-label="챗봇 말투"
            >
              {TONE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          className={styles.resetConversation}
          type="button"
          disabled={resetDisabled}
          onClick={onResetConversation}
          aria-label="새 대화 시작"
          title="새 대화 시작"
        >
          ↻
        </button>
        <button
          className={styles.close}
          type="button"
          onClick={onClose}
          aria-label="채팅 닫기"
        >
          ×
        </button>
      </div>
    </header>
  );
}
