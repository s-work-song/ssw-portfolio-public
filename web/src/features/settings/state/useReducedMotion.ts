"use client";

/**
 * React가 다시 그려야 하는 연출에 쓰는 모션 판정 훅이다.
 *
 * 사이트 모션 설정(`useTheme().motion`)과 운영체제의 모션 줄이기 설정을 함께 구독해,
 * 둘 중 하나가 바뀌면 다시 판정한다. 규칙은 `motionPreference`의 `motionReduced` 하나를 쓴다.
 * 서버 렌더에는 미디어쿼리가 없으므로 운영체제 설정은 "줄이지 않음"으로 시작한다.
 */
import { useSyncExternalStore } from "react";
import { useTheme } from "./ThemeContext";
import {
  motionReduced,
  subscribeSystemReducedMotion,
  systemPrefersReducedMotion,
} from "./motionPreference";

const browserSnapshot = () => systemPrefersReducedMotion();
const serverSnapshot = () => false;

/** 지금 연출을 줄여야 하면 true다. */
export function useReducedMotion(): boolean {
  const { motion } = useTheme();
  const systemReduced = useSyncExternalStore(subscribeSystemReducedMotion, browserSnapshot, serverSnapshot);
  return motionReduced(motion, systemReduced);
}
