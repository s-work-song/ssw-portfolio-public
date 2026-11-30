"use client";

import { useCallback, useMemo } from "react";
import {
  useIsomorphicLayoutEffect,
  useTheme,
} from "../../settings/state/ThemeContext";
import { chatSettingsDataset } from "../../settings/state/settingsDataset";
import { useReducedMotion } from "../../settings/state/useReducedMotion";
import { resetSeasonSettings } from "../../seasonal/SeasonController";
import {
  useActiveSeason,
  useSeasonSnow,
  useSeasonSnowAmount,
  useSeasonSnowBehindCards,
  useSeasonThemePreference,
  useSeasonWeather,
} from "../../seasonal/useSeasonSettings";
import { resetBgmPreferences } from "../../bgm/bgmPlayer";
import {
  CHAT_ANIMATIONS,
  CHAT_ANIMATION_STORAGE_KEY,
  CHAT_STREAM_ANIMATIONS,
  DEFAULT_CHAT_ANIMATION,
  DEFAULT_CHAT_STREAM_ANIMATION,
  STREAMING_STORAGE_KEY,
  STREAM_ANIMATION_STORAGE_KEY,
} from "../constants";
import type { ChatAnimation, ChatStreamAnimation, ChatUiSettings } from "../types";
import { usePersistedChoice } from "./usePersistedChoice";

/** 스트리밍 사용 여부는 저장소에 문자열로 남긴다. */
const STREAMING_CHOICES = ["true", "false"] as const;

/**
 * 채팅 설정(스트리밍·패널 연출·응답 텍스트 연출)의 저장과, 도구·설정 선택지가 읽는 지금 화면
 * 설정을 쥔다. ChatProvider가 이 값을 설정 컨텍스트에 싣는다.
 *
 * 세 설정은 모두 usePersistedChoice로 첫 페인트 전에 복원하고, 복원 직후 같은 값을 문서 루트의
 * data 속성으로 내보낸다(설정 화면의 "선택됨" 표시가 이 속성을 본다). 복원 이펙트들이 이 내보내기
 * 이펙트보다 먼저 선언돼야 해서 순서를 바꾸지 않는다.
 */
export function useChatSettingsState() {
  const { mode, accent, chatLayout, chatFont, chatFontSize, resetTheme } = useTheme();
  const seasonTheme = useSeasonThemePreference();
  const activeSeason = useActiveSeason();
  const seasonSnow = useSeasonSnow();
  const seasonPetals = useSeasonWeather("petals");
  const seasonRain = useSeasonWeather("rain");
  const seasonLeaves = useSeasonWeather("leaves");
  const seasonEffectAmount = useSeasonSnowAmount();
  const seasonBehindCards = useSeasonSnowBehindCards();

  const [streamingChoice, setStreamingChoice] = usePersistedChoice(
    STREAMING_STORAGE_KEY, STREAMING_CHOICES, "true",
  );
  const [chatAnimation, setChatAnimation] = usePersistedChoice<ChatAnimation>(
    CHAT_ANIMATION_STORAGE_KEY, CHAT_ANIMATIONS, DEFAULT_CHAT_ANIMATION,
  );
  /** 이 setter는 도구 실행 경로로도 불린다. 허용 목록 밖 값은 무시한다. */
  const [streamAnimation, setStreamAnimation] = usePersistedChoice<ChatStreamAnimation>(
    STREAM_ANIMATION_STORAGE_KEY, CHAT_STREAM_ANIMATIONS, DEFAULT_CHAT_STREAM_ANIMATION,
  );
  const streamingEnabled = streamingChoice === "true";

  /** 스트리밍 사용 여부를 바꾸고 저장소에 남긴다. */
  const setStreamingEnabled = useCallback(
    (enabled: boolean) => setStreamingChoice(enabled ? "true" : "false"),
    [setStreamingChoice],
  );

  // 채팅 설정을 문서 루트의 data 속성으로 내보낸다. 설정 화면의 "선택됨"
  // 표시를 그리는 CSS가 이 속성을 본다. <head>의 부트 스크립트가 하이드레이션
  // 전에 같은 키·같은 값을 이미 심어 두므로, 여기서 덮어써도 화면은 그대로다.
  // 첫 페인트 전에 끝나야 해서 레이아웃 이펙트를 쓴다.
  useIsomorphicLayoutEffect(() => {
    Object.assign(
      document.documentElement.dataset,
      chatSettingsDataset({
        streamingEnabled,
        streamAnimation,
        chatAnimation,
      }),
    );
  }, [chatAnimation, streamAnimation, streamingEnabled]);

  /**
   * 모션 정책이 꺼져 있거나 시스템이 모션 줄이기를 요구하면 연출을 생략한다.
   * 설정 화면의 모션 판정과 같은 규칙을 쓰고, 두 애니메이션 설정이 함께 따른다.
   */
  const motionSuppressed = useReducedMotion();

  /** 패널 연출. 모바일 구간은 기존 동작을 유지하므로 이 값을 보지 않는다. */
  const effectiveChatAnimation = useMemo<ChatAnimation>(
    () => (motionSuppressed ? "none" : chatAnimation),
    [chatAnimation, motionSuppressed],
  );

  /** 응답 텍스트 연출. 텍스트 수준이라 모바일에서도 그대로 적용된다. */
  const effectiveStreamAnimation = useMemo<ChatStreamAnimation>(
    () => (motionSuppressed ? "none" : streamAnimation),
    [motionSuppressed, streamAnimation],
  );

  /** 지금 화면 설정이다. 도구가 읽는 ref와 설정 선택지의 현재 값 표시가 같은 값을 쓴다. */
  const uiSettings = useMemo<ChatUiSettings>(() => ({
    theme: mode, accent, chatLayout, chatFont, chatFontSize, streamAnimation,
    seasonTheme,
    activeSeason,
    seasonSnow: seasonSnow ? "on" : "off",
    seasonPetals: seasonPetals ? "on" : "off",
    seasonRain: seasonRain ? "on" : "off",
    seasonLeaves: seasonLeaves ? "on" : "off",
    seasonEffectAmount,
    seasonEffectLayer: seasonBehindCards ? "behind" : "front",
  }), [
    accent, chatFont, chatFontSize, chatLayout, mode, streamAnimation,
    seasonTheme, activeSeason, seasonSnow, seasonPetals, seasonRain, seasonLeaves, seasonEffectAmount, seasonBehindCards,
  ]);

  /**
   * 이 브라우저에 저장한 사이트 설정을 모두 기본값으로 되돌린다.
   * 설정 화면의 "설정 초기화" 버튼과 reset_portfolio_settings 도구가 이 함수 하나를 쓴다.
   * 저장하는 설정을 새로 더하면 그 설정을 쥔 모듈의 초기화도 여기에 함께 부른다.
   * - 테마·포인트 색상·모션·전환·플로팅 버튼·채팅 배치·글꼴·패널 너비·글로우: ThemeContext
   * - 응답 스트리밍·채팅창·응답 텍스트 연출: 이 훅
   * - 시즌 테마·계절 효과(효과별 켜기·끄기, 양, 카드 뒤 숨기기): SeasonController
   * - 배경음악 음량·판: bgmPlayer(재생 여부는 저장하지 않으므로 건드리지 않는다)
   */
  const resetAllSettings = useCallback(() => {
    resetTheme();
    setStreamingEnabled(true);
    setChatAnimation(DEFAULT_CHAT_ANIMATION);
    setStreamAnimation(DEFAULT_CHAT_STREAM_ANIMATION);
    resetSeasonSettings();
    resetBgmPreferences();
  }, [resetTheme, setChatAnimation, setStreamAnimation, setStreamingEnabled]);

  return {
    streamingEnabled,
    chatAnimation,
    effectiveChatAnimation,
    streamAnimation,
    effectiveStreamAnimation,
    uiSettings,
    motionSuppressed,
    setStreamingEnabled,
    setChatAnimation,
    setStreamAnimation,
    resetAllSettings,
  };
}
