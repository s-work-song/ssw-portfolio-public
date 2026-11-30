/**
 * 채팅의 콘텐츠 이동 액션과 About 셸이 직접 결합되지 않도록 사용하는
 * 브라우저 이벤트 계약이다. 셸이 이벤트를 처리하면 preventDefault로
 * 처리 여부를 돌려주고, 처리하지 못한 화면에서는 ChatProvider가 라우팅한다.
 */
/**
 * 이동 요청을 알리는 이벤트다. cancelable이라 About 셸이 preventDefault로
 * "내가 처리했다"고 답하고, 아무도 막지 않으면 ChatProvider가 직접 라우팅한다.
 */
export const CHAT_ACTION_NAVIGATE_EVENT =
  "portfolio:chat-action-navigate";
/** 목적지 페이지가 실제로 그려졌음을 알린다. 이 신호가 와야 앵커 스크롤을 시작한다. */
export const CHAT_ACTION_PAGE_ENTERED_EVENT =
  "portfolio:chat-action-page-entered";
/** 앵커 요소까지 도착해 스크롤이 끝났음을 알린다. */
export const CHAT_ACTION_TARGET_ARRIVED_EVENT =
  "portfolio:chat-action-target-arrived";
/** 앵커에 도착하지 못한 채 이동이 끝났음을 알린다(사용자 입력으로 취소, 새 이동으로 대체, 목적지 대기 시간 초과). */
export const CHAT_ACTION_TARGET_ABANDONED_EVENT =
  "portfolio:chat-action-target-abandoned";
/** 같은 해시로 다시 이동할 때도 선택·렌더를 도착 전에 준비한다. */
export const CHAT_ACTION_TARGET_PREPARE_EVENT =
  "portfolio:chat-action-target-prepare";
/**
 * 같은 페이지 안 이동에서 앵커가 화면 안 탭을 바꾸는지 묻는다. 바꾼다면 화면이
 * tabBar에 탭 막대 요소를 채워 답하고, ChatProvider는 그 막대까지 먼저 올라간 뒤 탭을 바꾼다.
 */
export const CHAT_ACTION_IN_PAGE_TAB_EVENT =
  "portfolio:chat-action-in-page-tab";
/** 이동 연출이 끝난 뒤 채팅 입력창에 다시 초점을 돌려 달라는 신호다. 전달할 값이 없어 일반 Event로 보낸다. */
export const CHAT_ACTION_RESTORE_CHAT_INPUT_EVENT =
  "portfolio:chat-action-restore-input";

/**
 * 이동 요청에 실어 보내는 값이다.
 *
 * route는 해시까지 포함한 목적지이고, attractTab은 탭이 바뀌는 이동이라
 * 탭 전환 연출을 함께 재생해야 하는지를 알린다.
 */
export interface ChatActionNavigateDetail {
  route: string;
  attractTab: boolean;
}

/** 방금 들어온 페이지 경로다. 기다리던 경로와 같을 때만 앵커 스크롤로 넘어간다. */
export interface ChatActionPageEnteredDetail {
  path: string;
}

/** 도착한 앵커 요소의 id다. */
export interface ChatActionTargetArrivedDetail {
  anchor: string;
}

export interface ChatActionTargetPrepareDetail {
  anchor: string;
  signal?: AbortSignal;
}

/** 화면이 tabBar를 채우면 그 앵커는 화면 안 탭을 바꾸는 이동이다. */
export interface ChatActionInPageTabDetail {
  anchor: string;
  tabBar: HTMLElement | null;
}

/** 상세 변경처럼 DOM 커밋을 기다려야 하는 이동만 추가 준비 조건·취소를 전달한다. */
export interface ChatActionNavigationOptions {
  signal?: AbortSignal;
  isTargetReady?: () => boolean;
}

/**
 * 경로 끝의 슬래시를 떼어 비교 가능한 형태로 맞춘다.
 *
 * 링크와 라우터가 돌려주는 경로에 끝 슬래시가 붙기도 해 그대로 비교하면
 * 같은 위치를 다른 곳으로 본다. 루트("/")는 길이가 1이라 그대로 남긴다.
 */
export function normalizeNavigationPath(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/u, "") : path;
}

/**
 * 해시를 떼어 낸 경로만 돌려준다. 결과는 normalizeNavigationPath까지 거친 값이다.
 *
 * 해시가 없으면 경로 전체를 그대로 정규화한다.
 */
export function pathWithoutHash(route: string): string {
  const hashIndex = route.indexOf("#");
  return normalizeNavigationPath(
    hashIndex >= 0 ? route.slice(0, hashIndex) : route,
  );
}

/**
 * 경로의 해시 뒤 앵커를 풀어 돌려준다. 해시가 없으면 null이다.
 * 이동 연출·도구 도착 관측·질문 수명이 같은 규칙으로 앵커를 읽도록 여기 하나만 둔다.
 */
export function anchorFromRoute(route: string): string | null {
  const hashIndex = route.indexOf("#");
  return hashIndex >= 0 ? decodeURIComponent(route.slice(hashIndex + 1)) : null;
}

/** About 영역의 뿌리 경로다. 소개(Overview) 탭이 이 경로 하나만 쓴다. */
const ABOUT_ROOT_PATH = "/about-me";

/**
 * About 영역의 대분류 탭과 그 경로다. 탭 막대(`app/about-me/layout`), 탭 전환
 * 연출의 판정(`aboutTabPathFromPath`), 도구의 화면 상태 보고(`webmcp/portfolioView`)가
 * 모두 이 표에서 파생한다. `page`는 도구가 보고하는 화면 이름이다.
 * 순서는 탭 막대의 순서다. 개발·배포 환경(architecture)은 탭 막대 밖의 따로 둔
 * 진입점으로 연다.
 */
export const ABOUT_SECTIONS = [
  { page: "overview", path: ABOUT_ROOT_PATH },
  { page: "resume", path: "/about-me/resume" },
  { page: "cover-letter", path: "/about-me/cover-letter" },
  { page: "research", path: "/about-me/research" },
  { page: "architecture", path: "/about-me/architecture" },
  { page: "ai-workflow", path: "/about-me/ai-workflow" },
  { page: "log", path: "/about-me/log" },
] as const;

/** About 대분류 탭 하나다. */
export type AboutSection = (typeof ABOUT_SECTIONS)[number];

/**
 * 현재 경로가 속한 About 대분류 탭을 찾는다.
 *
 * 하위 경로까지 그 탭에 속하는 것으로 보므로 `/about-me/log/view`는 기록 탭이다.
 * 이름이 비슷한 다른 경로(`/about-me/ai-workflow-extra`)는 속하지 않는다.
 * 소개 탭은 `/about-me` 자신만이다. About 영역 밖이면 null이다.
 */
export function aboutSectionFromPath(path: string): AboutSection | null {
  const normalizedPath = normalizeNavigationPath(path);
  return ABOUT_SECTIONS.find(({ path: tabPath }) =>
    normalizedPath === tabPath
    || (tabPath !== ABOUT_ROOT_PATH && normalizedPath.startsWith(`${tabPath}/`))) ?? null;
}

/**
 * 현재 경로가 속한 About 대분류 탭의 경로를 반환한다.
 *
 * 출발지와 목적지의 탭이 다를 때만 탭 전환 연출을 재생하려고 쓰는 값이다.
 * About 영역 밖이면 null이고, 이때는 연출 없이 이동한다.
 */
export function aboutTabPathFromPath(path: string): string | null {
  return aboutSectionFromPath(path)?.path ?? null;
}
