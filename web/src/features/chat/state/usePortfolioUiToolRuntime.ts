"use client";

import { useCallback, useEffect, useRef } from "react";
import { useTheme } from "../../settings/state/ThemeContext";
import {
  setSeasonSnow,
  setSeasonSnowAmount,
  setSeasonSnowBehindCards,
  setSeasonThemePreference,
  setSeasonWeather,
} from "../../seasonal/SeasonController";
import {
  executePortfolioUiTool as runPortfolioUiTool,
  type PortfolioUiToolExecutor,
  type PortfolioUiToolRuntime,
} from "../../portfolio-tools/portfolioUiToolExecutor";
import type { ChatStreamAnimation, ChatUiSettings } from "../types";
import type { ChatSharedRefs } from "./useChatSharedRefs";

interface UsePortfolioUiToolRuntimeOptions {
  shared: ChatSharedRefs;
  uiSettings: ChatUiSettings;
  setStreamAnimation: (animation: ChatStreamAnimation) => void;
  resetAllSettings: () => void;
}

/**
 * 챗봇과 WebMCP가 함께 쓰는 UI 도구 실행 진입점을 만든다.
 *
 * 도구 실행에 필요한 setter 묶음은 ref에 갈아 끼우고 실행기는 그 ref에서 꺼내 쓴다. 그래서
 * 실행기의 아이덴티티가 테마·설정 변경마다 흔들리지 않아, 이를 의존성으로 삼는 WebMCP 도구
 * 등록이 다시 일어나지 않는다. 패널을 열지 않아도 동작한다(Provider가 늘 마운트돼 있다).
 * 설정 도구가 "요청값 = 실제값"을 확인할 때 읽는 최신 UI 설정(uiSettingsRef)도 여기서 비춘다.
 */
export function usePortfolioUiToolRuntime({
  shared, uiSettings, setStreamAnimation, resetAllSettings,
}: UsePortfolioUiToolRuntimeOptions) {
  const { setMode, setAccent, setChatLayout, setChatFont, setChatFontSize } = useTheme();
  const uiSettingsRef = useRef<ChatUiSettings | null>(null);
  const runtimeRef = useRef<PortfolioUiToolRuntime | null>(null);
  const { navigateRouteRef } = shared;

  useEffect(() => {
    uiSettingsRef.current = uiSettings;
    runtimeRef.current = {
      getSettings: () => uiSettings,
      setMode,
      setAccent,
      setChatLayout,
      setChatFont,
      setChatFontSize,
      setStreamAnimation,
      setSeasonTheme: setSeasonThemePreference,
      setSeasonEffect: (effect, enabled) => {
        if (effect === "snow") setSeasonSnow(enabled);
        else setSeasonWeather(effect, enabled);
      },
      setSeasonEffectAmount: setSeasonSnowAmount,
      setSeasonEffectsBehindCards: setSeasonSnowBehindCards,
      resetSettings: () => resetAllSettings(),
      navigateRoute: (route, options) => navigateRouteRef.current(route, options),
    };
  }, [
    navigateRouteRef,
    resetAllSettings,
    setAccent,
    setChatFont,
    setChatFontSize,
    setChatLayout,
    setMode,
    setStreamAnimation,
    uiSettings,
  ]);

  /** 런타임이 아직 준비되지 않았으면(첫 effect 전) 오류를 던진다. */
  const executePortfolioUiTool = useCallback<PortfolioUiToolExecutor>(
    (command) => {
      const runtime = runtimeRef.current;
      if (!runtime) {
        throw new Error('포트폴리오 UI 도구 실행기를 사용할 수 없습니다.');
      }
      return runPortfolioUiTool(command, runtime);
    },
    [],
  );

  return { executePortfolioUiTool, uiSettingsRef };
}
