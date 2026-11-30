"use client";

/**
 * 테마·포인트 컬러·플로팅 버튼 모드·배경 효과·챗봇 표시 방식을 편집하는 설정 화면이다.
 * 영속화와 DOM 반영은 ThemeContext·채팅 설정에 위임하고, 화면은 기능별 섹션(./sections)으로 나눈다.
 * 미리보기 재생 상태는 해당 섹션 안에만 둔다.
 * 라디오 그룹의 포커스 이동은 Radix가 맡는다. 선택 변경은 각 항목의 onClick에서
 * 한 번만 처리하므로 Root는 외부 value만 받고 onValueChange를 중복 연결하지 않는다.
 */
import Link from "next/link";
import { useChatActions } from "../../features/chat";
import { AccentSection, GlowSection, MotionSection, PageTransitionSection, StyleGuideSection, ThemeModeSection } from "./sections/DisplaySettings";
import { FabSection } from "./sections/FabSettings";
import { SeasonThemeSection } from "./sections/SeasonSettings";
import { ChatLayoutSection, ChatTypographySection } from "./sections/ChatLayoutSettings";
import { ChatAnimationSection, ChatStreamingSection, StreamAnimationSection } from "./sections/ChatResponseSettings";
import styles from "./sections/sections.module.css";

export default function SettingsPage() {
  const { resetAllSettings } = useChatActions();

  return (
    // 바탕색은 body가 그린다. 여기서 다시 칠하면 카드 뒤의 눈까지 가려진다.
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/about-me" className={`hover-footer-link ${styles.homeLink}`}>
            <span className={styles.homeLinkIcon}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="19" y1="12" x2="5" y2="12" />
                <polyline points="12 19 5 12 12 5" />
              </svg>
            </span>
            소개 페이지
          </Link>
          <span className={styles.headerLabel}>
            SETTINGS
          </span>
        </div>
      </header>

      <main className={styles.main}>
        {/* 둘러보기·채팅 이동이 도착할 수 있도록 페이지 머리에 앵커를 둔다. */}
        <div id="settings-overview" tabIndex={-1} className={styles.intro}>
          <div className={styles.introEyebrow}>
            SITE SETTINGS
          </div>
          <h1 className={styles.introTitle}>사이트 설정</h1>
          <p className={styles.introLead}>
            테마, 플로팅 버튼과 챗봇 응답 방식을 맞춰보세요. 변경 사항은 즉시 저장되어 사이트 전체에 적용됩니다.
          </p>
        </div>

        <div className={styles.sections}>
          <ThemeModeSection />
          <MotionSection />
          <PageTransitionSection />
          <AccentSection />
          <FabSection />
          <GlowSection />
          <SeasonThemeSection />
          <StyleGuideSection />
          <ChatLayoutSection />
          <ChatTypographySection />
          <ChatStreamingSection />
          <StreamAnimationSection />
          <ChatAnimationSection />

          {/* Reset Notice */}
          <div className={styles.resetRow}>
            <span className={styles.resetNote}>
              설정은 이 브라우저에 저장되어
              <br />
              다음 방문에도 유지됩니다.
            </span>
            <button
              onClick={resetAllSettings}
              className={`hover-reset-btn ${styles.resetButton}`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 4v4h4" />
              </svg>
              모든 설정 초기화
            </button>
          </div>
        </div>

        {/* Back link */}
        <Link href="/" className={`hover-btn-primary ${styles.backHome}`}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          홈으로 돌아가기
        </Link>
      </main>
    </div>
  );
}
