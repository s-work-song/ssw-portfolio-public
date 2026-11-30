/**
 * 사이트 설정 하나하나를 `<html>`의 data 속성으로 내보내는 계약을 쥔 순수 모듈이다.
 *
 * 설정 화면의 "선택됨" 표시는 React 상태가 아니라 이 data 속성을 보는 CSS가
 * 그린다. 정적 HTML은 빌드 시점 기본값으로 그려지고 하이드레이션은 첫 페인트
 * 뒤에야 끝나므로, React 상태로 칠하면 새로고침마다 기본값이 한 번 스쳐 간다.
 * `<head>`의 부트 스크립트가 파싱 도중 이 속성들을 먼저 심으면 첫 페인트부터
 * 저장값이 반영된다.
 *
 * 그래서 이 표가 세 곳의 단일 소스다.
 *  1. `THEME_BOOT_SCRIPT` — 하이드레이션 전에 저장소를 읽어 속성을 심는다.
 *  2. `themeSettingsDataset` / `chatSettingsDataset` — Provider가 상태가 바뀔
 *     때마다 같은 속성을 갱신한다.
 *  3. `app/settings/page.module.css` — 속성값별 선택자로 선택 표시를 그린다.
 *     선택자 목록은 이 표를 기계적으로 펼친 것이라, 값이 늘면 함께 늘려야 한다.
 *     둘이 어긋나면 설정 화면 CSS 계약 테스트(settingsSelectionCss)가 실패한다.
 *
 * 셋 중 하나만 바뀌면 조용히 어긋나므로, 값을 더할 때는 항상 이 파일부터 고친다.
 */
import {
  ACCENTS,
  BOOLEAN_VALUES,
  CHAT_DOCK_DEFAULT_WIDTH,
  CHAT_DOCK_MAX_WIDTH,
  CHAT_DOCK_MIN_WIDTH,
  CHAT_FONT_FAMILIES,
  CHAT_FONT_SIZES,
  DEFAULT_ACCENT,
  DEFAULT_CHAT_FONT,
  DEFAULT_CHAT_FONT_SIZE,
  DEFAULT_CHAT_LAYOUT,
  DEFAULT_FAB_ANIM,
  DEFAULT_FAB_MODE,
  DEFAULT_GLOW,
  DEFAULT_MOTION,
  DEFAULT_PAGE_TRANSITION,
  DEFAULT_THEME_MODE,
  FAB_ANIMS,
  FAB_MODES,
  MOTION_PREFERENCES,
  PAGE_TRANSITIONS,
  THEME_STORAGE_KEY,
} from "./accentPalette.ts";
import {
  ACCENTS as ACCENT_KEYS,
  CHAT_FONTS,
  CHAT_FONT_SIZES as CHAT_FONT_SIZE_KEYS,
  CHAT_LAYOUTS,
  CHAT_STREAM_ANIMATIONS,
  THEME_MODES,
} from "../../portfolio-tools/schema.ts";
import {
  CHAT_ANIMATIONS,
  CHAT_ANIMATION_STORAGE_KEY,
  DEFAULT_CHAT_ANIMATION,
  DEFAULT_CHAT_STREAM_ANIMATION,
  STREAMING_STORAGE_KEY,
  STREAM_ANIMATION_STORAGE_KEY,
} from "../../chat/constants.ts";
import {
  DEFAULT_SEASON_SNOW,
  DEFAULT_SEASON_SNOW_AMOUNT,
  DEFAULT_SEASON_SNOW_BEHIND_CARDS,
  DEFAULT_SEASON_THEME_PREFERENCE,
  SEASON_SNOW_AMOUNT_STORAGE_KEY,
  SEASON_SNOW_AMOUNT_VALUES,
  SEASON_SNOW_BEHIND_CARDS_STORAGE_KEY,
  SEASON_SNOW_STORAGE_KEY,
  SEASON_THEME_PREFERENCES,
  SEASON_THEME_STORAGE_KEY,
  seasonBootSnippet,
  seasonQueryBootSnippet,
} from "../../seasonal/seasonPolicy.ts";
import { DEFAULT_SEASON_WEATHER_ENABLED, SEASON_WEATHER_EFFECTS, SEASON_WEATHER_IDS } from "../../seasonal/seasonWeatherPolicy.ts";
import { seasonPresetBootSnippet } from "./seasonPresets.ts";
import { LEGACY_FAB_ANIM_VALUES, STORED_THEME_SETTING_VERSIONS } from "./storedThemeSettings.ts";
import { NOTO_SANS_KR_STYLESHEET_ID, notoSansKrStylesheetHref } from "./chatFontStylesheet.ts";

/** next-themes가 화면 모드를 담아 두는 localStorage 키다. */
export const THEME_MODE_STORAGE_KEY = "theme";

/** 저장된 스트리밍 사용 여부가 없을 때의 기본값이다. */
const DEFAULT_STREAMING = true;

/** data 속성 하나의 이름·허용 목록·기본값이다. */
interface SettingsDatasetEntry {
  /** `document.documentElement.dataset`에 쓰는 camelCase 키다. */
  readonly key: string;
  /** CSS 선택자에 쓰는 실제 속성 이름이다. */
  readonly attribute: string;
  /** 이 목록 밖의 값은 기본값으로 접는다. */
  readonly values: readonly string[];
  /** 저장값이 없거나 목록 밖일 때 심는 값이다. */
  readonly fallback: string;
}

/**
 * `<html>`에 실리는 설정 data 속성 전체다.
 *
 * `attribute`는 설정 화면 버튼의 `data-option` 값과 짝을 이룬다.
 * 예: `data-page-transition` ↔ `data-option="page-transition"`.
 */
export const SETTINGS_DATASET = {
  themeMode: {
    key: "themeMode",
    attribute: "data-theme-mode",
    values: THEME_MODES,
    fallback: DEFAULT_THEME_MODE,
  },
  accent: {
    key: "accent",
    attribute: "data-accent",
    values: ACCENT_KEYS,
    fallback: DEFAULT_ACCENT,
  },
  motion: {
    key: "motion",
    attribute: "data-motion",
    values: MOTION_PREFERENCES,
    fallback: DEFAULT_MOTION,
  },
  pageTransition: {
    key: "pageTransition",
    attribute: "data-page-transition",
    values: PAGE_TRANSITIONS,
    fallback: DEFAULT_PAGE_TRANSITION,
  },
  fabMode: {
    key: "fabMode",
    attribute: "data-fab-mode",
    values: FAB_MODES,
    fallback: DEFAULT_FAB_MODE,
  },
  quickMenuAnimation: {
    key: "quickMenuAnimation",
    attribute: "data-quick-menu-animation",
    values: FAB_ANIMS,
    fallback: DEFAULT_FAB_ANIM,
  },
  chatLayout: {
    key: "chatLayout",
    attribute: "data-chat-layout",
    values: CHAT_LAYOUTS,
    fallback: DEFAULT_CHAT_LAYOUT,
  },
  glow: {
    key: "glow",
    attribute: "data-glow",
    values: BOOLEAN_VALUES,
    fallback: String(DEFAULT_GLOW),
  },
  chatFont: {
    key: "chatFont",
    attribute: "data-chat-font",
    values: CHAT_FONTS,
    fallback: DEFAULT_CHAT_FONT,
  },
  chatFontSize: {
    key: "chatFontSize",
    attribute: "data-chat-font-size",
    values: CHAT_FONT_SIZE_KEYS,
    fallback: DEFAULT_CHAT_FONT_SIZE,
  },
  chatStreaming: {
    key: "chatStreaming",
    attribute: "data-chat-streaming",
    values: BOOLEAN_VALUES,
    fallback: String(DEFAULT_STREAMING),
  },
  chatTextAnimation: {
    key: "chatTextAnimation",
    attribute: "data-chat-text-animation",
    values: CHAT_STREAM_ANIMATIONS,
    fallback: DEFAULT_CHAT_STREAM_ANIMATION,
  },
  chatPanelAnimation: {
    key: "chatPanelAnimation",
    attribute: "data-chat-panel-animation",
    values: CHAT_ANIMATIONS,
    fallback: DEFAULT_CHAT_ANIMATION,
  },
  /** 시즌 테마 선택(자동·끔·테마 이름). 실제 테마는 부트 스크립트가 심는 `data-season`이 정한다. */
  seasonTheme: {
    key: "seasonTheme",
    attribute: "data-season-theme",
    values: SEASON_THEME_PREFERENCES,
    fallback: DEFAULT_SEASON_THEME_PREFERENCE,
  },
  /** 눈 내리기 켬/끔. 눈이 있는 테마에서만 실제로 내린다. */
  seasonSnow: {
    key: "seasonSnow",
    attribute: "data-season-snow",
    values: BOOLEAN_VALUES,
    fallback: String(DEFAULT_SEASON_SNOW),
  },
  seasonLeaves: { key: "seasonLeaves", attribute: "data-season-leaves", values: BOOLEAN_VALUES, fallback: String(DEFAULT_SEASON_WEATHER_ENABLED) },
  seasonPetals: { key: "seasonPetals", attribute: "data-season-petals", values: BOOLEAN_VALUES, fallback: String(DEFAULT_SEASON_WEATHER_ENABLED) },
  seasonRain: { key: "seasonRain", attribute: "data-season-rain", values: BOOLEAN_VALUES, fallback: String(DEFAULT_SEASON_WEATHER_ENABLED) },
  /** 계절 효과 공통 양. 기존 눈 설정의 데이터 키와 값은 유지한다. */
  seasonSnowAmount: {
    key: "seasonSnowAmount",
    attribute: "data-season-snow-amount",
    values: SEASON_SNOW_AMOUNT_VALUES,
    fallback: DEFAULT_SEASON_SNOW_AMOUNT,
  },
  seasonSnowBehindCards: {
    key: "seasonSnowBehindCards",
    attribute: "data-season-snow-behind-cards",
    values: BOOLEAN_VALUES,
    fallback: String(DEFAULT_SEASON_SNOW_BEHIND_CARDS),
  },
} as const satisfies Record<string, SettingsDatasetEntry>;

/** 설정 화면 CSS 생성과 검증에 쓰는 순회용 목록이다. */
export const SETTINGS_DATASET_ENTRIES: readonly SettingsDatasetEntry[] =
  Object.values(SETTINGS_DATASET);

/** ThemeContext가 쥔 설정 중 data 속성으로 나가는 값이다. */
export interface ThemeDatasetState {
  mode: string;
  accent: string;
  motion: string;
  pageTransition: string;
  fabMode: string;
  fabAnim: string;
  chatLayout: string;
  chatFont: string;
  chatFontSize: string;
  glow: boolean;
}

/** ChatProvider가 쥔 설정 중 data 속성으로 나가는 값이다. */
export interface ChatDatasetState {
  streamingEnabled: boolean;
  streamAnimation: string;
  chatAnimation: string;
}

/**
 * ThemeContext 상태를 `<html>` data 속성 값으로 옮긴다.
 * 부트 스크립트가 심는 것과 같은 키·같은 값이라, 나중에 덮어써도 화면은 그대로다.
 */
export function themeSettingsDataset(
  state: ThemeDatasetState,
): Record<string, string> {
  return {
    [SETTINGS_DATASET.themeMode.key]: state.mode,
    [SETTINGS_DATASET.accent.key]: state.accent,
    [SETTINGS_DATASET.motion.key]: state.motion,
    [SETTINGS_DATASET.pageTransition.key]: state.pageTransition,
    [SETTINGS_DATASET.fabMode.key]: state.fabMode,
    [SETTINGS_DATASET.quickMenuAnimation.key]: state.fabAnim,
    [SETTINGS_DATASET.chatLayout.key]: state.chatLayout,
    [SETTINGS_DATASET.glow.key]: String(state.glow),
    [SETTINGS_DATASET.chatFont.key]: state.chatFont,
    [SETTINGS_DATASET.chatFontSize.key]: state.chatFontSize,
  };
}

/** ChatProvider 상태를 `<html>` data 속성 값으로 옮긴다. */
export function chatSettingsDataset(
  state: ChatDatasetState,
): Record<string, string> {
  return {
    [SETTINGS_DATASET.chatStreaming.key]: String(state.streamingEnabled),
    [SETTINGS_DATASET.chatTextAnimation.key]: state.streamAnimation,
    [SETTINGS_DATASET.chatPanelAnimation.key]: state.chatAnimation,
  };
}

/**
 * 각 값의 복원을 신뢰하는 스키마 버전이다. `ThemeContext`가 쓰는 해석기
 * (`storedThemeSettings`)와 같은 표를 본다. 어긋나면 부트 스크립트가 넣은 값을
 * 복원이 다른 값으로 덮어써서, 없애려던 깜빡임을 오히려 만든다.
 */
const VERSIONS = STORED_THEME_SETTING_VERSIONS;

/**
 * 인라인 스크립트 안에 값을 박아 넣는다.
 * `<`를 이스케이프해, 값에 `</script>`가 섞여 스크립트가 조기에 닫히는 사고를
 * 원천 차단한다(지금 값에는 없지만 표는 앞으로도 늘어난다).
 */
function inlineJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** 부트 스크립트가 쓰는 색값만 남긴 표다. 표시 이름은 화면과 무관해 뺀다. */
const BOOT_ACCENTS = Object.fromEntries(
  Object.entries(ACCENTS).map(([key, { color, color2, soft, contrast }]) => [
    key,
    { color, color2, soft, contrast },
  ]),
);

/** 부트 스크립트가 값 검증에 쓰는 축약 표다(허용 목록 a, 기본값 f). */
const BOOT_DATASET = Object.fromEntries(
  SETTINGS_DATASET_ENTRIES.map((entry) => [
    entry.key,
    { a: entry.values, f: entry.fallback },
  ]),
);

const K = SETTINGS_DATASET;

/**
 * 하이드레이션 전에 저장된 설정을 문서 루트에 바르는 인라인 스크립트다.
 *
 * HTML 파싱 중 동기로 실행되므로 첫 페인트보다 앞선다. 저장값이 없거나
 * 깨졌거나 localStorage를 쓸 수 없으면 각 항목의 기본값을 심는다. 속성이 늘
 * 하나씩 있어야 설정 화면 CSS가 언제나 정확히 하나를 선택하기 때문이다.
 *
 * 값 판정은 `SETTINGS_DATASET`의 허용 목록과, `ThemeContext`가 쓰는 해석기
 * (`storedThemeSettings`)의 버전표·이관 표를 그대로 따라간다. 하이드레이션 전에
 * 돌아야 해서 해석 코드는 인라인으로 따로 짠다. 두 구현이 같은 결과를 내는지는
 * 테스트가 나란히 돌려 확인한다. 포인트 색은 시즌 설정 묶음 판정(`seasonPresets`)을
 * 한 번 더 거친다. 배열 `indexOf`로만 판정하므로
 * `__proto__` 같은 키가 표를 뚫지 못한다.
 */
export const THEME_BOOT_SCRIPT = [
  "(function(){try{",
  `var r=document.documentElement,d=r.dataset,S=${inlineJson(BOOT_DATASET)};`,
  "function get(k){try{return localStorage.getItem(k);}catch(e){return null;}}",
  'function put(k,v){d[k]=(typeof v==="string"&&S[k].a.indexOf(v)!==-1)?v:S[k].f;}',
  `put(${inlineJson(K.themeMode.key)},get(${inlineJson(THEME_MODE_STORAGE_KEY)}));`,
  `put(${inlineJson(K.chatStreaming.key)},get(${inlineJson(STREAMING_STORAGE_KEY)}));`,
  `put(${inlineJson(K.chatTextAnimation.key)},get(${inlineJson(STREAM_ANIMATION_STORAGE_KEY)}));`,
  `put(${inlineJson(K.chatPanelAnimation.key)},get(${inlineJson(CHAT_ANIMATION_STORAGE_KEY)}));`,
  // 시즌 테마: 주소 쿼리(?season=·?snow=)를 탭 저장소로 옮긴 뒤 탭 저장소 → localStorage 순서로 읽어
  // 선택값을 심고, 실제 테마를 data-season으로 따로 심는다(seasonPolicy의 resolveSeasonTheme과 같은 판정).
  seasonQueryBootSnippet(),
  `put(${inlineJson(K.seasonTheme.key)},sget(${inlineJson(SEASON_THEME_STORAGE_KEY)}));`,
  `put(${inlineJson(K.seasonSnow.key)},sget(${inlineJson(SEASON_SNOW_STORAGE_KEY)}));`,
  ...SEASON_WEATHER_IDS.map((id) => {
    const effect = SEASON_WEATHER_EFFECTS[id];
    return `put(${inlineJson(effect.dataset)},sget(${inlineJson(effect.storage)}));`;
  }),
  `put(${inlineJson(K.seasonSnowAmount.key)},sget(${inlineJson(SEASON_SNOW_AMOUNT_STORAGE_KEY)}));`,
  `put(${inlineJson(K.seasonSnowBehindCards.key)},get(${inlineJson(SEASON_SNOW_BEHIND_CARDS_STORAGE_KEY)}));`,
  seasonBootSnippet(),
  "var s=null;",
  `try{var raw=get(${inlineJson(THEME_STORAGE_KEY)});if(raw){var p=JSON.parse(raw);if(p&&typeof p==="object")s=p;}}catch(e){}`,
  "var v=s?s.v:null;",
  "function ver(list){return list.indexOf(v)!==-1;}",
  "function val(list,name){return(s&&ver(list))?s[name]:null;}",
  // 포인트 색: 실제 테마가 마지막 묶음 적용 테마와 다르면 그 테마의 묶음 색을 먼저 칠한다
  // (seasonPresets의 decideSeasonPreset과 같은 판정, 기록은 ThemeContext가 쓴다).
  seasonPresetBootSnippet(),
  "var sa=s?s.accent:null;",
  `put(${inlineJson(K.accent.key)},spa(d.season,sa,typeof sa==="string"&&S[${inlineJson(K.accent.key)}].a.indexOf(sa)!==-1));`,
  `put(${inlineJson(K.motion.key)},val(${inlineJson(VERSIONS.motion)},"motion"));`,
  `put(${inlineJson(K.pageTransition.key)},val(${inlineJson(VERSIONS.pageTransition)},"pageTransition"));`,
  `put(${inlineJson(K.fabMode.key)},val(${inlineJson(VERSIONS.fabMode)},"fabMode"));`,
  `var fa=val(${inlineJson(VERSIONS.fabAnim)},"fabAnim"),FA=${inlineJson(LEGACY_FAB_ANIM_VALUES)};`,
  `put(${inlineJson(K.quickMenuAnimation.key)},(typeof fa==="string"&&Object.prototype.hasOwnProperty.call(FA,fa))?FA[fa]:fa);`,
  `put(${inlineJson(K.chatLayout.key)},val(${inlineJson(VERSIONS.chatLayout)},"chatLayout"));`,
  `put(${inlineJson(K.glow.key)},(s&&typeof s.glow==="boolean")?String(s.glow):null);`,
  `put(${inlineJson(K.chatFont.key)},val(${inlineJson(VERSIONS.chatFont)},"chatFont"));`,
  `put(${inlineJson(K.chatFontSize.key)},val(${inlineJson(VERSIONS.chatFontSize)},"chatFontSize"));`,
  `var a=${inlineJson(BOOT_ACCENTS)}[d.${K.accent.key}];`,
  'r.style.setProperty("--accent",a.color);',
  'r.style.setProperty("--accent-2",a.color2);',
  'r.style.setProperty("--accent-soft",a.soft);',
  'r.style.setProperty("--accent-contrast",a.contrast);',
  `var w=${CHAT_DOCK_DEFAULT_WIDTH};`,
  `if(s&&ver(${inlineJson(VERSIONS.chatDockWidth)})&&typeof s.chatDockWidth==="number"&&isFinite(s.chatDockWidth))w=Math.round(Math.min(${CHAT_DOCK_MAX_WIDTH},Math.max(${CHAT_DOCK_MIN_WIDTH},s.chatDockWidth)));`,
  'r.style.setProperty("--chat-dock-width",w+"px");',
  `r.style.setProperty("--chat-font-family",${inlineJson(CHAT_FONT_FAMILIES)}[d.${K.chatFont.key}]);`,
  `var z=${inlineJson(CHAT_FONT_SIZES)}[d.${K.chatFontSize.key}];`,
  'r.style.setProperty("--chat-body-font-size",z.body);',
  'r.style.setProperty("--chat-control-font-size",z.control);',
  // 채팅 글꼴이 Noto면 그 글꼴 CSS를 첫 페인트 전에 붙인다(chatFontStylesheet). 전역 CSS에는 없다.
  // 파서가 <head>를 읽는 중이라 blocking=render로 첫 페인트가 이 CSS를 기다린다. 실패해도 위 값은 남는다.
  `try{if(d.${K.chatFont.key}==="noto-sans-kr"&&!document.getElementById(${inlineJson(NOTO_SANS_KR_STYLESHEET_ID)})){var nl=document.createElement("link");nl.id=${inlineJson(NOTO_SANS_KR_STYLESHEET_ID)};nl.rel="stylesheet";nl.href=${inlineJson(notoSansKrStylesheetHref())};nl.setAttribute("blocking","render");document.head.appendChild(nl);}}catch(e){}`,
  "}catch(e){}})();",
].join("\n");
