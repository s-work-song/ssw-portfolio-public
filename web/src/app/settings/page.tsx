"use client";

/**
 * 테마·포인트 컬러·플로팅 버튼 모드·배경 효과를 편집하는 설정 화면이다.
 * 영속화와 DOM 반영은 ThemeContext에 위임하고, 이 컴포넌트는 폼 표현과
 * 미리보기 재생 상태만 관리하는 Provider 소비자 역할을 맡는다.
 * 라디오 그룹의 포커스 이동은 Radix가 맡는다. 선택 변경은 기존 onClick에서
 * 한 번만 처리하므로 Root는 외부 value만 받고 onValueChange를 중복 연결하지 않는다.
 */
import React, { useState, useEffect } from "react";
import { SettingsRadioGroup, SettingsRadioItem } from "../../features/settings/ui/SettingsRadioGroup";
import Link from "next/link";
import {
  useTheme,
  ACCENTS,
  Accent,
  CHAT_DOCK_DEFAULT_WIDTH,
  CHAT_DOCK_MAX_WIDTH,
  CHAT_DOCK_MIN_WIDTH,
  ChatFont,
  ChatFontSize,
  ChatLayout,
  FabAnim,
  FabMode,
  PageTransition,
} from "../../features/settings/state/ThemeContext";
import {
  CHAT_ANIMATION_OPTIONS,
  CHAT_STREAM_ANIMATION_OPTIONS,
  StreamingText,
  useChat,
} from "../../features/chat";
import { ACCENTS as ACCENT_KEYS, CHAT_DOCK_MIN_VIEWPORT_WIDTH } from "../../features/portfolio-tools/schema";
import styles from "./page.module.css";
import {
  setSeasonSnow,
  setSeasonSnowAmount,
  setSeasonSnowBehindCards,
  setSeasonThemePreference,
  setSeasonWeather,
} from "../../features/seasonal/SeasonController";
import {
  SEASON_SNOW_AMOUNTS,
  SEASON_THEMES,
  type SeasonThemePreference,
} from "../../features/seasonal/seasonPolicy";
import { useSeasonSnow, useSeasonSnowAmount, useSeasonSnowBehindCards, useSeasonThemePreference, useSeasonWeather } from "../../features/seasonal/useSeasonSettings";
import { SEASON_WEATHER_EFFECTS, SEASON_WEATHER_IDS, type SeasonWeatherId } from "../../features/seasonal/seasonWeatherPolicy";

/**
 * 옵션 요소에 붙이는 클래스다.
 *
 * 선택 여부(--on)를 켜는 .optOn과 모양 규칙을 함께 건다. 선택 표시를 React
 * 상태가 아니라 <html>의 설정 data 속성으로 그리므로, 정적 HTML의 첫 페인트부터
 * 저장값이 반영된다. 자세한 계약은 features/settings/state/settingsDataset과 page.module.css에 있다.
 */
function optionClass(...shapes: string[]): string {
  return [styles.optOn, ...shapes].join(" ");
}

/** 세그먼트 버튼의 모양이다. 선택 여부에 따른 색은 CSS가 맡는다. */
const SEGMENT_BUTTON_STYLE: React.CSSProperties = {
  flex: 1,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "7px",
  padding: "11px",
  borderRadius: "9px",
  fontSize: "14px",
  fontWeight: 700,
  cursor: "pointer",
  border: "none",
  transition: "background .2s, color .2s",
};

/**
 * 섹션 머리말에 현재 값을 적는 캡션이다.
 *
 * 값마다 span을 모두 그려 두고 CSS가 현재 값 하나만 펼친다. React 상태로 하나만
 * 그리면 하이드레이션이 끝날 때까지 기본값이 보인다.
 */
function ValueCaption({
  option,
  options,
}: {
  option: string;
  options: ReadonlyArray<{ value: string; label: string }>;
}) {
  return (
    <>
      {options.map((entry) => (
        <span
          key={entry.value}
          className={optionClass(styles.optText)}
          data-option={option}
          data-value={entry.value}
        >
          {entry.label}
        </span>
      ))}
    </>
  );
}

const STREAM_PREVIEW_TEXT =
  "선택한 효과로 포트폴리오 챗봇의 답변이 실시간으로 표시됩니다.";

const STREAM_PREVIEW_SPEED_OPTIONS = [
  { value: 0.5, label: "0.5×", description: "느리게" },
  { value: 1, label: "1×", description: "기본" },
  { value: 1.5, label: "1.5×", description: "빠르게" },
  { value: 2, label: "2×", description: "매우 빠르게" },
] as const;

const CHAT_FONT_OPTIONS: ReadonlyArray<{
  value: ChatFont;
  label: string;
  description: string;
  previewFamily: string;
}> = [
  {
    value: "pretendard",
    label: "Pretendard",
    description: "현재 사이트와 같은 기본 글꼴",
    previewFamily: "var(--font-sans)",
  },
  {
    value: "noto-sans-kr",
    label: "Noto Sans KR",
    description: "Google 글꼴을 빌드에 포함해 사용",
    previewFamily:
      "var(--font-noto-sans-kr), 'Noto Sans KR', system-ui, sans-serif",
  },
  {
    value: "system",
    label: "시스템 글꼴",
    description: "운영체제 기본 UI 글꼴 사용",
    previewFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  },
];

const CHAT_FONT_SIZE_OPTIONS: ReadonlyArray<{
  value: ChatFontSize;
  label: string;
  pixels: number;
}> = [
  { value: "small", label: "작게", pixels: 13 },
  { value: "medium", label: "기본", pixels: 14 },
  { value: "large", label: "크게", pixels: 16 },
  { value: "xlarge", label: "매우 크게", pixels: 18 },
];

const FAB_ANIMATION_OPTIONS: ReadonlyArray<{
  value: FabAnim;
  label: string;
  description: string;
}> = [
  {
    value: "none",
    label: "없음",
    description: "효과 없이 즉시 열고 닫기",
  },
  {
    value: "rise",
    label: "솟아오르기",
    description: "아래에서 위로 차례대로 등장",
  },
  {
    value: "slide",
    label: "슬라이드",
    description: "오른쪽에서 미끄러져 등장",
  },
  {
    value: "pop",
    label: "팝",
    description: "작게 톡 튀어나오며 등장",
  },
  {
    value: "blur",
    label: "블러 포커스",
    description: "흐릿한 상태에서 또렷하게 등장",
  },
];

const CHAT_LAYOUT_OPTIONS: ReadonlyArray<{
  value: ChatLayout;
  label: string;
  description: string;
}> = [
  {
    value: "floating",
    label: "플로팅 창",
    description: "현재처럼 콘텐츠 위에 작은 채팅창을 띄웁니다. (기본)",
  },
  {
    value: "dock",
    label: "오른쪽 고정 패널",
    description: "채팅이 열리면 오른쪽 전체 높이를 배정하고 본문을 밀어냅니다.",
  },
];

const PAGE_TRANSITION_OPTIONS: ReadonlyArray<{
  value: PageTransition;
  label: string;
  description: string;
}> = [
  {
    value: "none",
    label: "없음",
    description: "페이지를 즉시 전환",
  },
  {
    value: "slide",
    label: "슬라이드",
    description: "탭 순서에 따라 좌우로 이동",
  },
  {
    value: "fade",
    label: "페이드",
    description: "부드럽게 나타나며 전환",
  },
  {
    value: "lift",
    label: "위로 전환",
    description: "아래에서 가볍게 올라오며 전환",
  },
];

type StreamPreviewSpeed =
  (typeof STREAM_PREVIEW_SPEED_OPTIONS)[number]["value"];

export default function SettingsPage() {
  const {
    mode,
    accent,
    motion,
    pageTransition,
    fabMode,
    fabAnim,
    chatLayout,
    chatFont,
    chatFontSize,
    chatDockWidth,
    glow,
    setMode,
    setAccent,
    setMotion,
    setPageTransition,
    setFabMode,
    setFabAnim,
    setChatLayout,
    setChatFont,
    setChatFontSize,
    setChatDockWidth,
    setGlow,
  } = useTheme();
  const {
    streamingEnabled,
    setStreamingEnabled,
    chatAnimation,
    setChatAnimation,
    streamAnimation,
    effectiveStreamAnimation,
    setStreamAnimation,
    resetAllSettings,
  } = useChat();

  const [streamPreviewText, setStreamPreviewText] = useState("");
  const [streamPreviewRunning, setStreamPreviewRunning] = useState(false);
  const [streamPreviewCycle, setStreamPreviewCycle] = useState(0);
  const [streamPreviewSpeed, setStreamPreviewSpeed] =
    useState<StreamPreviewSpeed>(1);
  const [fabPreviewCycle, setFabPreviewCycle] = useState(0);

  useEffect(() => {
    let timer = 0;
    const characters = Array.from(STREAM_PREVIEW_TEXT);
    const frame = window.requestAnimationFrame(() => {
      if (!streamingEnabled) {
        setStreamPreviewText(STREAM_PREVIEW_TEXT);
        setStreamPreviewRunning(false);
        return;
      }

      let cursor = 0;
      setStreamPreviewText("");
      setStreamPreviewRunning(true);
      timer = window.setInterval(() => {
        cursor = Math.min(cursor + 2, characters.length);
        setStreamPreviewText(characters.slice(0, cursor).join(""));
        if (cursor === characters.length) {
          window.clearInterval(timer);
          setStreamPreviewRunning(false);
        }
      }, Math.round(75 / streamPreviewSpeed));
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, [
    effectiveStreamAnimation,
    streamAnimation,
    streamingEnabled,
    streamPreviewCycle,
    streamPreviewSpeed,
  ]);

  const accentKeys: Accent[] = [...ACCENT_KEYS];
  const fabModes: ReadonlyArray<{
    value: FabMode;
    label: string;
    description: string;
  }> = [
    {
      value: "chat",
      label: "채팅 바로 열기",
      description: "지금처럼 버튼 하나로 채팅창을 바로 엽니다. (기본)",
    },
    {
      value: "quick-menu",
      label: "빠른 메뉴",
      description: "채팅·테마·메일·설정 버튼을 먼저 펼칩니다.",
    },
  ];

  return (
    // 바탕색은 body가 그린다. 여기서 다시 칠하면 카드 뒤의 눈까지 가려진다.
    <div
      style={{
        minHeight: "100vh",
        color: "var(--text, #eef0f6)",
        fontFamily: "var(--font-sans)",
      }}
    >
      {/* Header */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 20,
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          background: "var(--nav-bg, rgba(10,11,18,0.72))",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "840px",
            margin: "0 auto",
            padding: "0 clamp(18px, 5vw, 32px)",
            height: "62px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "14px",
          }}
        >
          <Link
            href="/about-me"
            className="hover-footer-link"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              textDecoration: "none",
              color: "var(--text)",
              fontWeight: 700,
              fontSize: "14.5px",
            }}
          >
            <span
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "9px",
                border: "1px solid var(--border-strong)",
                background: "var(--bg-elev)",
                display: "grid",
                placeItems: "center",
              }}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="19" y1="12" x2="5" y2="12" />
                <polyline points="12 19 5 12 12 5" />
              </svg>
            </span>
            소개 페이지
          </Link>
          <span
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: "11px",
              letterSpacing: ".2em",
              color: "var(--text-mute)",
            }}
          >
            SETTINGS
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main
        style={{
          width: "100%",
          maxWidth: "840px",
          margin: "0 auto",
          padding: "clamp(28px, 5vw, 52px) clamp(18px, 5vw, 32px) 80px",
        }}
      >
        {/* 둘러보기·채팅 이동이 도착할 수 있도록 페이지 머리에 앵커를 둔다. */}
        <div id="settings-overview" tabIndex={-1} style={{ marginBottom: "clamp(28px, 4vw, 40px)", scrollMarginTop: "96px" }}>
          <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "12px", letterSpacing: ".18em", textTransform: "uppercase", color: "var(--accent-text)", marginBottom: "12px" }}>
            SITE SETTINGS
          </div>
          <h1 style={{ margin: "0 0 12px", fontSize: "clamp(28px, 4.4vw, 40px)", fontWeight: 800, letterSpacing: "-.02em" }}>사이트 설정</h1>
          <p style={{ margin: 0, fontSize: "15px", lineHeight: 1.7, color: "var(--text-dim)", maxWidth: "560px" }}>
            테마, 플로팅 버튼과 챗봇 응답 방식을 맞춰보세요. 변경 사항은 즉시 저장되어 사이트 전체에 적용됩니다.
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {/* Theme Mode */}
          <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div style={{ fontSize: "16px", fontWeight: 700, marginBottom: "4px" }}>화면 모드</div>
            <div style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px" }}>운영체제 설정을 따르거나 밝은 화면과 어두운 화면을 직접 선택하세요.</div>
            <SettingsRadioGroup value={mode} role="radiogroup" aria-label="화면 모드" style={{ display: "flex", gap: "8px", padding: "5px", background: "var(--bg-elev-2)", border: "1px solid var(--border)", borderRadius: "13px", maxWidth: "480px" }}>
              <SettingsRadioItem value="system"
                onClick={() => setMode("system")}
                role="radio"
                aria-checked={mode === "system"}
                className={optionClass(styles.optSeg)}
                data-option="theme-mode"
                data-value="system"
                style={SEGMENT_BUTTON_STYLE}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="13" rx="2" />
                  <path d="M8 21h8M12 17v4" />
                </svg>
                시스템
              </SettingsRadioItem>
              <SettingsRadioItem value="light"
                onClick={() => setMode("light")}
                role="radio"
                aria-checked={mode === "light"}
                className={optionClass(styles.optSeg)}
                data-option="theme-mode"
                data-value="light"
                style={SEGMENT_BUTTON_STYLE}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" />
                </svg>
                라이트
              </SettingsRadioItem>
              <SettingsRadioItem value="dark"
                onClick={() => setMode("dark")}
                role="radio"
                aria-checked={mode === "dark"}
                className={optionClass(styles.optSeg)}
                data-option="theme-mode"
                data-value="dark"
                style={SEGMENT_BUTTON_STYLE}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 14.5A8 8 0 0 1 9.5 4 7 7 0 1 0 20 14.5z" />
                </svg>
                다크
              </SettingsRadioItem>
            </SettingsRadioGroup>
          </section>

          {/* 모션 정책 */}
          <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div style={{ fontSize: "16px", fontWeight: 700, marginBottom: "4px" }}>모션(애니메이션)</div>
            <div style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px" }}>
              시스템 접근성 설정을 따르거나 사이트의 움직임을 직접 켜고 끌 수 있습니다.
            </div>
            <SettingsRadioGroup value={motion} role="radiogroup" aria-label="모션 애니메이션" style={{ display: "flex", gap: "8px", padding: "5px", background: "var(--bg-elev-2)", border: "1px solid var(--border)", borderRadius: "13px", maxWidth: "480px" }}>
              <SettingsRadioItem value="system"
                type="button"
                onClick={() => setMotion("system")}
                role="radio"
                aria-checked={motion === "system"}
                className={optionClass(styles.optSeg)}
                data-option="motion"
                data-value="system"
                style={SEGMENT_BUTTON_STYLE}
              >
                시스템 따름
              </SettingsRadioItem>
              <SettingsRadioItem value="on"
                type="button"
                onClick={() => setMotion("on")}
                role="radio"
                aria-checked={motion === "on"}
                className={optionClass(styles.optSeg)}
                data-option="motion"
                data-value="on"
                style={SEGMENT_BUTTON_STYLE}
              >
                항상 켬
              </SettingsRadioItem>
              <SettingsRadioItem value="off"
                type="button"
                onClick={() => setMotion("off")}
                role="radio"
                aria-checked={motion === "off"}
                className={optionClass(styles.optSeg)}
                data-option="motion"
                data-value="off"
                style={SEGMENT_BUTTON_STYLE}
              >
                항상 끔
              </SettingsRadioItem>
            </SettingsRadioGroup>
            <div style={{ marginTop: "11px", fontSize: "12.5px", color: "var(--text-mute)", lineHeight: 1.55 }}>
              기본값은 항상 켬입니다. 시스템 따름을 선택하면 운영체제의 모션 줄이기 설정을 존중합니다.
            </div>
          </section>

          {/* About page transitions */}
          <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "4px" }}>
              <span id="page-transition-title" style={{ fontSize: "16px", fontWeight: 700 }}>
                페이지 이동 애니메이션
              </span>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "12.5px", color: "var(--accent-text)", whiteSpace: "nowrap" }}>
                <ValueCaption option="page-transition" options={PAGE_TRANSITION_OPTIONS} />
              </span>
            </div>
            <div id="page-transition-description" style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px", lineHeight: 1.6 }}>
              소개 페이지의 탭을 이동할 때 본문이 바뀌는 방식을 정합니다. 기본값은 페이드입니다.
            </div>
            <SettingsRadioGroup value={pageTransition}
              role="radiogroup"
              aria-labelledby="page-transition-title"
              aria-describedby="page-transition-description"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
                gap: "9px",
              }}
            >
              {PAGE_TRANSITION_OPTIONS.map((option) => {
                const active = pageTransition === option.value;
                return (
                  <SettingsRadioItem value={option.value}
                    key={option.value}
                    type="button"
                    onClick={() => setPageTransition(option.value)}
                    role="radio"
                    aria-checked={active}
                    className={optionClass(styles.optCard)}
                    data-option="page-transition"
                    data-value={option.value}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                      minWidth: 0,
                      padding: "13px 14px",
                      borderRadius: "12px",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "7px", width: "100%", fontSize: "13.5px", fontWeight: 700 }}>
                      {option.label}
                      <span className={styles.optCheck} style={{ width: "17px", height: "17px", borderRadius: "50%", background: "var(--accent, #6366f1)", color: "var(--accent-contrast, #fff)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </span>
                    </span>
                    <span style={{ fontSize: "11.5px", color: "var(--text-mute)", lineHeight: 1.45 }}>
                      {option.description}
                    </span>
                  </SettingsRadioItem>
                );
              })}
            </SettingsRadioGroup>
            <div style={{ marginTop: "11px", fontSize: "12.5px", color: "var(--text-mute)", lineHeight: 1.55 }}>
              슬라이드는 다음 탭과 이전 탭의 방향을 구분하며, 모션을 끄면 선택값과 관계없이 즉시 전환됩니다.
            </div>
          </section>

          {/* Accent Color */}
          <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", marginBottom: "4px" }}>
              <span style={{ fontSize: "16px", fontWeight: 700 }}>포인트 컬러</span>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "12.5px", color: "var(--accent-text)", whiteSpace: "nowrap" }}>
                <ValueCaption
                  option="accent"
                  options={accentKeys.map((key) => ({
                    value: key,
                    label: `${ACCENTS[key].label} (${ACCENTS[key].color.toUpperCase()})`,
                  }))}
                />
              </span>
            </div>
            <div style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px" }}>버튼과 강조 요소에 쓰이는 색입니다.</div>
            <SettingsRadioGroup value={accent} role="radiogroup" aria-label="포인트 컬러" style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
              {accentKeys.map((key) => {
                const meta = ACCENTS[key];
                const active = accent === key;
                return (
                  <SettingsRadioItem value={key}
                    key={key}
                    onClick={() => setAccent(key)}
                    aria-label={`${meta.label} (${meta.color.toUpperCase()})`}
                    title={`${meta.label} (${meta.color.toUpperCase()})`}
                    role="radio"
                    aria-checked={active}
                    className={optionClass("hover-accent-color")}
                    data-option="accent"
                    data-value={key}
                    style={{
                      width: "50px",
                      height: "50px",
                      borderRadius: "50%",
                      border: "1px solid var(--border)",
                      cursor: "pointer",
                      display: "grid",
                      placeItems: "center",
                      background: meta.color,
                      transition: "transform .18s",
                    }}
                  >
                    <svg className={styles.optCheck} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,.4))" }}>
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </SettingsRadioItem>
                );
              })}
            </SettingsRadioGroup>
          </section>

          {/* Floating button mode */}
          <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "4px" }}>
              <span style={{ fontSize: "16px", fontWeight: 700 }}>플로팅 버튼</span>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "12.5px", color: "var(--accent-text)", whiteSpace: "nowrap" }}>
                <ValueCaption option="fab-mode" options={fabModes} />
              </span>
            </div>
            <div style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px" }}>
              우하단 버튼을 눌렀을 때 채팅을 바로 열지, 빠른 기능을 먼저 보여줄지 정합니다.
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "stretch" }}>
              <SettingsRadioGroup value={fabMode} role="radiogroup" aria-label="플로팅 버튼 동작" style={{ flex: "1 1 300px", minWidth: 0, display: "grid", gap: "10px", alignContent: "start" }}>
                {fabModes.map((option) => {
                  const active = fabMode === option.value;
                  return (
                    <SettingsRadioItem value={option.value}
                      key={option.value}
                      type="button"
                      onClick={() => setFabMode(option.value)}
                      role="radio"
                      aria-checked={active}
                      className={optionClass(styles.optCard)}
                      data-option="fab-mode"
                      data-value={option.value}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "7px",
                        textAlign: "left",
                        padding: "14px 15px",
                        borderRadius: "13px",
                        cursor: "pointer",
                        transition: "background .2s, border-color .2s",
                      }}
                    >
                      <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", width: "100%" }}>
                        <span style={{ fontSize: "14.5px", fontWeight: 700 }}>{option.label}</span>
                        <span className={styles.optCheck} style={{ width: "18px", height: "18px", borderRadius: "50%", background: "var(--accent, #6366f1)", color: "var(--accent-contrast, #fff)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                      </span>
                      <span style={{ fontSize: "12px", color: "var(--text-mute)", lineHeight: 1.45 }}>{option.description}</span>
                    </SettingsRadioItem>
                  );
                })}
              </SettingsRadioGroup>

              <div
                className={styles.fabPreview}
                style={{
                  flex: "1 1 260px",
                  minWidth: 0,
                  position: "relative",
                  border: "1px solid var(--border)",
                  borderRadius: "14px",
                  background: "var(--surface-fill, linear-gradient(160deg, var(--accent-soft, rgba(99,102,241,.12)), var(--bg-elev-2)))",
                  overflow: "hidden",
                  transition: "min-height .2s ease",
                }}
              >
                <div style={{ position: "absolute", left: "14px", top: "13px", fontFamily: "'JetBrains Mono', monospace", fontSize: "11px", letterSpacing: ".12em", color: "var(--text-mute)" }}>
                  PREVIEW
                </div>
                {fabMode === "quick-menu" && (
                  <button
                    type="button"
                    onClick={() => setFabPreviewCycle((cycle) => cycle + 1)}
                    className="hover-reset-btn"
                    aria-label="빠른 메뉴 애니메이션 미리보기 다시 재생"
                    style={{
                      position: "absolute",
                      top: "10px",
                      right: "10px",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      padding: "7px 9px",
                      borderRadius: "9px",
                      border: "1px solid var(--border-strong)",
                      background: "var(--bg-elev)",
                      color: "var(--text-dim)",
                      fontSize: "11.5px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
                      <polyline points="20 4 20 11 13 11" />
                    </svg>
                    다시 재생
                  </button>
                )}
                <div style={{ position: "absolute", right: "16px", bottom: "16px", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "8px" }}>
                  {fabMode === "quick-menu" && (
                    <div
                      key={`${fabAnim}-${fabPreviewCycle}`}
                      data-fab="open"
                      data-anim={fabAnim}
                      style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "7px" }}
                    >
                      {[
                        ["⚙", "설정"],
                        ["@", "메일"],
                        ["◐", "테마"],
                        ["챗봇", "챗봇"],
                      ].map(([icon, label]) => (
                        <div
                          key={label}
                          data-fab-item
                          style={{ display: "flex", alignItems: "center", gap: "8px", padding: "6px 10px 6px 7px", borderRadius: "999px", background: "var(--bg-elev)", border: "1px solid var(--border-strong)", boxShadow: "var(--shadow)", fontSize: "12px", fontWeight: 700 }}
                        >
                          <span style={{ width: "25px", height: "25px", borderRadius: "50%", background: "var(--accent-soft, rgba(99,102,241,.14))", color: "var(--accent-text)", display: "grid", placeItems: "center", fontSize: "9px", fontWeight: 800 }}>
                            {icon}
                          </span>
                          {label}
                        </div>
                      ))}
                    </div>
                  )}
                  <div
                    style={{
                      minHeight: "46px",
                      padding: "6px 14px 6px 6px",
                      borderRadius: "999px",
                      background: "var(--bg-elev)",
                      color: "var(--text)",
                      border: "1px solid color-mix(in srgb, var(--accent, #6366f1) 45%, transparent)",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      boxShadow: "0 14px 30px -10px rgba(10,12,28,.55)",
                      fontSize: "12px",
                      fontWeight: 700,
                    }}
                  >
                    <span style={{ width: "34px", height: "34px", borderRadius: "50%", background: "var(--accent, #6366f1)", color: "var(--accent-contrast, #fff)", display: "grid", placeItems: "center", fontSize: "10px", fontWeight: 800 }}>
                      {fabMode === "quick-menu" ? "•••" : "챗봇"}
                    </span>
                    {fabMode === "quick-menu" ? "빠른 메뉴" : "질문하기"}
                  </div>
                </div>
              </div>
            </div>

            {/* 빠른 메뉴를 골랐을 때만 보인다. 여닫기는 CSS가 맡아 첫 페인트부터 맞는다. */}
            <div
              className={styles.whenQuickMenu}
              style={{
                marginTop: "20px",
                paddingTop: "18px",
                borderTop: "1px solid var(--border)",
              }}
            >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "4px" }}>
                  <span id="fab-animation-title" style={{ fontSize: "14.5px", fontWeight: 700 }}>
                    빠른 메뉴 애니메이션
                  </span>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "12px", color: "var(--accent-text)", whiteSpace: "nowrap" }}>
                    <ValueCaption
                      option="quick-menu-animation"
                      options={FAB_ANIMATION_OPTIONS}
                    />
                  </span>
                </div>
                <div id="fab-animation-description" style={{ fontSize: "12.5px", color: "var(--text-mute)", marginBottom: "14px", lineHeight: 1.55 }}>
                  빠른 기능이 열리고 닫힐 때의 효과예요. 닫을 때는 반대 순서로 재생됩니다.
                </div>
                <SettingsRadioGroup value={fabAnim}
                  role="radiogroup"
                  aria-labelledby="fab-animation-title"
                  aria-describedby="fab-animation-description"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
                    gap: "9px",
                  }}
                >
                  {FAB_ANIMATION_OPTIONS.map((option) => {
                    const active = fabAnim === option.value;
                    return (
                      <SettingsRadioItem value={option.value}
                        key={option.value}
                        type="button"
                        onClick={() => setFabAnim(option.value)}
                        role="radio"
                        aria-checked={active}
                        className={optionClass(styles.optCard)}
                        data-option="quick-menu-animation"
                        data-value={option.value}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "6px",
                          minWidth: 0,
                          padding: "12px 13px",
                          borderRadius: "12px",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "7px", width: "100%", fontSize: "13.5px", fontWeight: 700 }}>
                          {option.label}
                          <span className={styles.optCheck} style={{ width: "17px", height: "17px", borderRadius: "50%", background: "var(--accent, #6366f1)", color: "var(--accent-contrast, #fff)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          </span>
                        </span>
                        <span style={{ fontSize: "11.5px", color: "var(--text-mute)", lineHeight: 1.45 }}>
                          {option.description}
                        </span>
                      </SettingsRadioItem>
                    );
                  })}
                </SettingsRadioGroup>
            </div>
          </section>

          {/* Background Glow */}
          <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div style={{ fontSize: "16px", fontWeight: 700, marginBottom: "4px" }}>화면 효과</div>
            <div style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px" }}>배경의 은은한 컬러 글로우를 켜거나 끕니다.</div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "14px", padding: "14px 16px", borderRadius: "13px", background: "var(--bg-elev-2)", border: "1px solid var(--border)" }}>
              <div>
                <div style={{ fontSize: "14.5px", fontWeight: 600 }}>배경 글로우</div>
                <div style={{ fontSize: "12.5px", color: "var(--text-mute)", marginTop: "2px" }}>포인트 컬러로 은은하게 빛나는 배경</div>
              </div>
              <button
                onClick={() => setGlow(!glow)}
                aria-label="배경 글로우 전환"
                role="switch"
                aria-checked={glow}
                className={optionClass(styles.optSwitch)}
                data-option="glow"
                data-value="true"
                style={{
                  width: "48px",
                  height: "27px",
                  borderRadius: "999px",
                  position: "relative",
                  cursor: "pointer",
                  transition: "background .2s",
                  border: "1px solid var(--border-strong)",
                  flexShrink: 0,
                }}
              >
                <span
                  className={styles.optSwitchThumb}
                  style={{
                    position: "absolute",
                    top: "2px",
                    left: "2px",
                    width: "21px",
                    height: "21px",
                    borderRadius: "50%",
                    background: "#fff",
                    boxShadow: "0 1px 3px rgba(0,0,0,.3)",
                    transition: "transform .2s",
                  }}
                />
              </button>
            </div>
          </section>

          {/* Season theme */}
          <SeasonThemeSettings />

          {/* Style guide: 공용 부품·토큰·테마 미리보기를 모은 화면으로 가는 입구 */}
          <section style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "14px 18px", background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div style={{ flex: "1 1 260px", minWidth: 0 }}>
              <div style={{ fontSize: "16px", fontWeight: 700, marginBottom: "4px" }}>스타일 가이드</div>
              <div style={{ fontSize: "13.5px", color: "var(--text-mute)", lineHeight: 1.6 }}>
                사이트가 함께 쓰는 표면 부품·색 토큰·버튼과 시즌 테마별 미리보기를 한 화면에서 봅니다.
              </div>
            </div>
            <Link
              href="/settings/style-guide"
              className="hover-btn-secondary"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "11px 16px",
                borderRadius: "11px",
                border: "1px solid var(--border-strong)",
                background: "var(--bg-elev-2)",
                color: "var(--text)",
                fontSize: "14px",
                fontWeight: 600,
                textDecoration: "none",
                whiteSpace: "nowrap",
              }}
            >
              스타일 가이드 보기
              <span aria-hidden="true">→</span>
            </Link>
          </section>

          {/* Desktop chat layout */}
          <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "4px" }}>
              <span id="chat-layout-title" style={{ fontSize: "16px", fontWeight: 700 }}>
                PC 채팅 레이아웃
              </span>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "12.5px", color: "var(--accent-text)", whiteSpace: "nowrap" }}>
                <ValueCaption option="chat-layout" options={CHAT_LAYOUT_OPTIONS} />
              </span>
            </div>
            <div id="chat-layout-description" style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px", lineHeight: 1.6 }}>
              넓은 PC 화면에서 채팅을 콘텐츠 위에 띄울지, IDE처럼 오른쪽 영역을 전용 패널로 사용할지 정합니다.
            </div>
            <SettingsRadioGroup value={chatLayout}
              role="radiogroup"
              aria-labelledby="chat-layout-title"
              aria-describedby="chat-layout-description"
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px" }}
            >
              {CHAT_LAYOUT_OPTIONS.map((option) => {
                const active = chatLayout === option.value;
                return (
                  <SettingsRadioItem value={option.value}
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setChatLayout(option.value)}
                    className={optionClass(styles.optCard)}
                    data-option="chat-layout"
                    data-value={option.value}
                    style={{
                      display: "flex",
                      minHeight: "92px",
                      flexDirection: "column",
                      gap: "7px",
                      padding: "15px 16px",
                      borderRadius: "13px",
                      color: "var(--text)",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <span style={{ fontSize: "14px", fontWeight: 700 }}>
                      {option.label}
                    </span>
                    <span style={{ color: "var(--text-mute)", fontSize: "12px", lineHeight: 1.5 }}>
                      {option.description}
                    </span>
                  </SettingsRadioItem>
                );
              })}
            </SettingsRadioGroup>
            {/* 오른쪽 고정 패널을 골랐을 때만 보인다. 여닫기는 CSS가 맡는다. */}
            <div
              className={styles.whenChatDock}
              style={{
                gap: "10px",
                marginTop: "14px",
                padding: "14px 15px",
                border: "1px solid var(--border)",
                borderRadius: "13px",
                background: "var(--bg-elev-2)",
              }}
            >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                  }}
                >
                  <label
                    htmlFor="chat-dock-width"
                    style={{ fontSize: "13px", fontWeight: 700 }}
                  >
                    고정 패널 너비
                  </label>
                  <span
                    style={{
                      color: "var(--accent-text)",
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: "12.5px",
                    }}
                  >
                    {chatDockWidth}px
                  </span>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr auto",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <input
                    id="chat-dock-width"
                    type="range"
                    min={CHAT_DOCK_MIN_WIDTH}
                    max={CHAT_DOCK_MAX_WIDTH}
                    step={1}
                    value={chatDockWidth}
                    onChange={(event) =>
                      setChatDockWidth(Number(event.currentTarget.value))
                    }
                    style={{
                      width: "100%",
                      accentColor: "var(--accent, #6366f1)",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setChatDockWidth(CHAT_DOCK_DEFAULT_WIDTH)
                    }
                    disabled={chatDockWidth === CHAT_DOCK_DEFAULT_WIDTH}
                    style={{
                      minHeight: "34px",
                      padding: "6px 11px",
                      border: "1px solid var(--border-strong)",
                      borderRadius: "9px",
                      background: "var(--bg-elev)",
                      color: "var(--text)",
                      cursor:
                        chatDockWidth === CHAT_DOCK_DEFAULT_WIDTH
                          ? "default"
                          : "pointer",
                      opacity:
                        chatDockWidth === CHAT_DOCK_DEFAULT_WIDTH ? 0.5 : 1,
                    }}
                  >
                    기본값
                  </button>
                </div>
                <span
                  style={{
                    color: "var(--text-mute)",
                    fontSize: "12px",
                    lineHeight: 1.5,
                  }}
                >
                  패널을 연 뒤 왼쪽 경계를 드래그하거나 이 슬라이더로
                  조절할 수 있습니다.
                </span>
            </div>
            <div style={{ marginTop: "11px", color: "var(--text-mute)", fontSize: "12.5px", lineHeight: 1.55 }}>
              고정 패널은 화면 너비 {CHAT_DOCK_MIN_VIEWPORT_WIDTH}px 이상에서 적용되며, 더 좁은 화면과 모바일에서는 자동으로 플로팅 창을 사용합니다.
            </div>
          </section>

          {/* Chat typography */}
          <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "4px" }}>
              <span id="chat-font-title" style={{ fontSize: "16px", fontWeight: 700 }}>
                채팅 글꼴과 크기
              </span>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "12.5px", color: "var(--accent-text)", whiteSpace: "nowrap" }}>
                <ValueCaption option="chat-font" options={CHAT_FONT_OPTIONS} />
              </span>
            </div>
            <div id="chat-font-description" style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px", lineHeight: 1.6 }}>
              채팅 메시지와 입력창, 추천 질문의 글꼴과 크기를 조절합니다. 코드 블록은 고정폭 글꼴을 유지합니다.
            </div>

            <SettingsRadioGroup value={chatFont}
              role="radiogroup"
              aria-label="채팅 글꼴"
              aria-describedby="chat-font-description"
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" }}
            >
              {CHAT_FONT_OPTIONS.map((option) => {
                const active = chatFont === option.value;
                return (
                  <SettingsRadioItem value={option.value}
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setChatFont(option.value)}
                    className={optionClass(styles.optCard)}
                    data-option="chat-font"
                    data-value={option.value}
                    style={{
                      display: "flex",
                      minHeight: "84px",
                      flexDirection: "column",
                      gap: "7px",
                      padding: "14px 15px",
                      borderRadius: "13px",
                      color: "var(--text)",
                      cursor: "pointer",
                      fontFamily: option.previewFamily,
                      textAlign: "left",
                    }}
                  >
                    <span style={{ fontSize: "15px", fontWeight: 700 }}>
                      {option.label}
                    </span>
                    <span style={{ color: "var(--text-mute)", fontSize: "12px", lineHeight: 1.45 }}>
                      {option.description}
                    </span>
                  </SettingsRadioItem>
                );
              })}
            </SettingsRadioGroup>

            <SettingsRadioGroup value={chatFontSize}
              role="radiogroup"
              aria-label="채팅 글자 크기"
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: "8px", marginTop: "12px" }}
            >
              {CHAT_FONT_SIZE_OPTIONS.map((option) => {
                const active = chatFontSize === option.value;
                return (
                  <SettingsRadioItem value={option.value}
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`${option.label} ${option.pixels}px`}
                    onClick={() => setChatFontSize(option.value)}
                    className={optionClass(styles.optCard, styles.optAccentText)}
                    data-option="chat-font-size"
                    data-value={option.value}
                    style={{
                      display: "grid",
                      minHeight: "58px",
                      padding: "8px",
                      placeItems: "center",
                      borderRadius: "11px",
                      cursor: "pointer",
                      fontFamily: "var(--chat-font-family)",
                      fontSize: `${option.pixels}px`,
                      fontWeight: 700,
                    }}
                  >
                    <span>{option.label}</span>
                    <span style={{ fontSize: "10px" }}>
                      {option.pixels}px
                    </span>
                  </SettingsRadioItem>
                );
              })}
            </SettingsRadioGroup>

            <div
              style={{
                marginTop: "14px",
                padding: "14px 15px",
                border: "1px solid var(--border)",
                borderRadius: "13px",
                background: "var(--bg-elev-2)",
                color: "var(--text)",
                fontFamily: "var(--chat-font-family)",
                fontSize: "var(--chat-body-font-size)",
                lineHeight: 1.65,
              }}
            >
              선택한 글꼴과 크기로 포트폴리오 챗봇의 답변을 표시합니다.
            </div>
          </section>

          {/* Chat response */}
          <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div id="chat-response-title" style={{ fontSize: "16px", fontWeight: 700, marginBottom: "4px" }}>
              챗봇 응답
            </div>
            <div id="chat-streaming-description" style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px", lineHeight: 1.6 }}>
              응답 스트리밍을 켜면 생성되는 내용을 바로 표시하고, 끄면 완성된 답변을 한 번에 표시합니다.
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "14px", padding: "14px 16px", borderRadius: "13px", background: "var(--bg-elev-2)", border: "1px solid var(--border)" }}>
              <div>
                <div style={{ fontSize: "14.5px", fontWeight: 600 }}>응답 스트리밍</div>
                <div style={{ fontSize: "12.5px", color: "var(--text-mute)", marginTop: "2px" }}>
                  <ValueCaption
                    option="chat-streaming"
                    options={[
                      { value: "true", label: "생성되는 내용을 바로 표시" },
                      { value: "false", label: "완성 후 한 번에 표시" },
                    ]}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStreamingEnabled(!streamingEnabled)}
                role="switch"
                aria-checked={streamingEnabled}
                aria-labelledby="chat-response-title"
                aria-describedby="chat-streaming-description"
                className={optionClass(styles.optSwitch)}
                data-option="chat-streaming"
                data-value="true"
                style={{
                  width: "48px",
                  height: "27px",
                  borderRadius: "999px",
                  position: "relative",
                  cursor: "pointer",
                  transition: "background .2s",
                  border: "1px solid var(--border-strong)",
                  flexShrink: 0,
                }}
              >
                <span
                  aria-hidden="true"
                  className={styles.optSwitchThumb}
                  style={{
                    position: "absolute",
                    top: "2px",
                    left: "2px",
                    width: "21px",
                    height: "21px",
                    borderRadius: "50%",
                    background: "#fff",
                    boxShadow: "0 1px 3px rgba(0,0,0,.3)",
                    transition: "transform .2s",
                  }}
                />
              </button>
            </div>
          </section>

          {/* 응답 텍스트 애니메이션 */}
          <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "4px" }}>
              <span id="stream-animation-title" style={{ fontSize: "16px", fontWeight: 700 }}>응답 텍스트 애니메이션</span>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "12.5px", color: "var(--accent-text)", whiteSpace: "nowrap" }}>
                <ValueCaption
                  option="chat-text-animation"
                  options={CHAT_STREAM_ANIMATION_OPTIONS}
                />
              </span>
            </div>
            <div id="stream-animation-description" style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px", lineHeight: 1.6 }}>
              답변이 생성되며 도착하는 글자에 입히는 효과예요. PC와 모바일 모두에 적용됩니다.
            </div>
            <div>
              <SettingsRadioGroup value={streamAnimation}
                role="radiogroup"
                aria-label="응답 텍스트 애니메이션"
                aria-describedby="stream-animation-description"
                className={optionClass(styles.optDim)}
                data-option="chat-streaming"
                data-value="true"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
                  gap: "10px",
                  transition: "opacity .2s",
                }}
              >
                {CHAT_STREAM_ANIMATION_OPTIONS.map((option) => {
                  const active = streamAnimation === option.value;
                  return (
                    <SettingsRadioItem value={option.value}
                      key={option.value}
                      type="button"
                      onClick={() => setStreamAnimation(option.value)}
                      role="radio"
                      aria-checked={active}
                      className={optionClass(styles.optCard)}
                      data-option="chat-text-animation"
                      data-value={option.value}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "7px",
                        textAlign: "left",
                        padding: "14px 15px",
                        borderRadius: "13px",
                        cursor: "pointer",
                        transition: "background .2s, border-color .2s",
                      }}
                    >
                      <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", width: "100%" }}>
                        <span style={{ fontSize: "14.5px", fontWeight: 700 }}>{option.label}</span>
                        <span className={styles.optCheck} style={{ width: "18px", height: "18px", borderRadius: "50%", background: "var(--accent, #6366f1)", color: "var(--accent-contrast, #fff)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                      </span>
                      <span style={{ fontSize: "12px", color: "var(--text-mute)", lineHeight: 1.45 }}>{option.description}</span>
                    </SettingsRadioItem>
                  );
                })}
              </SettingsRadioGroup>
              <div
                style={{
                  marginTop: "16px",
                  padding: "16px",
                  borderRadius: "14px",
                  border: "1px solid var(--border)",
                  background: "var(--surface-fill, linear-gradient(145deg, var(--bg-elev-2), var(--accent-soft, rgba(99,102,241,.10))))",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "12px", flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "10.5px", letterSpacing: ".12em", color: "var(--text-mute)", marginBottom: "4px" }}>
                      LIVE PREVIEW
                    </div>
                    <div style={{ fontSize: "12.5px", color: "var(--text-dim)" }}>
                      {streamingEnabled
                        ? effectiveStreamAnimation === "none" && streamAnimation !== "none"
                          ? "모션 정책에 따라 효과 없이 스트리밍"
                          : "실제 채팅과 같은 렌더러로 재생 중"
                        : "스트리밍 꺼짐 · 완성된 답변을 한 번에 표시"}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStreamPreviewCycle((cycle) => cycle + 1)}
                    className="hover-reset-btn"
                    aria-label="응답 텍스트 애니메이션 미리보기 다시 재생"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "8px 11px",
                      borderRadius: "9px",
                      border: "1px solid var(--border-strong)",
                      background: "var(--bg-elev)",
                      color: "var(--text-dim)",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
                      <polyline points="20 4 20 11 13 11" />
                    </svg>
                    다시 재생
                  </button>
                </div>
                <SettingsRadioGroup value={String(streamPreviewSpeed)}
                  role="radiogroup"
                  aria-label="미리보기 재생 속도"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    marginBottom: "14px",
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      marginRight: "2px",
                      color: "var(--text-mute)",
                      fontSize: "11.5px",
                      fontWeight: 700,
                    }}
                  >
                    재생 속도
                  </span>
                  {STREAM_PREVIEW_SPEED_OPTIONS.map((option) => {
                    const active = streamPreviewSpeed === option.value;
                    return (
                      <SettingsRadioItem value={String(option.value)}
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={`${option.label} ${option.description}`}
                        onClick={() => setStreamPreviewSpeed(option.value)}
                        style={{
                          padding: "6px 9px",
                          borderRadius: "8px",
                          border: active
                            ? "1px solid var(--accent, #6366f1)"
                            : "1px solid var(--border)",
                          background: active
                            ? "var(--accent-soft, rgba(99,102,241,.14))"
                            : "var(--bg-elev)",
                          color: active
                            ? "var(--accent, #6366f1)"
                            : "var(--text-dim)",
                          cursor: "pointer",
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: "11.5px",
                          fontWeight: 700,
                        }}
                        title={option.description}
                      >
                        {option.label}
                      </SettingsRadioItem>
                    );
                  })}
                </SettingsRadioGroup>
                <div style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
                  <span aria-hidden="true" style={{ width: "30px", height: "30px", flex: "0 0 30px", borderRadius: "50%", background: "var(--accent, #6366f1)", color: "var(--accent-contrast, #fff)", display: "grid", placeItems: "center", fontSize: "9px", fontWeight: 800 }}>
                    챗봇
                  </span>
                  <div
                    aria-hidden="true"
                    style={{
                      "--chat-accent": "var(--accent, #6366f1)",
                      "--chat-bg": "var(--bg-elev, #ffffff)",
                      "--chat-bg-soft": "var(--bg-elev-2, #f3f4fa)",
                      "--chat-text": "var(--text, #14161f)",
                      "--chat-dim": "var(--text-dim, #525872)",
                      "--chat-border":
                        "var(--border-strong, rgba(18, 20, 45, 0.15))",
                      minHeight: "58px",
                      flex: 1,
                      padding: "11px 13px",
                      borderRadius: "4px 13px 13px 13px",
                      background: "var(--chat-bg)",
                      border: "1px solid var(--chat-border)",
                      color: "var(--chat-text)",
                      fontSize: "14px",
                      lineHeight: 1.65,
                    } as React.CSSProperties}
                  >
                    <StreamingText
                      key={`${streamAnimation}-${streamingEnabled}-${streamPreviewSpeed}-${streamPreviewCycle}`}
                      text={streamPreviewText}
                      animation={
                        streamingEnabled ? effectiveStreamAnimation : "none"
                      }
                      isStreaming={
                        streamingEnabled && streamPreviewRunning
                      }
                      playbackRate={streamPreviewSpeed}
                    />
                  </div>
                </div>
                <span
                  style={{
                    position: "absolute",
                    width: "1px",
                    height: "1px",
                    padding: 0,
                    margin: "-1px",
                    overflow: "hidden",
                    clip: "rect(0, 0, 0, 0)",
                    whiteSpace: "nowrap",
                    border: 0,
                  }}
                >
                  미리보기 문장: {STREAM_PREVIEW_TEXT}
                </span>
              </div>
              <div style={{ marginTop: "11px", fontSize: "12.5px", color: "var(--text-mute)", lineHeight: 1.55 }}>
                {streamingEnabled
                  ? "모션을 끄거나 시스템이 모션 줄이기를 요청하면 이 설정과 관계없이 효과 없이 표시됩니다."
                  : "응답 스트리밍이 꺼져 있어 지금은 적용되지 않아요. 선택은 그대로 두고 스트리밍을 켜면 다시 재생됩니다."}
              </div>
            </div>
          </section>

          {/* 채팅창 애니메이션 */}
          <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "4px" }}>
              <span id="chat-animation-title" style={{ fontSize: "16px", fontWeight: 700 }}>채팅창 애니메이션</span>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "12.5px", color: "var(--accent-text)", whiteSpace: "nowrap" }}>
                <ValueCaption
                  option="chat-panel-animation"
                  options={CHAT_ANIMATION_OPTIONS}
                />
              </span>
            </div>
            <div id="chat-animation-description" style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px", lineHeight: 1.6 }}>
              챗봇 창이 열리고 닫힐 때의 효과예요. PC 화면에만 적용되고, 모바일은 기존 화면 전환을 그대로 씁니다.
            </div>
            <SettingsRadioGroup value={chatAnimation}
              role="radiogroup"
              aria-label="채팅창 애니메이션"
              aria-describedby="chat-animation-description"
              style={{ display: "flex", gap: "8px", padding: "5px", background: "var(--bg-elev-2)", border: "1px solid var(--border)", borderRadius: "13px", maxWidth: "480px" }}
            >
              {CHAT_ANIMATION_OPTIONS.map((option) => (
                <SettingsRadioItem value={option.value}
                  key={option.value}
                  type="button"
                  onClick={() => setChatAnimation(option.value)}
                  role="radio"
                  aria-checked={chatAnimation === option.value}
                  className={optionClass(styles.optSeg)}
                  data-option="chat-panel-animation"
                  data-value={option.value}
                  style={SEGMENT_BUTTON_STYLE}
                >
                  {option.label}
                </SettingsRadioItem>
              ))}
            </SettingsRadioGroup>
            <div style={{ marginTop: "11px", fontSize: "12.5px", color: "var(--text-mute)", lineHeight: 1.55 }}>
              모션을 끄거나 시스템이 모션 줄이기를 요청하면 이 설정과 관계없이 효과 없이 표시됩니다.
            </div>
          </section>

          {/* Reset Notice */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", justifyContent: "space-between", padding: "6px 4px" }}>
            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "11.5px", color: "var(--text-mute)", lineHeight: 1.6 }}>
              설정은 이 브라우저에 저장되어
              <br />
              다음 방문에도 유지됩니다.
            </span>
            <button
              onClick={resetAllSettings}
              className="hover-reset-btn"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "12px 20px",
                borderRadius: "11px",
                border: "1px solid var(--border-strong)",
                background: "var(--bg-elev)",
                color: "var(--text-dim)",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
              }}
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
        <Link
          href="/"
          className="hover-btn-primary"
          style={{
            marginTop: "34px",
            display: "inline-flex",
            alignItems: "center",
            gap: "9px",
            padding: "13px 22px",
            borderRadius: "12px",
            background: "var(--accent, #6366f1)",
            color: "var(--accent-contrast, #fff)",
            fontSize: "14.5px",
            fontWeight: 700,
            textDecoration: "none",
            boxShadow: "0 16px 34px -14px var(--accent-soft)",
          }}
        >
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

/** 시즌 테마 선택지다. 자동·끔 뒤에 seasonPolicy의 등록표 순서대로 둔다. */
const SEASON_THEME_OPTIONS: readonly { value: SeasonThemePreference; label: string; description: string }[] = [
  { value: "auto", label: "자동", description: "날짜에 맞춰 계절이나 행사 테마로 바뀝니다." },
  { value: "off", label: "끔", description: "장식 없이 기본 화면으로 봅니다." },
  ...SEASON_THEMES.map((theme) => ({ value: theme.id, label: theme.label, description: theme.description })),
];

/**
 * 시즌 테마, 효과별 켜기·끄기, 입자 공통 설정을 순서대로 보여 준다.
 *
 * 선택 표시는 다른 설정처럼 부트 스크립트가 심는 시즌 data 속성을
 * 보는 CSS가 칠한다. aria-checked는 같은 속성을 외부 저장소처럼 구독해 따라간다.
 */
function SeasonThemeSettings() {
  const seasonTheme = useSeasonThemePreference();
  const seasonSnow = useSeasonSnow();
  const seasonSnowAmount = useSeasonSnowAmount();
  const snowBehindCards = useSeasonSnowBehindCards();

  return (
    <section style={{ background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "18px", padding: "clamp(20px, 3vw, 28px)" }}>
      <div style={{ fontSize: "16px", fontWeight: 700, marginBottom: "4px" }}>시즌 테마</div>
      <div style={{ fontSize: "13.5px", color: "var(--text-mute)", marginBottom: "18px", lineHeight: 1.6 }}>
        소개 카드와 광장 카드 등에 계절·행사 장식을 둡니다. 본문과 기록 내용은 그대로입니다.
      </div>
      <SettingsRadioGroup value={seasonTheme}
        role="radiogroup"
        aria-label="시즌 테마"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
          gap: "9px",
        }}
      >
        {SEASON_THEME_OPTIONS.map((option) => (
          <SettingsRadioItem value={option.value}
            key={option.value}
            type="button"
            onClick={() => setSeasonThemePreference(option.value)}
            role="radio"
            aria-checked={seasonTheme === option.value}
            className={optionClass(styles.optCard)}
            data-option="season-theme"
            data-value={option.value}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              minWidth: 0,
              padding: "12px 13px",
              borderRadius: "12px",
              textAlign: "left",
              cursor: "pointer",
            }}
          >
            <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "7px", width: "100%", fontSize: "13.5px", fontWeight: 700 }}>
              {option.label}
              <span className={styles.optCheck} style={{ width: "17px", height: "17px", borderRadius: "50%", background: "var(--accent, #6366f1)", color: "var(--accent-contrast, #fff)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
            </span>
            <span style={{ fontSize: "11.5px", color: "var(--text-mute)", lineHeight: 1.45 }}>
              {option.description}
            </span>
          </SettingsRadioItem>
        ))}
      </SettingsRadioGroup>

      <div className={styles.seasonEffects}>
        <div className={styles.seasonEffectsHeading}>
          <div>
            <h3>계절 효과</h3>
            <p>현재 테마에 해당하는 효과만 재생합니다. 모션을 끄면 모두 멈춥니다.</p>
          </div>
          <Link href="/settings/style-guide/#particle-preview" className={styles.seasonPreviewLink}>효과 미리보기</Link>
        </div>
        <div className={styles.seasonEffectsGrid} role="group" aria-label="테마별 계절 효과">
          <SeasonEffectSwitch option="season-snow" label="눈 내리기" description="겨울·크리스마스" enabled={seasonSnow}
            toggle={() => setSeasonSnow(!seasonSnow)} />
          {SEASON_WEATHER_IDS.map((effect) => <SeasonWeatherToggle key={effect} effect={effect} />)}
        </div>
        <h4 className={styles.seasonSharedHeading}>공통 설정</h4>
        <SeasonEffectSwitch option="season-snow-behind-cards" label="카드 뒤에 숨기기" enabled={snowBehindCards}
          description="효과가 카드와 글 뒤로 지나갑니다. 가려지는 만큼 선택한 양의 두 배를 그립니다."
          toggle={() => setSeasonSnowBehindCards(!snowBehindCards)} />
        <div className={`${styles.seasonEffectTile} ${styles.seasonEffectAmount}`}>
        <div>
          <div className={styles.seasonTileTitle}>효과 양</div>
          <p className={styles.seasonTileNote}>눈·벚꽃·비·낙엽에 공통으로 적용합니다.</p>
        </div>
        <SettingsRadioGroup value={seasonSnowAmount} role="radiogroup" aria-label="효과 양" style={{ display: "flex", gap: "6px", padding: "4px", background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: "11px", minWidth: "190px" }}>
          {SEASON_SNOW_AMOUNTS.map((amount) => (
            <SettingsRadioItem value={amount.value}
              key={amount.value}
              onClick={() => setSeasonSnowAmount(amount.value)}
              role="radio"
              aria-checked={seasonSnowAmount === amount.value}
              className={optionClass(styles.optSeg)}
              data-option="season-snow-amount"
              data-value={amount.value}
              style={{ ...SEGMENT_BUTTON_STYLE, padding: "8px 10px", fontSize: "13px" }}
            >
              {amount.label}
            </SettingsRadioItem>
          ))}
        </SettingsRadioGroup>
        </div>
      </div>
    </section>
  );
}

function SeasonWeatherToggle({ effect }: { effect: SeasonWeatherId }) {
  const enabled = useSeasonWeather(effect);
  const { label, themeLabel } = SEASON_WEATHER_EFFECTS[effect];
  return <SeasonEffectSwitch option={`season-${effect}`} label={label} description={themeLabel} enabled={enabled}
    toggle={() => setSeasonWeather(effect, !enabled)} />;
}

function SeasonEffectSwitch({ option, label, description, enabled, toggle }: {
  option: string; label: string; description: string; enabled: boolean; toggle: () => void;
}) {
  return (
    <div className={styles.seasonEffectTile}>
      <div>
        <div className={styles.seasonTileTitle}>{label}</div>
        <p className={styles.seasonTileNote}>{description}</p>
      </div>
      <button type="button" onClick={toggle} aria-label={label} role="switch" aria-checked={enabled}
        className={optionClass(styles.optSwitch, styles.seasonEffectSwitch)} data-option={option} data-value="true">
        <span className={`${styles.optSwitchThumb} ${styles.seasonEffectThumb}`} />
      </button>
    </div>
  );
}
