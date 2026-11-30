'use client';

import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { Swiper as SwiperInstance } from 'swiper';

type PinchGuardOptions = {
  /** 잠그고 풀 Swiper들. 없어졌거나 파괴된 인스턴스는 건너뛴다. */
  swipers: () => readonly (SwiperInstance | null)[];
  /** 잠금을 푼 프레임에서 Swiper마다 손 넘김 허용과 원래 슬라이드 복귀를 정한다. */
  restore: (swiper: SwiperInstance) => void;
  /** 두 번째 손가락이 닿아 잠근 직후에 부른다. */
  onLock?: () => void;
  /** 모든 손가락을 뗀 직후(잠금 해제 프레임 전)에 부른다. 바깥 클릭 막기 시각을 남길 때 쓴다. */
  onRelease?: () => void;
  /** 이 요소에서 시작한 포인터는 세지 않는다(사진 확대 부품처럼 스스로 핀치를 처리하는 곳). */
  ignoreTarget?: (target: Element) => boolean;
};

/**
 * 두 손가락 핀치 확대 중에는 Swiper 넘김을 잠근다. 두 손가락 제스처는 브라우저·확대 부품에 맡기고,
 * 손을 모두 떼면 Swiper의 document pointerup 처리가 끝난 다음 프레임에 잠금을 풀고 원래 슬라이드로 되돌린다.
 * 잠금은 Swiper의 공개 이동 잠금(allowTouchMove·allowSlideNext·allowSlidePrev)만 쓴다.
 */
export function useSwiperPinchGuard({ swipers, restore, onLock, onRelease, ignoreTarget }: PinchGuardOptions) {
  const touchPointers = useRef(new Set<number>());
  const locked = useRef(false);
  const unlockFrame = useRef<number | null>(null);

  const cancelUnlock = useCallback(() => {
    if (unlockFrame.current === null) return;
    window.cancelAnimationFrame(unlockFrame.current);
    unlockFrame.current = null;
  }, []);

  useEffect(() => cancelUnlock, [cancelUnlock]);

  const liveSwipers = () => swipers()
    .filter((swiper): swiper is SwiperInstance => Boolean(swiper && !swiper.destroyed));
  const ignored = (event: ReactPointerEvent) => event.pointerType !== 'touch'
    || Boolean(ignoreTarget && event.target instanceof Element && ignoreTarget(event.target));

  const onPointerDownCapture = (event: ReactPointerEvent<HTMLElement>) => {
    if (ignored(event)) return;
    touchPointers.current.add(event.pointerId);
    if (touchPointers.current.size < 2) return;
    cancelUnlock();
    locked.current = true;
    onLock?.();
    // 이미 시작된 스와이프도 핀치가 끝날 때 다른 슬라이드로 넘어가지 않게 한다.
    liveSwipers().forEach((swiper) => {
      swiper.allowTouchMove = false;
      swiper.allowSlideNext = false;
      swiper.allowSlidePrev = false;
    });
  };

  const onPointerEndCapture = (event: ReactPointerEvent<HTMLElement>) => {
    if (ignored(event)) return;
    touchPointers.current.delete(event.pointerId);
    if (!locked.current || touchPointers.current.size > 0) return;
    onRelease?.();
    cancelUnlock();
    unlockFrame.current = window.requestAnimationFrame(() => {
      unlockFrame.current = null;
      liveSwipers().forEach((swiper) => {
        swiper.allowSlideNext = true;
        swiper.allowSlidePrev = true;
        restore(swiper);
      });
      locked.current = false;
    });
  };

  /** 보기를 닫을 때처럼 진행 중인 제스처를 버린다. Swiper 잠금 상태는 부르는 쪽이 정한다. */
  const reset = useCallback(() => {
    touchPointers.current.clear();
    locked.current = false;
    cancelUnlock();
  }, [cancelUnlock]);

  return {
    /** 지금 핀치로 넘김을 잠갔는지. */
    isLocked: () => locked.current,
    reset,
    handlers: {
      onPointerDownCapture,
      onPointerUpCapture: onPointerEndCapture,
      onPointerCancelCapture: onPointerEndCapture,
    },
  };
}
