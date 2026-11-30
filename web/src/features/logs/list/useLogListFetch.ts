/**
 * 기록 목록 조회 상태다. 보기 방식·검색어가 바뀌면 공개 기록 API에 다시 묻고, 앞 요청은 취소한다.
 *
 * 응답 캐시와 실패 때 이전 목록을 보이는 규칙은 logApi(listPortfolioLogs·getRecentPortfolioLogList)가
 * 정하고, 여기서는 그 결과를 화면 상태(목록·태그·불러오는 중·오류·이전 목록 표시 중)로 옮긴다.
 * 빌드 때 받은 목록(initialList)은 첫 화면에 그리고, 런타임 캐시에는 시드로만 넣는다.
 */
import { useEffect, useState } from "react";
import {
  listPortfolioLogs,
  canUseCachedLogOnError,
  getRecentPortfolioLogList,
  invalidatePortfolioLogCache,
  rememberInitialLogList,
  type LogListResponse,
  type LogSummary,
} from "@/features/logs/api/logApi";
import type { LogResponseSnapshot } from "@/features/logs/api/logResponseCache";
import { logListRequestKey, type LogViewMode } from "./logListQuery";

export function useLogListFetch({
  ready,
  viewMode,
  appliedQuery,
  initialList,
}: {
  /** 주소 쿼리의 조건을 되살렸는지. 그 전에는 묻지 않는다. */
  ready: boolean;
  viewMode: LogViewMode;
  appliedQuery: string;
  initialList: LogResponseSnapshot<LogListResponse> | null;
}) {
  const [posts, setPosts] = useState<LogSummary[]>(initialList?.value.posts ?? []);
  const [tags, setTags] = useState<string[]>(initialList?.value.availableTags ?? []);
  const [failure, setFailure] = useState<{ requestKey: string; message: string; showingCache: boolean } | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const requestKey = logListRequestKey(viewMode, appliedQuery, retryNonce);
  const [loadedRequestKey, setLoadedRequestKey] = useState<string | null>(null);
  const isLoading = !ready || loadedRequestKey !== requestKey;
  const currentFailure = failure?.requestKey === requestKey ? failure : null;
  const loadError = currentFailure && !currentFailure.showingCache ? currentFailure.message : null;
  const showingCache = currentFailure?.showingCache ?? false;

  /** 수동 새로고침: 캐시를 무효로 하고 같은 조건으로 새로 묻는다. */
  const refreshLogs = () => {
    invalidatePortfolioLogCache();
    setRetryNonce((current) => current + 1);
  };

  useEffect(() => {
    if (initialList) rememberInitialLogList(initialList);
  }, [initialList]);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const input = {
      query: appliedQuery.trim(),
      view: viewMode,
    };
    void Promise.resolve().then(() => listPortfolioLogs(input, controller.signal))
      .then((result) => {
        if (controller.signal.aborted) return;
        setPosts(result.posts);
        setTags(result.availableTags);
        setFailure(null);
        setLoadedRequestKey(requestKey);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        const cached = canUseCachedLogOnError(error) ? getRecentPortfolioLogList(input) : null;
        setPosts(cached?.value.posts ?? []);
        if (cached) setTags(cached.value.availableTags);
        setFailure({
          requestKey,
          message: error instanceof Error ? error.message : "기록을 불러오지 못했습니다.",
          showingCache: cached !== null,
        });
        setLoadedRequestKey(requestKey);
      });
    return () => controller.abort();
  }, [appliedQuery, ready, requestKey, viewMode]);

  return { posts, tags, isLoading, loadError, showingCache, refreshLogs, requestKey, loadedRequestKey };
}
