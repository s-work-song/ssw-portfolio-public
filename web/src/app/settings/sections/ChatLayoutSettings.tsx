"use client";

/**
 * PC 채팅 레이아웃(고정 패널 너비 포함)과 채팅 글꼴·크기 섹션이다.
 * 고정 패널 너비 줄은 오른쪽 고정 패널을 골랐을 때만 CSS가 펼친다.
 */
import {
  useChatDockWidth,
  useTheme,
  CHAT_DOCK_DEFAULT_WIDTH,
  CHAT_DOCK_MAX_WIDTH,
  CHAT_DOCK_MIN_WIDTH,
} from "../../../features/settings/state/ThemeContext";
import {
  CHAT_FONT_OPTIONS,
  CHAT_FONT_SIZE_OPTIONS,
  CHAT_LAYOUT_OPTIONS,
  chatFontPreviewFamily,
  chatFontSizePixels,
} from "../../../features/settings/state/settingOptions";
import { CHAT_DOCK_MIN_VIEWPORT_WIDTH } from "../../../features/portfolio-tools/schema";
import { SettingsRadioGroup, SettingsRadioItem } from "../../../features/settings/ui/SettingsRadioGroup";
import { SettingsDescription, SettingsHeading, SettingsNote, SettingsSection } from "../../../features/settings/ui/SettingsSection";
import { SettingValue, optionClass, selectionStyles } from "./selection";
import styles from "./sections.module.css";

export function ChatLayoutSection() {
  const { chatLayout, setChatLayout } = useTheme();
  const { chatDockWidth, setChatDockWidth } = useChatDockWidth();
  return (
    <SettingsSection>
      <SettingsHeading
        title="PC 채팅 레이아웃"
        titleId="chat-layout-title"
        caption={<SettingValue option="chat-layout" options={CHAT_LAYOUT_OPTIONS} />}
      />
      <SettingsDescription id="chat-layout-description" relaxed>
        넓은 PC 화면에서 채팅을 콘텐츠 위에 띄울지, IDE처럼 오른쪽 영역을 전용 패널로 사용할지 정합니다.
      </SettingsDescription>
      <SettingsRadioGroup value={chatLayout}
        role="radiogroup"
        aria-labelledby="chat-layout-title"
        aria-describedby="chat-layout-description"
        className={styles.layoutGroup}
      >
        {CHAT_LAYOUT_OPTIONS.map((option) => (
          <SettingsRadioItem value={option.value}
            key={option.value}
            type="button"
            role="radio"
            aria-checked={chatLayout === option.value}
            onClick={() => setChatLayout(option.value)}
            className={`${optionClass(selectionStyles.optCard)} ${styles.layoutCard}`}
            data-option="chat-layout"
            data-value={option.value}
          >
            <span className={styles.layoutLabel}>
              {option.label}
            </span>
            <span className={styles.layoutDescription}>
              {option.description}
            </span>
          </SettingsRadioItem>
        ))}
      </SettingsRadioGroup>
      {/* 오른쪽 고정 패널을 골랐을 때만 보인다. 여닫기는 CSS가 맡는다. */}
      <div className={`${selectionStyles.whenChatDock} ${styles.dockPanel}`}>
        <div className={styles.dockHead}>
          <label htmlFor="chat-dock-width" className={styles.dockLabel}>
            고정 패널 너비
          </label>
          <span className={styles.dockValue}>
            {chatDockWidth}px
          </span>
        </div>
        <div className={styles.dockSlider}>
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
            className={styles.dockRange}
          />
          <button
            type="button"
            onClick={() =>
              setChatDockWidth(CHAT_DOCK_DEFAULT_WIDTH)
            }
            disabled={chatDockWidth === CHAT_DOCK_DEFAULT_WIDTH}
            className={styles.dockReset}
          >
            기본값
          </button>
        </div>
        <span className={styles.dockHint}>
          패널을 연 뒤 왼쪽 경계를 드래그하거나 이 슬라이더로
          조절할 수 있습니다.
        </span>
      </div>
      <SettingsNote>
        고정 패널은 화면 너비 {CHAT_DOCK_MIN_VIEWPORT_WIDTH}px 이상에서 적용되며, 더 좁은 화면과 모바일에서는 자동으로 플로팅 창을 사용합니다.
      </SettingsNote>
    </SettingsSection>
  );
}

export function ChatTypographySection() {
  const { chatFont, chatFontSize, setChatFont, setChatFontSize } = useTheme();
  return (
    <SettingsSection>
      <SettingsHeading
        title="채팅 글꼴과 크기"
        titleId="chat-font-title"
        caption={<SettingValue option="chat-font" options={CHAT_FONT_OPTIONS} />}
      />
      <SettingsDescription id="chat-font-description" relaxed>
        채팅 메시지와 입력창, 추천 질문의 글꼴과 크기를 조절합니다. 코드 블록은 고정폭 글꼴을 유지합니다.
      </SettingsDescription>

      <SettingsRadioGroup value={chatFont}
        role="radiogroup"
        aria-label="채팅 글꼴"
        aria-describedby="chat-font-description"
        className={styles.fontGroup}
      >
        {CHAT_FONT_OPTIONS.map((option) => (
          <SettingsRadioItem value={option.value}
            key={option.value}
            type="button"
            role="radio"
            aria-checked={chatFont === option.value}
            onClick={() => setChatFont(option.value)}
            className={`${optionClass(selectionStyles.optCard)} ${styles.fontCard}`}
            data-option="chat-font"
            data-value={option.value}
            // 카드마다 자기 글꼴로 이름을 보여 준다.
            style={{ fontFamily: chatFontPreviewFamily(option.value) }}
          >
            <span className={styles.fontLabel}>
              {option.label}
            </span>
            <span className={styles.fontDescription}>
              {option.description}
            </span>
          </SettingsRadioItem>
        ))}
      </SettingsRadioGroup>

      <SettingsRadioGroup value={chatFontSize}
        role="radiogroup"
        aria-label="채팅 글자 크기"
        className={styles.fontSizeGroup}
      >
        {CHAT_FONT_SIZE_OPTIONS.map((option) => {
          const pixels = chatFontSizePixels(option.value);
          return (
            <SettingsRadioItem value={option.value}
              key={option.value}
              type="button"
              role="radio"
              aria-checked={chatFontSize === option.value}
              aria-label={`${option.label} ${pixels}px`}
              onClick={() => setChatFontSize(option.value)}
              className={`${optionClass(selectionStyles.optCard, selectionStyles.optAccentText)} ${styles.fontSizeButton}`}
              data-option="chat-font-size"
              data-value={option.value}
              // 단추마다 고를 크기 그대로 보여 준다.
              style={{ fontSize: `${pixels}px` }}
            >
              <span>{option.label}</span>
              <span className={styles.fontSizePixels}>
                {pixels}px
              </span>
            </SettingsRadioItem>
          );
        })}
      </SettingsRadioGroup>

      <div className={styles.fontSample}>
        선택한 글꼴과 크기로 포트폴리오 챗봇의 답변을 표시합니다.
      </div>
    </SettingsSection>
  );
}
