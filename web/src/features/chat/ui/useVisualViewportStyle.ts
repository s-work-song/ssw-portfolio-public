"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";

/** 모바일 키보드 대응에 쓰는 visualViewport 측정값이다. */
interface VisualViewportMetrics {
  top: number;
  left: number;
  width: number;
  height: number;
  exitDistance: number;
}

/** 측정값을 CSS 커스텀 속성으로 넘길 때 쓰는 스타일 타입이다. */
type VisualViewportStyle = CSSProperties &
  Record<
    | "--chat-vv-top"
    | "--chat-vv-left"
    | "--chat-vv-width"
    | "--chat-vv-height"
    | "--chat-exit-distance",
    string
  >;

/**
 * 모바일 키보드가 화면을 줄여도 패널이 제자리에 있도록 CSS 변수를 만든다.
 *
 * visualViewport의 위치·크기를 rAF로 모아 읽어 잦은 이벤트에도 한 프레임에
 * 한 번만 반영한다. 값이 그대로면 같은 객체를 유지해 불필요한 리렌더를 막는다.
 * 퇴장 거리(--chat-exit-distance)는 한 번 커지면 줄이지 않는다. 키보드가
 * 접히는 도중 값이 작아지면 패널이 화면 밖으로 다 나가지 못하기 때문이다.
 *
 * `enabled`가 false면 아무것도 구독하지 않고 undefined를 돌려준다.
 */
export function useVisualViewportStyle(
  enabled: boolean,
): VisualViewportStyle | undefined {
  const [metrics, setMetrics] = useState<VisualViewportMetrics | null>(null);

  useEffect(() => {
    if (!enabled) return;

    let animationFrame = 0;
    let settleTimer = 0;
    const update = () => {
      const viewport = window.visualViewport;
      const top = Math.max(0, viewport?.offsetTop ?? 0);
      const left = Math.max(0, viewport?.offsetLeft ?? 0);
      const width = Math.max(1, viewport?.width ?? window.innerWidth);
      const height = Math.max(1, viewport?.height ?? window.innerHeight);
      const requiredExitDistance =
        Math.max(
          height + top,
          window.innerHeight,
          document.documentElement.clientHeight,
          window.screen?.height ?? 0,
        ) + 96;

      setMetrics((current) => {
        const next = {
          top,
          left,
          width,
          height,
          exitDistance: Math.max(
            current?.exitDistance ?? 0,
            requiredExitDistance,
          ),
        };
        return current &&
          current.top === next.top &&
          current.left === next.left &&
          current.width === next.width &&
          current.height === next.height &&
          current.exitDistance === next.exitDistance
          ? current
          : next;
      });
    };
    const scheduleUpdate = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(update);
    };
    const updateAfterKeyboardTransition = () => {
      scheduleUpdate();
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(scheduleUpdate, 180);
    };

    scheduleUpdate();
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", scheduleUpdate);
    viewport?.addEventListener("scroll", scheduleUpdate);
    window.addEventListener("resize", scheduleUpdate);
    window.addEventListener("orientationchange", updateAfterKeyboardTransition);
    document.addEventListener("focusin", updateAfterKeyboardTransition);
    document.addEventListener("focusout", updateAfterKeyboardTransition);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.clearTimeout(settleTimer);
      viewport?.removeEventListener("resize", scheduleUpdate);
      viewport?.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener(
        "orientationchange",
        updateAfterKeyboardTransition,
      );
      document.removeEventListener("focusin", updateAfterKeyboardTransition);
      document.removeEventListener("focusout", updateAfterKeyboardTransition);
    };
  }, [enabled]);

  return useMemo(() => {
    if (!enabled || !metrics) return undefined;
    return {
      "--chat-vv-top": `${metrics.top}px`,
      "--chat-vv-left": `${metrics.left}px`,
      "--chat-vv-width": `${metrics.width}px`,
      "--chat-vv-height": `${metrics.height}px`,
      "--chat-exit-distance": `${metrics.exitDistance}px`,
    };
  }, [enabled, metrics]);
}
