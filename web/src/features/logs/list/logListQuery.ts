/**
 * 기록 목록의 조건(검색어·태그·보기 방식·표시 방식)을 다루는 순수 모듈이다.
 *
 * 주소 쿼리에서 조건을 읽고 되쓰는 규칙, 태그·추천 순서로 목록을 거르는 규칙, 같은 조건인지
 * 가리는 요청 열쇠를 여기 모은다. React와 브라우저 전역에 기대지 않아 Node 테스트가 그대로 부른다.
 */
import type { LogSummary } from "../api/logApi.ts";

export type LogViewMode = "all" | "recommended";
export type LogDisplayMode = "list" | "map";

/** 입력이 멈춘 뒤 검색을 적용하기까지 기다리는 시간이다. */
export const LOG_SEARCH_DEBOUNCE_MS = 250;

const QUERY_PARAM = "q";
const TAG_PARAM = "tag";
const VIEW_PARAM = "view";
const RECOMMENDED_VIEW_VALUE = "recommended";
const LAYOUT_PARAM = "layout";
const MAP_LAYOUT_VALUE = "map";
/** 관계도에서 고른 태그·글이다. 목록 조건이 바뀌면 함께 지운다. */
const MAP_SELECTION_PARAMS = ["mapTag", "mapPost"] as const;
const LOG_CARD_HASH_PREFIX = "#log-card-";

export type LogListLocationState = {
  displayMode: LogDisplayMode;
  viewMode: LogViewMode;
  selectedTags: readonly string[];
  query: string;
};

/** 주소 쿼리(`?q=…&tag=…&view=recommended&layout=map`)에서 목록 조건을 읽는다. 같은 태그는 한 번만 친다. */
export function readLogListLocation(search: string): LogListLocationState {
  const params = new URLSearchParams(search);
  return {
    displayMode: params.get(LAYOUT_PARAM) === MAP_LAYOUT_VALUE ? "map" : "list",
    viewMode: params.get(VIEW_PARAM) === RECOMMENDED_VIEW_VALUE ? "recommended" : "all",
    selectedTags: [...new Set(params.getAll(TAG_PARAM).filter(Boolean))],
    query: params.get(QUERY_PARAM) ?? "",
  };
}

/**
 * 목록 조건을 주소에 되쓴 결과(경로·쿼리·해시)다. 다른 쿼리와 해시는 그대로 둔다.
 * clearMapSelection이면 관계도 선택(mapTag·mapPost)도 지운다.
 */
export function logListLocationHref(href: string, state: LogListLocationState, clearMapSelection = false): string {
  const url = new URL(href);
  if (state.displayMode === "map") url.searchParams.set(LAYOUT_PARAM, MAP_LAYOUT_VALUE);
  else url.searchParams.delete(LAYOUT_PARAM);
  if (state.query.length > 0) url.searchParams.set(QUERY_PARAM, state.query);
  else url.searchParams.delete(QUERY_PARAM);
  url.searchParams.delete(TAG_PARAM);
  state.selectedTags.forEach((tag) => url.searchParams.append(TAG_PARAM, tag));
  if (state.viewMode === "recommended") url.searchParams.set(VIEW_PARAM, RECOMMENDED_VIEW_VALUE);
  else url.searchParams.delete(VIEW_PARAM);
  if (clearMapSelection) MAP_SELECTION_PARAMS.forEach((name) => url.searchParams.delete(name));
  return `${url.pathname}${url.search}${url.hash}`;
}

/** 관계도 선택만 지운 주소(경로·쿼리·해시)다. 보기 방식·태그를 바꿀 때 쓴다. */
export function withoutLogMapSelection(href: string): string {
  const url = new URL(href);
  MAP_SELECTION_PARAMS.forEach((name) => url.searchParams.delete(name));
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * 보일 기록을 고른다. 태그를 여러 개 고르면 그중 하나라도 붙은 기록을 보여 주고,
 * 추천 순서에서는 추천 번호 순으로(번호 없는 글은 뒤에, 원래 순서대로) 놓는다.
 */
export function filterLogPosts<T extends Pick<LogSummary, "tags" | "recommendedOrder">>(
  posts: readonly T[],
  selectedTags: readonly string[],
  viewMode: LogViewMode,
): T[] {
  const filtered = posts.filter((post) => (
    selectedTags.length === 0 || selectedTags.some((tag) => post.tags?.includes(tag))
  ));
  if (viewMode !== "recommended") return filtered;
  return [...filtered].sort(
    (a, b) => (a.recommendedOrder ?? Number.MAX_SAFE_INTEGER) - (b.recommendedOrder ?? Number.MAX_SAFE_INTEGER),
  );
}

/** 목록 요청 하나를 가리키는 열쇠다. 보기 방식·검색어(앞뒤 공백 무시)·새로고침 횟수가 같으면 같은 요청이다. */
export function logListRequestKey(viewMode: LogViewMode, appliedQuery: string, retryNonce: number): string {
  return `${viewMode}\u0000${appliedQuery.trim()}\u0000${retryNonce}`;
}

/** 입력한 검색어를 적용하려고 기다려야 하는지 본다. 한글 조합(IME) 중에는 기다리지 않는다. */
export function shouldApplySearchLater(query: string, appliedQuery: string, isComposing: boolean): boolean {
  return !isComposing && query !== appliedQuery;
}

/** 태그 하나를 고른 목록에 넣거나 뺀다. */
export function toggleLogTag(selectedTags: readonly string[], tag: string): string[] {
  return selectedTags.includes(tag)
    ? selectedTags.filter((current) => current !== tag)
    : [...selectedTags, tag];
}

/** 주소 해시가 목록의 카드(`#log-card-<slug>`)를 가리키는지 본다. */
export function isLogCardHash(hash: string): boolean {
  return hash.startsWith(LOG_CARD_HASH_PREFIX);
}

/** 해시가 가리키는 카드의 slug다. 카드 해시가 아니거나 slug가 비면 null이다. */
export function logCardHashSlug(hash: string): string | null {
  const anchor = hash.replace(/^#/u, "");
  const prefix = LOG_CARD_HASH_PREFIX.slice(1);
  if (!anchor.startsWith(prefix)) return null;
  return anchor.slice(prefix.length) || null;
}
