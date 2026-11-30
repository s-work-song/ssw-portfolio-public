"use client";

import Link from "next/link";
import type { Mode as ThemeMode } from "../../settings/state/ThemeContext";
import styles from "./ChatWidget.module.css";

const MODE_LABELS: Readonly<Record<ThemeMode, string>> = {
  system: "시스템",
  light: "라이트",
  dark: "다크",
};

interface QuickMenuProps {
  /** 접히는 연출 중인지다. */
  closing: boolean;
  fabAnim: string;
  mode: ThemeMode;
  /** 다른 화면으로 넘어가는 항목(설정·메일)을 누르면 메뉴를 연출 없이 닫는다. */
  onDismiss: () => void;
  /** 라이트·다크를 바꾼다. 인자는 바꿀 다음 모드다. */
  onCycleTheme: (nextMode: ThemeMode) => void;
  onOpenChat: () => void;
}

/** 플로팅 버튼 위로 펼쳐지는 빠른 실행 메뉴(설정·메일·테마·챗봇)다. */
export function QuickMenu({ closing, fabAnim, mode, onDismiss, onCycleTheme, onOpenChat }: Readonly<QuickMenuProps>) {
  const nextThemeMode: ThemeMode = mode === "light" ? "dark" : "light";
  const modeLabel = MODE_LABELS[mode];
  const nextModeLabel = MODE_LABELS[nextThemeMode];

  return (
    <nav
      id="portfolio-quick-menu"
      className={styles.quickMenu}
      aria-label="빠른 실행"
      data-fab={closing ? "closing" : "open"}
      data-anim={fabAnim}
    >
      <Link
        href="/settings"
        className={styles.quickMenuAction}
        data-fab-item
        onClick={onDismiss}
      >
        <span className={styles.quickMenuIcon} aria-hidden="true">
          ⚙
        </span>
        <span className={styles.quickMenuCopy}>
          <strong>설정</strong>
          <small>사이트 옵션 열기</small>
        </span>
      </Link>
      <a
        href="mailto:sworksong@gmail.com"
        className={styles.quickMenuAction}
        data-fab-item
        onClick={onDismiss}
      >
        <span className={styles.quickMenuIcon} aria-hidden="true">
          @
        </span>
        <span className={styles.quickMenuCopy}>
          <strong>메일 보내기</strong>
          <small>sworksong@gmail.com</small>
        </span>
      </a>
      <button
        type="button"
        className={styles.quickMenuAction}
        data-fab-item
        onClick={() => onCycleTheme(nextThemeMode)}
        aria-label={`테마 변경: ${modeLabel}에서 ${nextModeLabel} 모드로`}
      >
        <span className={styles.quickMenuIcon} aria-hidden="true">
          ◐
        </span>
        <span className={styles.quickMenuCopy}>
          <strong>테마 변경</strong>
          <small>
            {modeLabel} → {nextModeLabel}
          </small>
        </span>
      </button>
      <button
        type="button"
        className={styles.quickMenuAction}
        data-fab-item
        onClick={onOpenChat}
        aria-label="챗봇 열기"
      >
        <span className={styles.quickMenuIcon} aria-hidden="true">
          챗봇
        </span>
        <span className={styles.quickMenuCopy}>
          <strong>챗봇</strong>
          <small>포트폴리오에 질문하기</small>
        </span>
      </button>
    </nav>
  );
}
