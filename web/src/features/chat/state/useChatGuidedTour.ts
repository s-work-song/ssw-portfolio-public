"use client";

import { useEffect } from "react";
import { useGuidedTour } from "../onboarding/useGuidedTour";
import type { ActionId, ChatAvailability } from "../types";

interface UseChatGuidedTourOptions {
  pathname: string;
  availability: ChatAvailability;
  /** 둘러보기 단계의 이동이다. 모바일에서도 패널을 닫는 우회 없이 곧바로 간다. */
  navigateGuidedTourAction: (id: ActionId) => void;
  /** 남은 도착 강조를 거두고 강조돼 있던 요소를 돌려준다(화면 이동 훅). */
  clearActionTargetHighlight: () => HTMLElement | null;
}

/**
 * 둘러보기 상태(useGuidedTour)를 Provider에 붙이고, 둘러보기가 끝나거나 멈추면 남은 강조와
 * 포커스를 거둔다. 강조된 요소에 포커스가 남으면 투어가 끝난 뒤에도 화면이 붙잡힌 것처럼 보인다.
 */
export function useChatGuidedTour({
  pathname, availability, navigateGuidedTourAction, clearActionTargetHighlight,
}: UseChatGuidedTourOptions) {
  const tour = useGuidedTour({
    pathname,
    availability,
    navigateAction: navigateGuidedTourAction,
  });
  const status = tour.state.status;

  useEffect(() => {
    if (status === "active") return;

    const highlightedTarget = clearActionTargetHighlight();
    document
      .querySelectorAll<HTMLElement>('[data-guided-tour-active="true"]')
      .forEach((target) =>
        target.removeAttribute("data-guided-tour-active"),
      );

    const activeElement = document.activeElement;
    if (
      activeElement instanceof HTMLElement &&
      (activeElement === highlightedTarget ||
        activeElement.hasAttribute("data-guided-tour-target"))
    ) {
      activeElement.blur();
    }
  }, [clearActionTargetHighlight, status]);

  return tour;
}
