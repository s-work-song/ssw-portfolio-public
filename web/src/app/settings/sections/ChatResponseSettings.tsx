"use client";

/**
 * 챗봇 응답 스트리밍·응답 텍스트 애니메이션(실시간 견본 포함)·채팅창 애니메이션 섹션이다.
 * 견본 재생 상태(글자 진행·다시 재생·재생 속도)는 응답 텍스트 애니메이션 섹션 안에만 둔다.
 */
import { useEffect, useState } from "react";
import {
  CHAT_ANIMATION_OPTIONS,
  CHAT_STREAM_ANIMATION_OPTIONS,
  StreamingText,
  useChatActions,
  useChatSettings,
} from "../../../features/chat";
import { SettingsRadioGroup, SettingsRadioItem } from "../../../features/settings/ui/SettingsRadioGroup";
import { SettingsDescription, SettingsHeading, SettingsNote, SettingsSection } from "../../../features/settings/ui/SettingsSection";
import { OptionCard } from "../../../features/settings/ui/OptionCard";
import { SegmentGroup, SegmentItem } from "../../../features/settings/ui/Segmented";
import { Switch, SwitchRow } from "../../../features/settings/ui/Switch";
import { SettingValue, optionClass, selectionStyles } from "./selection";
import styles from "./sections.module.css";

export function ChatStreamingSection() {
  const { streamingEnabled } = useChatSettings();
  const { setStreamingEnabled } = useChatActions();
  return (
    <SettingsSection>
      <SettingsHeading title="챗봇 응답" titleId="chat-response-title" />
      <SettingsDescription id="chat-streaming-description" relaxed>
        응답 스트리밍을 켜면 생성되는 내용을 바로 표시하고, 끄면 완성된 답변을 한 번에 표시합니다.
      </SettingsDescription>
      <SwitchRow
        title="응답 스트리밍"
        description={
          <SettingValue
            option="chat-streaming"
            options={[
              { value: "true", label: "생성되는 내용을 바로 표시" },
              { value: "false", label: "완성 후 한 번에 표시" },
            ]}
          />
        }
      >
        <Switch
          checked={streamingEnabled}
          onToggle={() => setStreamingEnabled(!streamingEnabled)}
          aria-labelledby="chat-response-title"
          aria-describedby="chat-streaming-description"
          className={optionClass(selectionStyles.optSwitch)}
          thumbClassName={selectionStyles.optSwitchThumb}
          data-option="chat-streaming"
          data-value="true"
        />
      </SwitchRow>
    </SettingsSection>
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

type StreamPreviewSpeed =
  (typeof STREAM_PREVIEW_SPEED_OPTIONS)[number]["value"];

export function StreamAnimationSection() {
  const { streamingEnabled, streamAnimation, effectiveStreamAnimation } = useChatSettings();
  const { setStreamAnimation } = useChatActions();

  const [streamPreviewText, setStreamPreviewText] = useState("");
  const [streamPreviewRunning, setStreamPreviewRunning] = useState(false);
  const [streamPreviewCycle, setStreamPreviewCycle] = useState(0);
  const [streamPreviewSpeed, setStreamPreviewSpeed] =
    useState<StreamPreviewSpeed>(1);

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

  return (
    <SettingsSection>
      <SettingsHeading
        title="응답 텍스트 애니메이션"
        titleId="stream-animation-title"
        caption={<SettingValue option="chat-text-animation" options={CHAT_STREAM_ANIMATION_OPTIONS} />}
      />
      <SettingsDescription id="stream-animation-description" relaxed>
        답변이 생성되며 도착하는 글자에 입히는 효과예요. PC와 모바일 모두에 적용됩니다.
      </SettingsDescription>
      <div>
        <SettingsRadioGroup value={streamAnimation}
          role="radiogroup"
          aria-label="응답 텍스트 애니메이션"
          aria-describedby="stream-animation-description"
          className={`${optionClass(selectionStyles.optDim)} ${styles.streamGroup}`}
          data-option="chat-streaming"
          data-value="true"
        >
          {CHAT_STREAM_ANIMATION_OPTIONS.map((option) => (
            <OptionCard value={option.value}
              key={option.value}
              size="md"
              label={option.label}
              description={option.description}
              checked={streamAnimation === option.value}
              onSelect={() => setStreamAnimation(option.value)}
              className={optionClass(selectionStyles.optCard)}
              checkClassName={selectionStyles.optCheck}
              data-option="chat-text-animation"
              data-value={option.value}
            />
          ))}
        </SettingsRadioGroup>
        <div className={styles.streamPreview}>
          <div className={styles.streamPreviewHead}>
            <div>
              <div className={styles.livePreviewLabel}>
                LIVE PREVIEW
              </div>
              <div className={styles.streamStatus}>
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
              className={`hover-reset-btn ${styles.replayButton} ${styles.streamReplay}`}
              aria-label="응답 텍스트 애니메이션 미리보기 다시 재생"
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
            className={styles.speedGroup}
          >
            <span aria-hidden="true" className={styles.speedLabel}>
              재생 속도
            </span>
            {STREAM_PREVIEW_SPEED_OPTIONS.map((option) => (
              <SettingsRadioItem value={String(option.value)}
                key={option.value}
                type="button"
                role="radio"
                aria-checked={streamPreviewSpeed === option.value}
                aria-label={`${option.label} ${option.description}`}
                onClick={() => setStreamPreviewSpeed(option.value)}
                className={styles.speedChip}
                title={option.description}
              >
                {option.label}
              </SettingsRadioItem>
            ))}
          </SettingsRadioGroup>
          <div className={styles.bubbleRow}>
            <span aria-hidden="true" className={styles.bubbleAvatar}>
              챗봇
            </span>
            <div aria-hidden="true" className={styles.bubble}>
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
          <span className={styles.srOnly}>
            미리보기 문장: {STREAM_PREVIEW_TEXT}
          </span>
        </div>
        <SettingsNote>
          {streamingEnabled
            ? "모션을 끄거나 시스템이 모션 줄이기를 요청하면 이 설정과 관계없이 효과 없이 표시됩니다."
            : "응답 스트리밍이 꺼져 있어 지금은 적용되지 않아요. 선택은 그대로 두고 스트리밍을 켜면 다시 재생됩니다."}
        </SettingsNote>
      </div>
    </SettingsSection>
  );
}

export function ChatAnimationSection() {
  const { chatAnimation } = useChatSettings();
  const { setChatAnimation } = useChatActions();
  return (
    <SettingsSection>
      <SettingsHeading
        title="채팅창 애니메이션"
        titleId="chat-animation-title"
        caption={<SettingValue option="chat-panel-animation" options={CHAT_ANIMATION_OPTIONS} />}
      />
      <SettingsDescription id="chat-animation-description" relaxed>
        챗봇 창이 열리고 닫힐 때의 효과예요. PC 화면에만 적용되고, 모바일은 기존 화면 전환을 그대로 씁니다.
      </SettingsDescription>
      <SegmentGroup value={chatAnimation}
        role="radiogroup"
        aria-label="채팅창 애니메이션"
        aria-describedby="chat-animation-description"
      >
        {CHAT_ANIMATION_OPTIONS.map((option) => (
          <SegmentItem value={option.value}
            key={option.value}
            type="button"
            onClick={() => setChatAnimation(option.value)}
            role="radio"
            aria-checked={chatAnimation === option.value}
            className={optionClass(selectionStyles.optSeg)}
            data-option="chat-panel-animation"
            data-value={option.value}
          >
            {option.label}
          </SegmentItem>
        ))}
      </SegmentGroup>
      <SettingsNote>
        모션을 끄거나 시스템이 모션 줄이기를 요청하면 이 설정과 관계없이 효과 없이 표시됩니다.
      </SettingsNote>
    </SettingsSection>
  );
}
