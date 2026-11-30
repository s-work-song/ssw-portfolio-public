'use client';

import { useSyncExternalStore } from 'react';
import { useTheme } from '@/features/settings/state/ThemeContext';
import {
  subscribeSystemReducedMotion,
  systemPrefersReducedMotion,
} from '@/features/settings/state/motionPreference';
import { mediaSwiperSpeed } from './mediaSwiperPolicy';
import 'swiper/css';
import 'swiper/css/a11y';

const browserSnapshot = () => systemPrefersReducedMotion();
const serverSnapshot = () => false;

/** CSS가 모션을 끌 때 Swiper의 animating 상태도 즉시 완료되도록 합니다. */
export function useMediaSwiperSpeed(): number {
  const { motion } = useTheme();
  const systemReduced = useSyncExternalStore(subscribeSystemReducedMotion, browserSnapshot, serverSnapshot);
  return mediaSwiperSpeed(motion, systemReduced);
}
