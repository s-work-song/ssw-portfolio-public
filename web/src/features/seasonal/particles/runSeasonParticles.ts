import { createParticleFrameLoop, observeWindowSize } from '@/features/seasonal/particles/particleFrameLoop';
import { buildPreviewSprites, particlePreviewCount, particlePreviewRadius, particlePreviewTiming, seasonParticleCount, seasonParticleTiming, spawnPreviewParticle, type ParticlePreviewId, type PreviewParticle } from '../seasonParticleProfiles';

/** 요소 안의 견본과 전체 화면이 같은 입자 모양·수명·앞뒤 전환을 쓴다. */
export function runSeasonParticles(stage: HTMLElement, frontCanvas: HTMLCanvasElement | null, backCanvas: HTMLCanvasElement | null,
  effect: ParticlePreviewId, scope: 'container' | 'viewport' = 'container') {
  const viewport = scope === 'viewport';
  let playing = false;
  let amount: unknown;

  const loop = createParticleFrameLoop<PreviewParticle>(frontCanvas, backCanvas, {
    timing: viewport ? seasonParticleTiming(effect) : particlePreviewTiming(effect),
    measure: () => (viewport
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: stage.clientWidth, height: stage.clientHeight }),
    observeSize: viewport ? observeWindowSize : (onResize) => {
      const observer = new ResizeObserver(onResize);
      observer.observe(stage);
      return () => observer.disconnect();
    },
    targetCount: (width, height, behind) => {
      if (!playing || width <= 0 || height <= 0) return 0;
      return viewport ? seasonParticleCount(effect, width, height, amount, behind) : particlePreviewCount(effect, width, height, behind);
    },
    spawn: (width, plane) => spawnPreviewParticle(effect, width, plane),
    radius: (item) => particlePreviewRadius(effect, item.size),
    buildSprites: (ratio) => buildPreviewSprites(effect, getComputedStyle(stage), ratio),
    move: (item, seconds, width, radius) => {
      item.x += item.drift * seconds;
      if (item.x > width + radius) item.x = -radius;
    },
    // 전체 화면 입자는 눈과 같이 페이지에 붙어 있는 것처럼 스크롤 반대로 옮긴다.
    followPageScroll: viewport,
  });
  if (!loop) return null;

  return {
    update(show: boolean, behind: boolean, nextAmount?: unknown) {
      playing = show;
      amount = nextAmount;
      loop.update(behind);
    },
    destroy: loop.destroy,
  };
}
