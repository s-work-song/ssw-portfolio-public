/**
 * 시즌 테마별 설정 묶음(preset)과, 그 묶음을 언제 설정에 써 넣을지 정하는 순수 모듈이다.
 *
 * 묶음은 "실제로 보이는 테마"(`<html data-season>`, 자동이면 날짜로 고른 테마)가
 * 바뀌는 순간에만 한 번 설정에 써 넣는다. 테마에서 색을 매번 계산하지 않으므로,
 * 써 넣은 뒤 사용자가 포인트 색을 바꾸면 그 값이 그대로 남는다.
 *
 * 판정은 "마지막으로 묶음을 적용한 테마"(`SEASON_PRESET_STORAGE_KEY`)와 지금 테마를
 * 견줘서 한다. 같은 판정을 두 곳이 쓴다.
 *  1. `ThemeContext` — 복원 직후와 시즌 변화 이벤트마다 `decideSeasonPreset`으로 판정해
 *     상태에 묶음을 쓰고 기록을 갱신한다.
 *  2. 부트 스크립트 — `seasonPresetBootSnippet`으로 같은 판정을 해 첫 페인트의 포인트 색을
 *     고른다(기록은 쓰지 않는다). 테마가 바뀐 뒤 첫 방문에서 옛 색이 스치지 않게 하기 위함이다.
 *
 * 값 import에 `.ts` 확장자를 붙인 이유: 부트 조각과 판정을 Node 테스트가 그대로 실행한다.
 */
import type { PortfolioAccent } from "../../portfolio-tools/schema";
import {
  SEASON_NONE,
  SEASON_THEME_STORAGE_KEY,
  type SeasonThemeId,
} from "../../seasonal/seasonPolicy.ts";

/** 마지막으로 설정 묶음을 적용한 테마 id가 담기는 localStorage 키다. */
export const SEASON_PRESET_STORAGE_KEY = "ssw-season-preset-applied";

/**
 * 테마 하나가 설정에 써 넣는 값이다. 부분 설정이라 빠진 항목은 건드리지 않는다.
 * 지금은 포인트 색만 있다. 항목을 더하면 `ThemeContext`의 묶음 적용과 초기화,
 * 부트 스크립트 조각(첫 페인트에 보이는 값이면)도 함께 늘린다.
 */
export interface SeasonSettingsPreset {
  readonly accent?: PortfolioAccent;
}

/** 묶음을 고르는 열쇠다. 시즌 테마 id와, 테마가 없을 때(끔)의 `none`이다. */
export type SeasonPresetThemeId = SeasonThemeId | typeof SEASON_NONE;

/**
 * 테마별 설정 묶음 표다. `satisfies`로 모든 테마 id가 빠짐없이 있게 못 박는다.
 * `SEASON_THEMES`에 테마를 더하고 여기를 빠뜨리면 컴파일에서 걸린다.
 */
export const SEASON_PRESETS = {
  christmas: { accent: "emerald" },
  spring: { accent: "rose" },
  summer: { accent: "blue" },
  autumn: { accent: "amber" },
  winter: { accent: "indigo" },
  [SEASON_NONE]: { accent: "blue" },
} as const satisfies Record<SeasonPresetThemeId, SeasonSettingsPreset>;

/** 값이 묶음 표에 있는 테마 id인지 본다. 자기 속성만 보므로 `__proto__` 같은 키는 걸러진다. */
export function isSeasonPresetThemeId(value: unknown): value is SeasonPresetThemeId {
  return typeof value === "string" && Object.hasOwn(SEASON_PRESETS, value);
}

/** 테마 id의 설정 묶음이다. 표에 없는 값이면 null이다. */
export function seasonPresetFor(theme: unknown): SeasonSettingsPreset | null {
  return isSeasonPresetThemeId(theme) ? SEASON_PRESETS[theme] : null;
}

/** 묶음 판정 결과다. */
export interface SeasonPresetDecision {
  /** 설정에 써 넣을 묶음이다. null이면 설정은 건드리지 않는다. */
  readonly preset: SeasonSettingsPreset | null;
  /** "마지막 적용 테마"로 새로 기록할 값이다. null이면 기록도 그대로 둔다. */
  readonly record: SeasonPresetThemeId | null;
}

const NO_CHANGE: SeasonPresetDecision = { preset: null, record: null };

/**
 * 지금 테마에 묶음을 적용할지 정한다.
 *
 * - 지금 테마가 마지막 적용 테마와 같으면 아무것도 하지 않는다(사용자 값 유지).
 * - 기록이 없고 저장된 포인트 색이 있으면, 묶음이 생기기 전부터 오던 방문자다.
 *   덮어쓰지 않고 지금 테마를 "이미 적용함"으로 기록만 한다.
 * - 그 밖(첫 방문, 테마가 바뀜)에는 묶음을 적용하고 기록한다.
 *
 * 기록이 표 밖의 값이면 없는 것으로 본다. 지금 테마가 표 밖이면(판정 전) 아무것도 하지 않는다.
 *
 * 주소 쿼리(`?season=`)로 이 탭의 테마를 잠시 덮어쓴 중이면(themeOverridden) 적용도 기록도
 * 하지 않는다. 덮어쓴 테마는 사용자가 고른 것이 아니라서, 기록을 그대로 두어야 쿼리 없이
 * 돌아왔을 때 원래 테마와 사용자가 고른 색이 그대로 이어진다.
 */
export function decideSeasonPreset(
  activeTheme: unknown,
  lastApplied: unknown,
  hasStoredAccent: boolean,
  themeOverridden = false,
): SeasonPresetDecision {
  if (themeOverridden || !isSeasonPresetThemeId(activeTheme)) return NO_CHANGE;
  const last = isSeasonPresetThemeId(lastApplied) ? lastApplied : null;
  if (last === activeTheme) return NO_CHANGE;
  if (last === null && hasStoredAccent) return { preset: null, record: activeTheme };
  return { preset: SEASON_PRESETS[activeTheme], record: activeTheme };
}

/**
 * 부트 스크립트에 넣는 조각이다. `spa(t,a,ok)`를 정의한다.
 * t는 실제 테마(`d.season`), a는 저장된 포인트 색, ok는 a가 허용 목록 안의 색인지다.
 * `decideSeasonPreset`과 같은 판정으로 첫 페인트에 칠할 포인트 색을 돌려준다.
 * 기록은 쓰지 않고 `ThemeContext`가 복원 때 같은 판정으로 쓴다.
 * 탭 저장소에 시즌 테마 덮어쓰기(주소 쿼리)가 있으면 저장된 색을 그대로 돌려준다.
 *
 * 부트 스크립트의 `get(k)`(localStorage 읽기)가 먼저 정의돼 있어야 하고, 쿼리를 탭 저장소로
 * 옮기는 `seasonQueryBootSnippet`보다 뒤에 있어야 한다.
 * 표 값은 이 모듈의 상수뿐이라 외부 입력이 코드에 섞이지 않는다.
 */
export function seasonPresetBootSnippet(): string {
  const accents = Object.fromEntries(
    Object.entries(SEASON_PRESETS).map(([theme, preset]) => [
      theme,
      (preset as SeasonSettingsPreset).accent ?? null,
    ]),
  );
  const json = JSON.stringify(accents).replace(/</g, "\\u003c");
  return [
    `function spa(t,a,ok){var P=${json},H=Object.prototype.hasOwnProperty,l=get(${JSON.stringify(SEASON_PRESET_STORAGE_KEY)});`,
    `try{if(sessionStorage.getItem(${JSON.stringify(SEASON_THEME_STORAGE_KEY)})!==null)return a;}catch(e){}`,
    "if(!H.call(P,l))l=null;",
    "if(!H.call(P,t)||l===t||(l===null&&ok)||!P[t])return a;",
    "return P[t];}",
  ].join("");
}
