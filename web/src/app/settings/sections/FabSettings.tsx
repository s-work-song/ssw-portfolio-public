"use client";

/**
 * 플로팅 버튼 동작과 빠른 메뉴 애니메이션 섹션이다. 미리보기 다시 재생 상태는 이 섹션 안에만 둔다.
 * 빠른 메뉴 하위 묶음과 미리보기 높이는 CSS가 `<html>` data 속성을 보고 여닫아 첫 페인트부터 맞는다.
 */
import { useState } from "react";
import { useTheme, type FabMode } from "../../../features/settings/state/ThemeContext";
import { FAB_ANIMATION_OPTIONS } from "../../../features/settings/state/settingOptions";
import { SettingsRadioGroup } from "../../../features/settings/ui/SettingsRadioGroup";
import { SettingsDescription, SettingsHeading, SettingsSection } from "../../../features/settings/ui/SettingsSection";
import { OptionCard } from "../../../features/settings/ui/OptionCard";
import { SettingValue, optionClass, selectionStyles } from "./selection";
import styles from "./sections.module.css";

const FAB_MODES: ReadonlyArray<{ value: FabMode; label: string; description: string }> = [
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

const QUICK_MENU_PREVIEW = [
  ["⚙", "설정"],
  ["@", "메일"],
  ["◐", "테마"],
  ["챗봇", "챗봇"],
] as const;

export function FabSection() {
  const { fabMode, fabAnim, setFabMode, setFabAnim } = useTheme();
  const [fabPreviewCycle, setFabPreviewCycle] = useState(0);

  return (
    <SettingsSection>
      <SettingsHeading title="플로팅 버튼" caption={<SettingValue option="fab-mode" options={FAB_MODES} />} />
      <SettingsDescription>
        우하단 버튼을 눌렀을 때 채팅을 바로 열지, 빠른 기능을 먼저 보여줄지 정합니다.
      </SettingsDescription>
      <div className={styles.fabBody}>
        <SettingsRadioGroup value={fabMode} role="radiogroup" aria-label="플로팅 버튼 동작" className={styles.fabModes}>
          {FAB_MODES.map((option) => (
            <OptionCard value={option.value}
              key={option.value}
              size="md"
              label={option.label}
              description={option.description}
              checked={fabMode === option.value}
              onSelect={() => setFabMode(option.value)}
              className={optionClass(selectionStyles.optCard)}
              checkClassName={selectionStyles.optCheck}
              data-option="fab-mode"
              data-value={option.value}
            />
          ))}
        </SettingsRadioGroup>

        <div className={`${selectionStyles.fabPreview} ${styles.fabPreviewBox}`}>
          <div className={styles.previewLabel}>PREVIEW</div>
          {fabMode === "quick-menu" && (
            <button
              type="button"
              onClick={() => setFabPreviewCycle((cycle) => cycle + 1)}
              className={`hover-reset-btn ${styles.replayButton} ${styles.fabReplay}`}
              aria-label="빠른 메뉴 애니메이션 미리보기 다시 재생"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 11a8 8 0 1 0-2.3 5.7" />
                <polyline points="20 4 20 11 13 11" />
              </svg>
              다시 재생
            </button>
          )}
          <div className={styles.fabStack}>
            {fabMode === "quick-menu" && (
              <div key={`${fabAnim}-${fabPreviewCycle}`} data-fab="open" data-anim={fabAnim} className={styles.fabMenu}>
                {QUICK_MENU_PREVIEW.map(([icon, label]) => (
                  <div key={label} data-fab-item className={styles.fabMenuItem}>
                    <span className={styles.fabMenuIcon}>{icon}</span>
                    {label}
                  </div>
                ))}
              </div>
            )}
            <div className={styles.fabPill}>
              <span className={styles.fabPillIcon}>{fabMode === "quick-menu" ? "•••" : "챗봇"}</span>
              {fabMode === "quick-menu" ? "빠른 메뉴" : "질문하기"}
            </div>
          </div>
        </div>
      </div>

      {/* 빠른 메뉴를 골랐을 때만 보인다. 여닫기는 CSS가 맡아 첫 페인트부터 맞는다. */}
      <div className={`${selectionStyles.whenQuickMenu} ${styles.quickMenuBlock}`}>
        <SettingsHeading
          size="sub"
          title="빠른 메뉴 애니메이션"
          titleId="fab-animation-title"
          caption={<SettingValue option="quick-menu-animation" options={FAB_ANIMATION_OPTIONS} />}
        />
        <SettingsDescription id="fab-animation-description" size="sub">
          빠른 기능이 열리고 닫힐 때의 효과예요. 닫을 때는 반대 순서로 재생됩니다.
        </SettingsDescription>
        <SettingsRadioGroup value={fabAnim}
          role="radiogroup"
          aria-labelledby="fab-animation-title"
          aria-describedby="fab-animation-description"
          className={styles.compactGrid}
        >
          {FAB_ANIMATION_OPTIONS.map((option) => (
            <OptionCard value={option.value}
              key={option.value}
              size="sm"
              label={option.label}
              description={option.description}
              checked={fabAnim === option.value}
              onSelect={() => setFabAnim(option.value)}
              className={optionClass(selectionStyles.optCard)}
              checkClassName={selectionStyles.optCheck}
              data-option="quick-menu-animation"
              data-value={option.value}
            />
          ))}
        </SettingsRadioGroup>
      </div>
    </SettingsSection>
  );
}
