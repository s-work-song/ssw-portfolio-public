/**
 * 사이트 모션 설정(`<html data-motion>`의 system/on/off)으로 연출을 줄일지 정하는 순수 모듈이다.
 *
 * 규칙은 하나다. "항상 끔"(off)이면 줄이고, "항상 켬"(on, 기본값)이면 운영체제 설정과
 * 관계없이 움직인다. 그 밖의 값(system, 아직 심기지 않은 값)은 운영체제의 모션 줄이기를 따른다.
 * 사이트 설정이 운영체제 설정보다 앞선다는 점이 핵심이라, 곳마다 미디어쿼리를 직접
 * 읽지 않고 이 모듈을 지난다.
 *
 * React 상태로 다시 그려야 하는 곳은 `useReducedMotion` 훅을, 클릭·타이머처럼 그 순간에
 * 한 번 판정하면 되는 곳은 `shouldReduceMotion`을 쓴다.
 */

/** 운영체제의 모션 줄이기 설정을 읽는 미디어쿼리다. */
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * 사이트 모션 설정 값(`MOTION_PREFERENCES`)이다. 문서 루트에서 읽은 값은 아직 없거나
 * 목록 밖일 수 있어 문자열 전체를 받는다.
 */
export type MotionSetting = string | undefined;

/** 모션 판정에 필요한 브라우저 창의 일부다. 테스트가 가짜 창을 넘길 수 있게 좁혀 둔다. */
type MotionView = Pick<Window, "matchMedia"> & {
  document: { documentElement: { dataset: DOMStringMap } };
};

/** 사이트 모션 설정과 운영체제의 모션 줄이기 여부로 연출을 줄일지 정한다. */
export function motionReduced(setting: MotionSetting, systemReduced: boolean): boolean {
  return setting === "off" || (setting !== "on" && systemReduced);
}

/** 운영체제가 모션 줄이기를 요청하는지 읽는다. 브라우저에서만 부른다. */
export function systemPrefersReducedMotion(view: Pick<Window, "matchMedia"> = window): boolean {
  return view.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * 지금 연출을 줄여야 하는지 한 번 판정한다. 브라우저에서만 부른다.
 *
 * 설정 값을 넘기지 않으면 문서 루트의 `data-motion`을 읽는다. 운영체제 설정은
 * 사이트 설정이 판정을 정하지 못할 때만 읽는다.
 */
export function shouldReduceMotion(setting?: MotionSetting, view: MotionView = window): boolean {
  const value = setting ?? view.document.documentElement.dataset.motion;
  if (value === "off") return true;
  if (value === "on") return false;
  return systemPrefersReducedMotion(view);
}

/** 운영체제의 모션 줄이기 설정 변화를 구독한다. `useSyncExternalStore`의 구독 함수로 쓴다. */
export function subscribeSystemReducedMotion(onChange: () => void): () => void {
  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
