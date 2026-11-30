"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useChatActions } from "../state/ChatContext";
import type { ActionId, ChatAvailability } from "../types";

/**
 * 지금 보고 있는 화면이 빠른 시작 목적지 중 하나인지 알아낸다.
 *
 * 이미 도착한 곳으로 다시 가라는 버튼을 숨기는 데 쓴다. 경로와 앵커가 둘 다
 * 맞을 때만 인정하고, 아니면 null이다.
 */
function quickDestinationFromLocation(
  pathname: string,
  hash: string,
): ActionId | null {
  const normalizedPath = pathname.replace(/\/+$/u, "") || "/";
  const anchor = hash.replace(/^#/u, "");
  if (
    normalizedPath.endsWith("/about-me") &&
    anchor === "featured-projects"
  ) {
    return "project_overview";
  }
  if (
    normalizedPath.endsWith("/about-me/research") &&
    anchor === "research-optimization-overview"
  ) {
    return "research_optimization";
  }
  return null;
}

/**
 * 지금 위치한 빠른 시작 목적지다. 답변의 이동 버튼 중 이미 도착한 곳은 숨긴다.
 * 경로와 해시로 계속 맞추고, 해시만 바뀌는 이동은 라우터가 알려 주지 않아 hashchange도 듣는다.
 * 빠른 시작·이동 버튼을 누르면 setter로 먼저 바꿔 둔다.
 */
export function useQuickDestination(pathname: string) {
  const [activeQuickDestination, setActiveQuickDestination] =
    useState<ActionId | null>(null);

  useEffect(() => {
    const syncQuickDestination = () => {
      setActiveQuickDestination(
        quickDestinationFromLocation(pathname, window.location.hash),
      );
    };
    syncQuickDestination();
    window.addEventListener("hashchange", syncQuickDestination);
    return () =>
      window.removeEventListener("hashchange", syncQuickDestination);
  }, [pathname]);

  return [activeQuickDestination, setActiveQuickDestination] as const;
}

interface UseGuidedTourControlsOptions {
  isOpen: boolean;
  isMobile: boolean;
  availability: ChatAvailability;
  setActiveQuickDestination: (destination: ActionId | null) => void;
}

/**
 * 둘러보기 카드(패널 안·밖)와 온보딩·초대 카드가 쓰는 조작이다.
 *
 * 모바일에서 패널이 열려 있으면 단계 전환 전에 먼저 닫는다. 전체 화면을 덮은 패널 뒤에서
 * 페이지가 바뀌면 사용자가 이동 자체를 보지 못하기 때문이다. PC에서는 패널과 카드가 함께
 * 보이므로 그대로 전환한다.
 */
export function useGuidedTourControls({
  isOpen, isMobile, availability, setActiveQuickDestination,
}: UseGuidedTourControlsOptions) {
  const {
    open,
    close,
    navigateAction,
    showSettingsWebMcpGuide,
    startGuidedTour,
    advanceGuidedTour,
    previousGuidedTourStep,
    skipGuidedTourInteraction,
    stopGuidedTour,
  } = useChatActions();

  /** 둘러보기 단계 전환을 실행한다. */
  const runTourTransition = useCallback(
    (transition: () => void) => {
      if (!isOpen) {
        transition();
        return;
      }
      if (!isMobile) {
        transition();
        return;
      }
      close();
      transition();
    },
    [close, isMobile, isOpen],
  );

  /** 초대 카드에서 둘러보기를 시작한다. 온라인인 PC에서만 채팅도 함께 연다. */
  const startFromInvite = useCallback(() => {
    startGuidedTour();
    if (!isMobile && availability === "online") open();
  }, [availability, isMobile, open, startGuidedTour]);

  /** 온보딩·연결 상태 안내에서 둘러보기를 시작한다. */
  const startFromChat = useCallback(() => {
    if (availability !== "online") close();
    runTourTransition(startGuidedTour);
  }, [availability, close, runTourTransition, startGuidedTour]);

  /**
   * 둘러보기를 마치고 설정 페이지로 옮긴 뒤 설정·WebMCP 안내를 보여 준다.
   * 설정은 둘러보기 단계가 아니라 원하는 사람만 들어가는 마무리 선택지다.
   * 안내를 읽는 것이 목적이라 입력창에 포커스를 주지 않고 연다. 오프라인이면 패널이
   * 안내 대신 연결 상태만 보여 주므로 패널은 열지 않고 설정 페이지로만 옮긴다.
   */
  const showSettingsGuideAfterTour = useCallback(() => {
    setActiveQuickDestination(null);
    stopGuidedTour();
    navigateAction("settings_overview");
    showSettingsWebMcpGuide();
    if (availability === "online") open({ focusInput: false });
  }, [availability, navigateAction, open, setActiveQuickDestination, showSettingsWebMcpGuide, stopGuidedTour]);

  /** 온보딩에서 설정·WebMCP 안내를 바로 보여 준다. */
  const showSettingsGuideFromOnboarding = useCallback(() => {
    setActiveQuickDestination(null);
    showSettingsWebMcpGuide();
  }, [setActiveQuickDestination, showSettingsWebMcpGuide]);

  /** 둘러보기 카드의 질문하기 버튼으로 채팅을 열고 닫는다. */
  const toggleChat = useCallback(() => {
    if (isOpen) close();
    else open();
  }, [close, isOpen, open]);

  /** 둘러보기를 처음부터 다시 시작한다. */
  const restart = useCallback(() => {
    runTourTransition(startGuidedTour);
  }, [runTourTransition, startGuidedTour]);

  /** 둘러보기의 다음 장소로 넘어간다. */
  const next = useCallback(() => {
    runTourTransition(advanceGuidedTour);
  }, [advanceGuidedTour, runTourTransition]);

  /** 둘러보기의 이전 장소로 돌아간다. */
  const previous = useCallback(() => {
    runTourTransition(previousGuidedTourStep);
  }, [previousGuidedTourStep, runTourTransition]);

  /** 질문 체험을 건너뛰고 다음 장소로 넘어간다. */
  const skipInteraction = useCallback(() => {
    runTourTransition(skipGuidedTourInteraction);
  }, [runTourTransition, skipGuidedTourInteraction]);

  return useMemo(() => ({
    startFromInvite,
    startFromChat,
    showSettingsGuideAfterTour,
    showSettingsGuideFromOnboarding,
    toggleChat,
    restart,
    next,
    previous,
    skipInteraction,
  }), [
    next, previous, restart, showSettingsGuideAfterTour, showSettingsGuideFromOnboarding, skipInteraction,
    startFromChat, startFromInvite, toggleChat,
  ]);
}

export type GuidedTourControls = ReturnType<typeof useGuidedTourControls>;
