/**
 * 설정 선택지(값·표시 이름·한 줄 설명)를 한곳에 둔 순수 모듈이다.
 *
 * 설정 화면(`app/settings/page`)의 버튼과, 챗봇 쪽 도구 결과 문구·선택지 버튼
 * (`chat/constants`의 `settingToolResultLabel`·`settingChoiceOptions`)이 같은 표를 쓴다.
 * 두 곳이 문구를 따로 들면 같은 설정이 화면마다 다른 이름으로 보인다.
 *
 * 글꼴·글자 크기의 실제 값(font-family, px)은 문서 루트에 실제로 적용되는
 * `accentPalette`의 표에서 가져온다. 미리보기와 실제 적용이 어긋나지 않게 하기 위함이다.
 *
 * 값 import에 `.ts` 확장자를 붙인 이유: `chat/constants`가 이 파일을 불러 쓰고,
 * 그 모듈을 Node가 직접 실행해 테스트한다.
 */
import type {
  PortfolioChatFont,
  PortfolioChatFontSize,
  PortfolioChatLayout,
  PortfolioSeasonEffectLayer,
  PortfolioThemeMode,
} from "../../portfolio-tools/schema";
import {
  CHAT_FONT_FAMILIES,
  CHAT_FONT_SIZES,
  type FAB_ANIMS,
  type PAGE_TRANSITIONS,
} from "./accentPalette.ts";

/** 설정 선택지 하나다. 설명이 없는 선택지도 있다. */
export interface SettingOption<Value extends string = string> {
  readonly value: Value;
  readonly label: string;
  readonly description?: string;
}

/** 화면 모드 선택지다. 설정 화면의 버튼 순서(시스템·라이트·다크)를 따른다. */
export const THEME_MODE_OPTIONS = [
  { value: "system", label: "시스템" },
  { value: "light", label: "라이트" },
  { value: "dark", label: "다크" },
] as const satisfies readonly SettingOption<PortfolioThemeMode>[];

/** 채팅 패널 배치 선택지다. */
export const CHAT_LAYOUT_OPTIONS = [
  {
    value: "floating",
    label: "플로팅 창",
    description: "현재처럼 콘텐츠 위에 작은 채팅창을 띄웁니다. (기본)",
  },
  {
    value: "dock",
    label: "오른쪽 고정 패널",
    description: "채팅이 열리면 오른쪽 전체 높이를 배정하고 본문을 밀어냅니다.",
  },
] as const satisfies readonly SettingOption<PortfolioChatLayout>[];

/** 채팅 글꼴 선택지다. */
export const CHAT_FONT_OPTIONS = [
  { value: "pretendard", label: "Pretendard", description: "현재 사이트와 같은 기본 글꼴" },
  { value: "noto-sans-kr", label: "Noto Sans KR", description: "Google 글꼴을 빌드에 포함해 사용" },
  { value: "system", label: "시스템 글꼴", description: "운영체제 기본 UI 글꼴 사용" },
] as const satisfies readonly SettingOption<PortfolioChatFont>[];

/** 채팅 글자 크기 선택지다. */
export const CHAT_FONT_SIZE_OPTIONS = [
  { value: "small", label: "작게" },
  { value: "medium", label: "기본" },
  { value: "large", label: "크게" },
  { value: "xlarge", label: "매우 크게" },
] as const satisfies readonly SettingOption<PortfolioChatFontSize>[];

/** 빠른 메뉴 등장 연출 선택지다. */
export const FAB_ANIMATION_OPTIONS = [
  { value: "none", label: "없음", description: "효과 없이 즉시 열고 닫기" },
  { value: "rise", label: "솟아오르기", description: "아래에서 위로 차례대로 등장" },
  { value: "slide", label: "슬라이드", description: "오른쪽에서 미끄러져 등장" },
  { value: "pop", label: "팝", description: "작게 톡 튀어나오며 등장" },
  { value: "blur", label: "블러 포커스", description: "흐릿한 상태에서 또렷하게 등장" },
] as const satisfies readonly SettingOption<(typeof FAB_ANIMS)[number]>[];

/** 페이지 전환 연출 선택지다. */
export const PAGE_TRANSITION_OPTIONS = [
  { value: "none", label: "없음", description: "페이지를 즉시 전환" },
  { value: "slide", label: "슬라이드", description: "탭 순서에 따라 좌우로 이동" },
  { value: "fade", label: "페이드", description: "부드럽게 나타나며 전환" },
  { value: "lift", label: "위로 전환", description: "아래에서 가볍게 올라오며 전환" },
] as const satisfies readonly SettingOption<(typeof PAGE_TRANSITIONS)[number]>[];

/**
 * 계절 효과를 그릴 위치 선택지다. 설정 화면은 켜고 끄는 스위치 하나로 보여 주며,
 * 켬이 `behind`(카드 뒤에 숨기기)다.
 */
export const SEASON_EFFECT_LAYER_OPTIONS = [
  { value: "front", label: "카드 앞" },
  {
    value: "behind",
    label: "카드 뒤에 숨기기",
    description: "효과가 카드와 글 뒤로 지나갑니다. 가려지는 만큼 선택한 양의 두 배를 그립니다.",
  },
] as const satisfies readonly SettingOption<PortfolioSeasonEffectLayer>[];

/** 글꼴 미리보기에 쓰는 font-family다. 실제로 적용되는 값과 같다. */
export function chatFontPreviewFamily(font: PortfolioChatFont): string {
  return CHAT_FONT_FAMILIES[font];
}

/** 글자 크기 선택지의 본문 글자 크기(px)다. 실제로 적용되는 값과 같다. */
export function chatFontSizePixels(size: PortfolioChatFontSize): number {
  return Number.parseFloat(CHAT_FONT_SIZES[size].body);
}

/** 선택지 표를 값 → 표시 이름 표로 바꾼다. 도구 결과 문구처럼 값 하나의 이름만 필요할 때 쓴다. */
export function settingOptionLabels(options: readonly SettingOption[]): Readonly<Record<string, string>> {
  return Object.fromEntries(options.map(({ value, label }) => [value, label]));
}
