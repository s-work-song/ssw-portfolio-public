/**
 * 배경음악(BGM) 재생 위치 막대의 계산이다. 시간 표시와 키보드 이동만 다루고 오디오는 만지지 않는다
 * (재생기는 bgmPlayer, 화면은 ui/BgmSeekBar). 샘플 사이트 캐럴 재생기의 재생 위치 막대와 같은 키를 쓴다.
 */

/** 지금 곡의 재생 위치다. 길이를 아직 모르면(곡을 틀기 전·불러오는 중) duration이 null이다. */
export interface BgmPosition {
  /** 지금 자리(초)다. */
  readonly current: number;
  /** 곡 길이(초)다. */
  readonly duration: number | null;
}

export const BGM_EMPTY_POSITION: BgmPosition = { current: 0, duration: null };

/** 끝까지 옮기면 곡이 바로 끝나 버리지 않게 끝에서 이만큼 앞에 멈춘다. */
const END_GUARD_S = 0.25;
const ARROW_STEP_S = 5;
const PAGE_STEP_S = 30;

/** 옮길 자리를 곡 안(0 ~ 끝 바로 앞)으로 맞춘다. */
export function clampBgmSeek(seconds: number, duration: number): number {
  const end = Math.max(0, duration - END_GUARD_S);
  if (!Number.isFinite(seconds)) return 0;
  return Math.min(end, Math.max(0, seconds));
}

/**
 * 재생 위치 막대에서 누른 키가 옮길 자리(초)다. ←↓는 뒤로, →↑는 앞으로 조금, PageDown·PageUp은 크게,
 * Home은 처음, End는 끝 바로 앞이다. 막대가 다루지 않는 키거나 길이를 모르면 null이다.
 */
export function bgmSeekTargetForKey(key: string, current: number, duration: number | null): number | null {
  if (duration === null || !(duration > 0)) return null;
  const steps: Record<string, number> = {
    ArrowLeft: -ARROW_STEP_S,
    ArrowDown: -ARROW_STEP_S,
    ArrowRight: ARROW_STEP_S,
    ArrowUp: ARROW_STEP_S,
    PageDown: -PAGE_STEP_S,
    PageUp: PAGE_STEP_S,
  };
  if (key in steps) return clampBgmSeek(current + steps[key], duration);
  if (key === 'Home') return 0;
  if (key === 'End') return clampBgmSeek(duration, duration);
  return null;
}

function wholeSeconds(seconds: number): number {
  return Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
}

/** 화면에 보이는 시간(분:초)이다. */
export function formatBgmTime(seconds: number): string {
  const total = wholeSeconds(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** 화면 읽기 프로그램이 읽는 시간(○분 ○초)이다. */
export function spokenBgmTime(seconds: number): string {
  const total = wholeSeconds(seconds);
  const minutes = Math.floor(total / 60);
  return minutes ? `${minutes}분 ${total % 60}초` : `${total % 60}초`;
}
