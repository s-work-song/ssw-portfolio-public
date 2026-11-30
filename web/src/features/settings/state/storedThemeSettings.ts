/**
 * localStorage에 저장된 테마 설정 블롭(`THEME_STORAGE_KEY`)을 해석하는 순수 모듈이다.
 *
 * 같은 저장값을 두 곳이 읽는다.
 *  1. `ThemeContext` — 하이드레이션 직후 `decodeStoredThemeSettings`로 React 상태를 복원한다.
 *  2. 부트 스크립트(`settingsDataset`의 `THEME_BOOT_SCRIPT`) — 하이드레이션 전에 같은 규칙을
 *     인라인 코드로 다시 짜서 `<html>` data 속성을 심는다.
 * 부트 스크립트는 하이드레이션보다 먼저 돌아야 해 이 함수를 부를 수 없다. 그래서 둘이
 * 나눠 갖는 것은 아래 버전표·이관 표와 `accentPalette`의 허용 목록이고, 같은 결과를 내는지는
 * 테스트가 두 구현을 나란히 돌려 확인한다. 허용 목록도 부트 스크립트가 쓰는
 * `SETTINGS_DATASET`과 같은 배열(도구 스키마와 `accentPalette`)을 본다. 한쪽만 고치면 저장값이 첫 페인트와 복원 뒤에
 * 다르게 보이는 깜빡임이 생긴다.
 *
 * 값 import에 `.ts` 확장자를 붙인 이유: 이 모듈과 부트 스크립트를 Node 테스트가 직접 실행한다.
 */
import type {
  PortfolioAccent,
  PortfolioChatFont,
  PortfolioChatFontSize,
  PortfolioChatLayout,
  PortfolioThemeMode,
} from "../../portfolio-tools/schema";
import {
  ACCENTS,
  CHAT_FONTS,
  CHAT_FONT_SIZES,
  CHAT_LAYOUTS,
  THEME_MODES,
} from "../../portfolio-tools/schema.ts";
import {
  FAB_ANIMS,
  FAB_MODES,
  MOTION_PREFERENCES,
  PAGE_TRANSITIONS,
  normalizeChatDockWidth,
} from "./accentPalette.ts";

/** 지금 저장할 때 붙이는 스키마 버전이다. 항목을 더하거나 뜻이 바뀌면 올리고 아래 버전표도 늘린다. */
export const THEME_STORAGE_VERSION = 8;

/**
 * 항목마다 저장값을 믿고 복원하는 스키마 버전이다.
 *
 * 버전 없는 옛 블롭은 기본값이 달랐던 시절의 자동 저장이라 사용자의 명시적 선택으로 보지 않는다.
 * 예를 들어 motion은 v2부터 믿는다. 버전 없는 블롭은 기본값이 "시스템 따름"이던 구 사이트의
 * 자동 저장이라, 새 기본값 "항상 켬"을 유지한 채 이관한다(2026-07-27 결정).
 * fabAnim에서 v3이 빠진 것은 원래 조건 그대로다. 포인트 색과 글로우는 버전과 관계없이 믿는다.
 */
export const STORED_THEME_SETTING_VERSIONS = {
  motion: [2, 3, 4, 5, 6, 7, 8],
  fabMode: [3, 4, 5, 6, 7, 8],
  fabAnim: [2, 4, 5, 6, 7, 8],
  pageTransition: [5, 6, 7, 8],
  chatLayout: [6, 7, 8],
  chatDockWidth: [7, 8],
  chatFont: [8],
  chatFontSize: [8],
} as const satisfies Record<string, readonly number[]>;

/**
 * 옛 빠른 메뉴 연출 값에서 지금 값으로 가는 표다.
 * v2에서 미리보기 전용이었던 `fade`는 실제 빠른 메뉴 연출 `blur`로 승격해 복원한다.
 */
export const LEGACY_FAB_ANIM_VALUES = { fade: "blur" } as const satisfies Record<string, (typeof FAB_ANIMS)[number]>;

/** 저장값에서 믿고 복원할 수 있는 항목만 담는다. 빠진 항목은 기본값 그대로 둔다. */
export interface StoredThemeSettings {
  accent?: PortfolioAccent;
  motion?: (typeof MOTION_PREFERENCES)[number];
  fabMode?: (typeof FAB_MODES)[number];
  fabAnim?: (typeof FAB_ANIMS)[number];
  pageTransition?: (typeof PAGE_TRANSITIONS)[number];
  chatLayout?: PortfolioChatLayout;
  chatDockWidth?: number;
  chatFont?: PortfolioChatFont;
  chatFontSize?: PortfolioChatFontSize;
  glow?: boolean;
}

/** 값이 허용 목록에 있는지 본다. 배열로만 판정하므로 `__proto__` 같은 키가 표를 뚫지 못한다. */
function oneOf<Value extends string>(value: unknown, allowed: readonly Value[]): value is Value {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

/**
 * `JSON.parse`한 저장 블롭에서 믿을 수 있는 항목만 골라낸다.
 *
 * 항목마다 스키마 버전(`STORED_THEME_SETTING_VERSIONS`)과 허용 목록을 함께 본다.
 * 둘 중 하나라도 어긋난 항목은 결과에서 빠진다. 객체가 아니면 아무것도 믿지 않는다.
 */
export function decodeStoredThemeSettings(parsed: unknown): StoredThemeSettings {
  if (typeof parsed !== "object" || parsed === null) return {};
  const stored = parsed as Record<string, unknown>;
  const trusts = (versions: readonly number[]) => versions.includes(stored.v as number);
  const V = STORED_THEME_SETTING_VERSIONS;
  const result: StoredThemeSettings = {};

  // 포인트 색은 매 요청 백엔드로도 나가므로 허용 목록 밖의 값은 절대 믿지 않는다.
  if (oneOf(stored.accent, ACCENTS)) result.accent = stored.accent;
  if (trusts(V.motion) && oneOf(stored.motion, MOTION_PREFERENCES)) result.motion = stored.motion;
  if (trusts(V.fabMode) && oneOf(stored.fabMode, FAB_MODES)) result.fabMode = stored.fabMode;
  if (trusts(V.fabAnim)) {
    const fabAnim = typeof stored.fabAnim === "string" && Object.hasOwn(LEGACY_FAB_ANIM_VALUES, stored.fabAnim)
      ? LEGACY_FAB_ANIM_VALUES[stored.fabAnim as keyof typeof LEGACY_FAB_ANIM_VALUES]
      : stored.fabAnim;
    if (oneOf(fabAnim, FAB_ANIMS)) result.fabAnim = fabAnim;
  }
  if (trusts(V.pageTransition) && oneOf(stored.pageTransition, PAGE_TRANSITIONS)) {
    result.pageTransition = stored.pageTransition;
  }
  if (trusts(V.chatLayout) && oneOf(stored.chatLayout, CHAT_LAYOUTS)) result.chatLayout = stored.chatLayout;
  if (trusts(V.chatDockWidth) && typeof stored.chatDockWidth === "number") {
    result.chatDockWidth = normalizeChatDockWidth(stored.chatDockWidth);
  }
  if (trusts(V.chatFont) && oneOf(stored.chatFont, CHAT_FONTS)) result.chatFont = stored.chatFont;
  if (trusts(V.chatFontSize) && oneOf(stored.chatFontSize, CHAT_FONT_SIZES)) {
    result.chatFontSize = stored.chatFontSize;
  }
  if (typeof stored.glow === "boolean") result.glow = stored.glow;
  return result;
}

/** 저장 블롭 문자열을 해석한다. 없거나 깨진 JSON이면 아무것도 믿지 않는다. */
export function parseStoredThemeSettings(raw: string | null): StoredThemeSettings {
  if (!raw) return {};
  try {
    return decodeStoredThemeSettings(JSON.parse(raw));
  } catch {
    return {};
  }
}

/** next-themes가 저장한 화면 모드를 해석한다. 허용 목록 밖이면 undefined다. */
export function decodeStoredThemeMode(raw: string | null): PortfolioThemeMode | undefined {
  return oneOf(raw, THEME_MODES) ? raw : undefined;
}
