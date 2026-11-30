import { createParticleDensityTransition, type ParticleDensityTiming } from './particleDensityTransition';
import { advanceParticleFrontShare, changeParticlePlane, splitParticleAlpha, type ParticlePlane } from './particlePlaneTransition';
import { createParticleSurface, paintParticleSprite, prepareParticleSurface } from './ParticleCanvases';
import { shiftParticleY, trackParticleScroll } from './particleScrollShift';

/** 프레임 루프가 움직이고 그리는 입자 한 개다. 눈송이와 낙엽·벚꽃·비가 같은 모양을 쓴다. */
export interface LoopParticle {
  x: number;
  y: number;
  size: number;
  speed: number;
  sway: number;
  phase: number;
  angle: number;
  spin: number;
  alpha: number;
  visibility: number;
  plane: ParticlePlane;
  frontShare: number;
}

/** 효과마다 다른 것만 받는다. 프레임·수명·앞뒤 캔버스 정리는 루프가 맡는다. */
export type ParticleFrameLoopOptions<T extends LoopParticle> = {
  /** 밀도 단계의 시작·증가·페이드 시간. */
  timing: ParticleDensityTiming;
  /** 그릴 범위의 CSS 픽셀 크기(전체 화면은 창, 견본은 상자). */
  measure: () => { width: number; height: number };
  /** 그릴 범위가 바뀌면 onResize를 부르도록 구독하고 해제 함수를 돌려준다. */
  observeSize: (onResize: () => void) => () => void;
  /** 지금 내려야 할 입자 수. 카드 뒤에 숨기면 behind가 참이다. */
  targetCount: (width: number, height: number, behind: boolean) => number;
  spawn: (width: number, plane: ParticlePlane) => T;
  radius: (particle: T) => number;
  /** 입자 크기 순서대로 스프라이트를 만든다. 크기·테마가 바뀔 때마다 다시 부른다. */
  buildSprites: (ratio: number) => HTMLCanvasElement[];
  /** 가로 바람처럼 효과에만 있는 움직임. */
  move?: (particle: T, seconds: number, width: number, radius: number) => void;
  /** 전체 화면 입자는 페이지에 붙어 있는 것처럼 스크롤 반대로 옮긴다. 견본 상자는 요소와 함께 움직이므로 끈다. */
  followPageScroll: boolean;
};

export type ParticleFrameLoop = {
  /** 앞뒤 층을 맞추고 목표 수를 다시 읽어 필요하면 다음 프레임을 예약한다. */
  update(behind: boolean): void;
  destroy(): void;
};

/** 앞뒤 두 캔버스에 입자를 그리는 프레임 루프다. 입자가 다 사라지면 프레임을 더 요청하지 않는다. */
export function createParticleFrameLoop<T extends LoopParticle>(frontCanvas: HTMLCanvasElement | null,
  backCanvas: HTMLCanvasElement | null, options: ParticleFrameLoopOptions<T>): ParticleFrameLoop | null {
  const front = createParticleSurface(frontCanvas);
  const back = createParticleSurface(backCanvas);
  if (!front || !back) return null;

  const surfaces = { front, back };
  const particles: T[] = [];
  const density = createParticleDensityTransition(0, options.timing);
  let plane: ParticlePlane = 'front';
  let width = 0;
  let height = 0;
  let ratio = 1;
  let frame: number | null = null;
  let last: number | null = null;
  let sprites: HTMLCanvasElement[] = [];

  const rebuildSprites = () => { sprites = options.buildSprites(ratio); };

  function schedule() {
    if (frame === null && density.hasWork(particles.length)) frame = requestAnimationFrame(draw);
  }

  function refreshTarget() {
    density.setTarget(options.targetCount(width, height, plane === 'back'), particles.length, height);
    schedule();
  }

  function resize() {
    ({ width, height } = options.measure());
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    rebuildSprites();
    refreshTarget();
  }

  function draw(now: number) {
    frame = null;
    // 탭을 오래 가렸다 돌아오면 큰 한 걸음으로 튀지 않게 자른다.
    const dt = last === null ? 0 : Math.min((now - last) / 1000, 0.05);
    last = now;
    density.step(particles, dt, () => options.spawn(width, plane));
    const shift = scroll ? scroll.take() : 0;
    const pixelsWide = Math.round(width * ratio);
    const pixelsHigh = Math.round(height * ratio);
    prepareParticleSurface(surfaces.front, particles.some((item) => item.plane === 'front' || item.frontShare > 0), pixelsWide, pixelsHigh);
    prepareParticleSurface(surfaces.back, particles.some((item) => item.plane === 'back'), pixelsWide, pixelsHigh);

    for (let index = 0; index < particles.length; index += 1) {
      const item = particles[index];
      const radius = options.radius(item);
      item.y = shiftParticleY(item.y, shift, radius, height);
      item.y += item.speed * dt;
      options.move?.(item, dt, width, radius);
      item.phase += dt * 0.8;
      item.angle += item.spin * dt;
      if (item.frontShare > 0) item.frontShare = advanceParticleFrontShare(item.frontShare, dt);
      if (item.y - radius > height) {
        if (!density.isRetiring(index)) {
          const replacement = options.spawn(width, plane);
          replacement.visibility = item.visibility;
          particles[index] = replacement;
        }
        continue;
      }
      if (item.visibility === 0 || item.y < -radius) continue;

      const x = item.x + Math.sin(item.phase) * item.sway;
      const cos = Math.cos(item.angle) * ratio;
      const sin = Math.sin(item.angle) * ratio;
      const alpha = item.alpha * item.visibility * item.visibility * (3 - 2 * item.visibility);
      const sprite = sprites[item.size];
      if (item.frontShare > 0) {
        const blend = splitParticleAlpha(alpha, item.frontShare);
        paintParticleSprite(surfaces.front.context, sprite, blend.front, cos, sin, x, item.y, ratio);
        paintParticleSprite(surfaces.back.context, sprite, blend.back, cos, sin, x, item.y, ratio);
      } else {
        paintParticleSprite(surfaces[item.plane].context, sprite, alpha, cos, sin, x, item.y, ratio);
      }
    }

    schedule();
    if (frame === null) last = null;
  }

  resize();
  const scroll = options.followPageScroll ? trackParticleScroll(() => particles.length > 0) : null;
  const stopObservingSize = options.observeSize(resize);
  // 라이트·다크가 바뀌면 색을 다시 읽어 스프라이트를 다시 만든다.
  const themeObserver = new MutationObserver(rebuildSprites);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return {
    update(behind: boolean) {
      if (behind !== (plane === 'back')) plane = changeParticlePlane(behind, particles);
      refreshTarget();
    },
    destroy() {
      if (frame !== null) cancelAnimationFrame(frame);
      scroll?.destroy();
      stopObservingSize();
      themeObserver.disconnect();
      prepareParticleSurface(front, false, 0, 0);
      prepareParticleSurface(back, false, 0, 0);
    },
  };
}

/** 창 크기를 따르는 전체 화면 입자가 쓰는 크기 구독이다. */
export function observeWindowSize(onResize: () => void) {
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}
