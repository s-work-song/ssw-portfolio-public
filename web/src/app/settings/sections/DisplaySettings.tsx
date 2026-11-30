"use client";

/**
 * 화면 모드·모션·페이지 이동 애니메이션·포인트 컬러·배경 글로우와 스타일 가이드 입구 섹션이다.
 * 값의 저장과 DOM 반영은 ThemeContext가 맡고, 여기서는 고르는 화면만 그린다.
 */
import Link from "next/link";
import { useTheme, ACCENTS, type Accent } from "../../../features/settings/state/ThemeContext";
import { PAGE_TRANSITION_OPTIONS, THEME_MODE_OPTIONS, settingOptionLabels } from "../../../features/settings/state/settingOptions";
import { ACCENTS as ACCENT_KEYS } from "../../../features/portfolio-tools/schema";
import { SettingsRadioGroup, SettingsRadioItem } from "../../../features/settings/ui/SettingsRadioGroup";
import { SettingsDescription, SettingsHeading, SettingsNote, SettingsSection } from "../../../features/settings/ui/SettingsSection";
import { OptionCard } from "../../../features/settings/ui/OptionCard";
import { SegmentGroup, SegmentItem } from "../../../features/settings/ui/Segmented";
import { Switch, SwitchRow } from "../../../features/settings/ui/Switch";
import { SettingValue, optionClass, selectionStyles } from "./selection";
import styles from "./sections.module.css";

/** 화면 모드 버튼의 이름이다. 버튼마다 아이콘이 달라 표를 돌지 않고 값별로 꺼내 쓴다. */
const THEME_MODE_LABELS = settingOptionLabels(THEME_MODE_OPTIONS);

export function ThemeModeSection() {
  const { mode, setMode } = useTheme();
  return (
    <SettingsSection>
      <SettingsHeading title="화면 모드" />
      <SettingsDescription>운영체제 설정을 따르거나 밝은 화면과 어두운 화면을 직접 선택하세요.</SettingsDescription>
      <SegmentGroup value={mode} role="radiogroup" aria-label="화면 모드">
        <SegmentItem value="system"
          onClick={() => setMode("system")}
          role="radio"
          aria-checked={mode === "system"}
          className={optionClass(selectionStyles.optSeg)}
          data-option="theme-mode"
          data-value="system"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="13" rx="2" />
            <path d="M8 21h8M12 17v4" />
          </svg>
          {THEME_MODE_LABELS.system}
        </SegmentItem>
        <SegmentItem value="light"
          onClick={() => setMode("light")}
          role="radio"
          aria-checked={mode === "light"}
          className={optionClass(selectionStyles.optSeg)}
          data-option="theme-mode"
          data-value="light"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" />
          </svg>
          {THEME_MODE_LABELS.light}
        </SegmentItem>
        <SegmentItem value="dark"
          onClick={() => setMode("dark")}
          role="radio"
          aria-checked={mode === "dark"}
          className={optionClass(selectionStyles.optSeg)}
          data-option="theme-mode"
          data-value="dark"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 14.5A8 8 0 0 1 9.5 4 7 7 0 1 0 20 14.5z" />
          </svg>
          {THEME_MODE_LABELS.dark}
        </SegmentItem>
      </SegmentGroup>
    </SettingsSection>
  );
}

const MOTION_CHOICES = [
  { value: "system", label: "시스템 따름" },
  { value: "on", label: "항상 켬" },
  { value: "off", label: "항상 끔" },
] as const;

export function MotionSection() {
  const { motion, setMotion } = useTheme();
  return (
    <SettingsSection>
      <SettingsHeading title="모션(애니메이션)" />
      <SettingsDescription>
        시스템 접근성 설정을 따르거나 사이트의 움직임을 직접 켜고 끌 수 있습니다.
      </SettingsDescription>
      <SegmentGroup value={motion} role="radiogroup" aria-label="모션 애니메이션">
        {MOTION_CHOICES.map((choice) => (
          <SegmentItem value={choice.value}
            key={choice.value}
            type="button"
            onClick={() => setMotion(choice.value)}
            role="radio"
            aria-checked={motion === choice.value}
            className={optionClass(selectionStyles.optSeg)}
            data-option="motion"
            data-value={choice.value}
          >
            {choice.label}
          </SegmentItem>
        ))}
      </SegmentGroup>
      <SettingsNote>
        기본값은 항상 켬입니다. 시스템 따름을 선택하면 운영체제의 모션 줄이기 설정을 존중합니다.
      </SettingsNote>
    </SettingsSection>
  );
}

export function PageTransitionSection() {
  const { pageTransition, setPageTransition } = useTheme();
  return (
    <SettingsSection>
      <SettingsHeading
        title="페이지 이동 애니메이션"
        titleId="page-transition-title"
        caption={<SettingValue option="page-transition" options={PAGE_TRANSITION_OPTIONS} />}
      />
      <SettingsDescription id="page-transition-description" relaxed>
        소개 페이지의 탭을 이동할 때 본문이 바뀌는 방식을 정합니다. 기본값은 페이드입니다.
      </SettingsDescription>
      <SettingsRadioGroup value={pageTransition}
        role="radiogroup"
        aria-labelledby="page-transition-title"
        aria-describedby="page-transition-description"
        className={styles.compactGrid}
      >
        {PAGE_TRANSITION_OPTIONS.map((option) => (
          <OptionCard value={option.value}
            key={option.value}
            size="sm"
            roomy
            label={option.label}
            description={option.description}
            checked={pageTransition === option.value}
            onSelect={() => setPageTransition(option.value)}
            className={optionClass(selectionStyles.optCard)}
            checkClassName={selectionStyles.optCheck}
            data-option="page-transition"
            data-value={option.value}
          />
        ))}
      </SettingsRadioGroup>
      <SettingsNote>
        슬라이드는 다음 탭과 이전 탭의 방향을 구분하며, 모션을 끄면 선택값과 관계없이 즉시 전환됩니다.
      </SettingsNote>
    </SettingsSection>
  );
}

export function AccentSection() {
  const { accent, setAccent } = useTheme();
  const accentKeys: Accent[] = [...ACCENT_KEYS];
  return (
    <SettingsSection>
      <SettingsHeading
        title="포인트 컬러"
        wrap
        caption={
          <SettingValue
            option="accent"
            options={accentKeys.map((key) => ({
              value: key,
              label: `${ACCENTS[key].label} (${ACCENTS[key].color.toUpperCase()})`,
            }))}
          />
        }
      />
      <SettingsDescription>버튼과 강조 요소에 쓰이는 색입니다.</SettingsDescription>
      <SettingsRadioGroup value={accent} role="radiogroup" aria-label="포인트 컬러" className={styles.accentGroup}>
        {accentKeys.map((key) => {
          const meta = ACCENTS[key];
          return (
            <SettingsRadioItem value={key}
              key={key}
              onClick={() => setAccent(key)}
              aria-label={`${meta.label} (${meta.color.toUpperCase()})`}
              title={`${meta.label} (${meta.color.toUpperCase()})`}
              role="radio"
              aria-checked={accent === key}
              className={`${optionClass("hover-accent-color")} ${styles.accentSwatch}`}
              data-option="accent"
              data-value={key}
              // 견본 색은 값마다 달라 바탕만 그 자리에서 칠한다.
              style={{ background: meta.color }}
            >
              <svg className={`${selectionStyles.optCheck} ${styles.accentCheck}`} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </SettingsRadioItem>
          );
        })}
      </SettingsRadioGroup>
    </SettingsSection>
  );
}

export function GlowSection() {
  const { glow, setGlow } = useTheme();
  return (
    <SettingsSection>
      <SettingsHeading title="화면 효과" />
      <SettingsDescription>배경의 은은한 컬러 글로우를 켜거나 끕니다.</SettingsDescription>
      <SwitchRow title="배경 글로우" description="포인트 컬러로 은은하게 빛나는 배경">
        <Switch
          checked={glow}
          onToggle={() => setGlow(!glow)}
          aria-label="배경 글로우 전환"
          className={optionClass(selectionStyles.optSwitch)}
          thumbClassName={selectionStyles.optSwitchThumb}
          data-option="glow"
          data-value="true"
        />
      </SwitchRow>
    </SettingsSection>
  );
}

/** 공용 부품·토큰·테마 미리보기를 모은 화면으로 가는 입구다. */
export function StyleGuideSection() {
  return (
    <SettingsSection className={styles.styleGuide}>
      <div className={styles.styleGuideBody}>
        <SettingsHeading title="스타일 가이드" />
        <SettingsDescription relaxed flush>
          사이트가 함께 쓰는 표면 부품·색 토큰·버튼과 시즌 테마별 미리보기를 한 화면에서 봅니다.
        </SettingsDescription>
      </div>
      <Link href="/settings/style-guide" className={`hover-btn-secondary ${styles.styleGuideLink}`}>
        스타일 가이드 보기
        <span aria-hidden="true">→</span>
      </Link>
    </SettingsSection>
  );
}
