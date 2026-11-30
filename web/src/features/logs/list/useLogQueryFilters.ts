/**
 * 기록 목록의 조건(검색어·태그·보기 방식·표시 방식) 상태다.
 *
 * - 처음 그린 다음 프레임에 주소 쿼리에서 조건을 되살리고(isLocationStateReady), 그 뒤로는
 *   useLogListLocationSync가 조건을 주소에 되쓴다.
 * - 검색어는 입력이 멈춘 뒤(LOG_SEARCH_DEBOUNCE_MS) 적용하고, 한글 조합(IME) 중에는 기다린다.
 * - 목록 표시에서 보기 방식(전체·추천 순서)을 바꾸면 결과를 잠깐 흐린 뒤 바꾼다(모션 줄이기 제외).
 * - 주소 해시가 카드(`#log-card-<slug>`)를 가리키면 그 카드가 보이도록 조건을 비운다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { shouldReduceMotion } from "@/features/settings/state/motionPreference";
import {
  LOG_SEARCH_DEBOUNCE_MS,
  logCardHashSlug,
  logListLocationHref,
  readLogListLocation,
  shouldApplySearchLater,
  withoutLogMapSelection,
  type LogDisplayMode,
  type LogViewMode,
} from "./logListQuery";

const VIEW_MODE_FADE_OUT_MS = 180;

export type LogQueryFilters = ReturnType<typeof useLogQueryFilters>;

export function useLogQueryFilters() {
  const [viewMode, setViewMode] = useState<LogViewMode>("all");
  const [displayMode, setDisplayMode] = useState<LogDisplayMode>("list");
  const [mapFilterRevision, setMapFilterRevision] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [isComposing, setIsComposing] = useState(false);
  const [isLocationStateReady, setIsLocationStateReady] = useState(false);
  const [isViewModeFading, setIsViewModeFading] = useState(false);
  const viewModeFadeTimeoutRef = useRef<number | undefined>(undefined);

  /** 보기 방식·태그를 고른다. 목록 표시에서 보기 방식이 바뀌면 흐림이 끝난 뒤 바꾼다. */
  const selectView = (nextViewMode: LogViewMode, nextTags: string[]) => {
    const applySelection = () => {
      // 필터 전환 시점에 정리해야 이전 태그가 페이드 중에 다시 저장되지 않는다.
      window.history.replaceState(window.history.state, "", withoutLogMapSelection(window.location.href));
      setMapFilterRevision((value) => value + 1);
      setViewMode(nextViewMode);
      setSelectedTags(nextTags);
    };
    if (displayMode === "map" || nextViewMode === viewMode) {
      if (viewModeFadeTimeoutRef.current !== undefined) {
        window.clearTimeout(viewModeFadeTimeoutRef.current);
        viewModeFadeTimeoutRef.current = undefined;
      }
      setIsViewModeFading(false);
      applySelection();
      return;
    }

    if (shouldReduceMotion()) {
      setIsViewModeFading(false);
      applySelection();
      return;
    }

    if (viewModeFadeTimeoutRef.current !== undefined) {
      window.clearTimeout(viewModeFadeTimeoutRef.current);
    }
    setIsViewModeFading(true);
    viewModeFadeTimeoutRef.current = window.setTimeout(() => {
      applySelection();
      viewModeFadeTimeoutRef.current = undefined;
    }, VIEW_MODE_FADE_OUT_MS);
  };

  useEffect(() => () => {
    if (viewModeFadeTimeoutRef.current !== undefined) {
      window.clearTimeout(viewModeFadeTimeoutRef.current);
    }
  }, []);

  // 주소 쿼리의 조건은 첫 그림 다음 프레임에 되살린다(정적 첫 화면과 하이드레이션을 맞춘다).
  useEffect(() => {
    const restoreFrameId = window.requestAnimationFrame(() => {
      const restored = readLogListLocation(window.location.search);
      setDisplayMode(restored.displayMode);
      setViewMode(restored.viewMode);
      setSelectedTags([...restored.selectedTags]);
      setQuery(restored.query);
      setAppliedQuery(restored.query);
      setIsComposing(false);
      setIsLocationStateReady(true);
    });

    return () => window.cancelAnimationFrame(restoreFrameId);
  }, []);

  useEffect(() => {
    if (!shouldApplySearchLater(query, appliedQuery, isComposing)) return;

    const timeoutId = window.setTimeout(() => {
      setAppliedQuery(query);
    }, LOG_SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timeoutId);
  }, [appliedQuery, isComposing, query]);

  useEffect(() => {
    const revealActionTarget = () => {
      if (!logCardHashSlug(window.location.hash)) return;
      setDisplayMode("list");
      setViewMode("all");
      setSelectedTags([]);
      setQuery("");
      setAppliedQuery("");
      setIsComposing(false);
    };
    revealActionTarget();
    window.addEventListener("hashchange", revealActionTarget);
    return () => window.removeEventListener("hashchange", revealActionTarget);
  }, []);

  /** 목록 전환이 새 보기 방식으로 정리되면 흐림을 끝낸다. */
  const finishViewModeFade = useCallback(() => setIsViewModeFading(false), []);

  /** 검색어를 비우고 곧바로 적용한다. */
  const clearSearch = () => {
    setQuery("");
    setAppliedQuery("");
    setIsComposing(false);
  };

  return {
    viewMode,
    displayMode,
    setDisplayMode,
    mapFilterRevision,
    selectedTags,
    query,
    appliedQuery,
    isComposing,
    isLocationStateReady,
    isViewModeFading,
    selectView,
    finishViewModeFade,
    /** 입력 중인 검색어를 바꾼다(적용은 입력이 멈춘 뒤). */
    changeQuery: setQuery,
    startComposition: () => setIsComposing(true),
    /** 조합이 끝난 글로 검색어를 맞춘다. 적용은 입력이 멈춘 뒤다. */
    endComposition: (value: string) => {
      setQuery(value);
      setIsComposing(false);
    },
    /** 검색 단추·Enter: 기다리지 않고 바로 적용한다. */
    submitSearch: (value: string) => {
      setQuery(value);
      setAppliedQuery(value);
      setIsComposing(false);
    },
    clearSearch,
    /** 검색과 태그·보기 방식을 처음 상태로 돌린다. */
    resetFilters: () => {
      clearSearch();
      setViewMode("all");
      setSelectedTags([]);
    },
  };
}

/**
 * 되살린 뒤의 조건을 주소 쿼리에 되쓴다. 관계도에서 결과가 비면 사라진 관계도 선택(mapTag·mapPost)도 지운다.
 * 결과(loadedRequestKey 등)는 목록 조회 쪽 값이라 따로 받는다.
 */
export function useLogListLocationSync(
  filters: Pick<LogQueryFilters, "displayMode" | "isLocationStateReady" | "query" | "selectedTags" | "viewMode">,
  result: { loadedRequestKey: string | null; requestKey: string; loadError: string | null; visibleCount: number },
) {
  const { displayMode, isLocationStateReady, query, selectedTags, viewMode } = filters;
  const { loadedRequestKey, requestKey, loadError, visibleCount } = result;
  useEffect(() => {
    if (!isLocationStateReady) return;

    // 빈 결과에서는 관계도 자체가 없으므로 여기서 사라진 선택을 정리한다.
    const clearMapSelection = displayMode === "map" && loadedRequestKey === requestKey && !loadError && visibleCount === 0;
    const nextUrl = logListLocationHref(window.location.href, { displayMode, viewMode, selectedTags, query }, clearMapSelection);
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  }, [displayMode, isLocationStateReady, query, selectedTags, viewMode, loadedRequestKey, requestKey, loadError, visibleCount]);
}
