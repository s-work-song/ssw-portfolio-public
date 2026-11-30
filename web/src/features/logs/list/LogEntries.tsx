"use client";

/**
 * 기록 목록 화면이다. 조건(useLogQueryFilters)·조회(useLogListFetch)·카드 전환(useLogListTransitions)은
 * 각 훅이 맡고, 이 컴포넌트는 그 결과로 도구 막대·결과 목록·관계도를 그리기만 한다.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import dynamic from "next/dynamic";
import type { LogListResponse } from "@/features/logs/api/logApi";
import type { LogResponseSnapshot } from "@/features/logs/api/logResponseCache";
import { AskAiButton } from "@/features/chat";
import styles from "./LogEntries.module.css";
import LogReadingLink from "../navigation/LogReadingLink";
import { useLogListReturn } from "../navigation/useLogListReturn";
import { filterLogPosts, toggleLogTag } from "./logListQuery";
import { logListItemPhase } from "./logListTransition";
import { useLogListLocationSync, useLogQueryFilters } from "./useLogQueryFilters";
import { useLogListFetch } from "./useLogListFetch";
import { useLogListTransitions } from "./useLogListTransitions";

const LogRelationshipMap = dynamic(() => import("../map/LogRelationshipMap"), {
  ssr: false,
  loading: () => <p role="status">관계도를 준비하고 있습니다.</p>,
});

/** 관계도를 불러오는 동안 자리를 지키도록, 관계도가 보이던 결과 영역의 높이를 잰다. */
function useMeasuredHeight(ref: RefObject<HTMLElement | null>, active: boolean) {
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    if (!active || !ref.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.height > 0) setHeight(entry.contentRect.height);
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [active, ref]);
  return height;
}

/** initialList는 빌드 때 받은 목록이다. 첫 화면에 바로 그려 뒤늦게 도착한 목록이 화면을 밀지 않게 한다. */
export default function LogEntries({ initialList = null }: { initialList?: LogResponseSnapshot<LogListResponse> | null }) {
  const filters = useLogQueryFilters();
  const {
    viewMode, displayMode, setDisplayMode, mapFilterRevision, selectedTags, query, appliedQuery, isComposing,
    isLocationStateReady, isViewModeFading, selectView,
  } = filters;
  const { posts, tags, isLoading, loadError, showingCache, refreshLogs, requestKey, loadedRequestKey } = useLogListFetch({
    ready: isLocationStateReady, viewMode, appliedQuery, initialList,
  });
  const visiblePosts = useMemo(() => filterLogPosts(posts, selectedTags, viewMode), [posts, selectedTags, viewMode]);
  useLogListLocationSync(filters, { loadedRequestKey, requestKey, loadError, visibleCount: visiblePosts.length });
  const { renderedPosts, phases, settled: listSettled } = useLogListTransitions(visiblePosts, {
    posts, viewMode, selectedTags, appliedQuery, onViewModeSettled: filters.finishViewModeFade,
  });
  const visibleSlugs = useMemo(() => visiblePosts.map(({ slug }) => slug), [visiblePosts]);
  // 이미 연 글에서 목록으로 돌아오면 조건 복원·조회·카드 배치가 모두 끝난 뒤 그 카드로 돌아간다.
  useLogListReturn(isLocationStateReady && !isLoading && !loadError && !isViewModeFading
    && (displayMode === "map" || listSettled), displayMode, visibleSlugs);
  const resultsRef = useRef<HTMLDivElement>(null);
  const mapHeight = useMeasuredHeight(resultsRef, displayMode === "map" && !isLoading);

  return (
    <section
      id="log-entries"
      tabIndex={-1}
      className={styles.section}
      aria-labelledby="log-entries-title"
    >
      <div className={styles.toolbar}>
        <div
          id="log-entries-heading"
          className={styles.toolbarTitle}
          tabIndex={-1}
          data-guided-tour-target="log-entries-heading"
        >
          <p className={styles.eyebrow}>ARCHIVE</p>
          <h2 id="log-entries-title" className={styles.heading}>전체 기록</h2>
          <div className={styles.viewSwitch} aria-label="기록 표시 방식">
            <button type="button" aria-pressed={displayMode === "list"} onClick={() => setDisplayMode("list")}>목록</button>
            <button type="button" aria-pressed={displayMode === "map"} onClick={() => setDisplayMode("map")}>관계도</button>
          </div>
        </div>

        <div className={styles.toolbarControls}>
          <div className={styles.searchRow}>
            <form
              className={styles.searchForm}
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                filters.submitSearch(String(
                  new FormData(event.currentTarget).get("query") ?? "",
                ));
              }}
            >
              <div className={styles.searchBox}>
                <label htmlFor="log-search" className={styles.visuallyHidden}>
                  기록 제목과 내용 검색
                </label>
                <svg
                  className={styles.searchIcon}
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  id="log-search"
                  name="query"
                  className={styles.searchInput}
                  type="search"
                  value={query}
                  onChange={(event) => {
                    filters.changeQuery(event.target.value);
                  }}
                  onCompositionStart={filters.startComposition}
                  onCompositionEnd={(event) => {
                    filters.endComposition(event.currentTarget.value);
                  }}
                  placeholder="제목과 내용 검색"
                  autoComplete="off"
                />
                {query.length > 0 && (
                  <button
                    type="button"
                    className={styles.clearSearch}
                    onClick={filters.clearSearch}
                    aria-label="검색어 지우기"
                  >
                    ×
                  </button>
                )}
              </div>
              <button type="submit" className={styles.searchSubmit}>
                검색
              </button>
            </form>
            <div className={styles.resultStatus}>
              <p
                className={styles.resultCount}
                aria-live="polite"
                aria-busy={isLoading || isComposing || query !== appliedQuery}
              >
                {viewMode === "recommended" ? "추천 순서 · " : ""}
                {isLoading ? "불러오는 중" : loadError ? "불러오지 못함"
                  : showingCache ? `${visiblePosts.length}개 기록 · 갱신 실패, 이전 목록 표시 중`
                    : `${visiblePosts.length}개 기록`}
              </p>
              <button type="button" className={styles.refreshButton} onClick={refreshLogs}
                disabled={isLoading} aria-label="기록 목록 새로고침" title="최신 기록을 다시 가져옵니다">
                새로고침
              </button>
            </div>
          </div>

          {tags.length > 0 && (
            <div className={styles.filters} aria-label="기록 보기 방식 및 태그 필터, 태그는 여러 개 고를 수 있음">
              <button
                type="button"
                className={
                  viewMode === "all" && selectedTags.length === 0
                    ? styles.filterActive
                    : styles.filter
                }
                aria-pressed={viewMode === "all" && selectedTags.length === 0}
                disabled={isViewModeFading}
                onClick={() => {
                  selectView("all", []);
                }}
              >
                전체
              </button>
              <button
                type="button"
                className={viewMode === "recommended" ? styles.filterActive : styles.filter}
                aria-pressed={viewMode === "recommended"}
                disabled={isViewModeFading}
                onClick={() => {
                  selectView("recommended", []);
                }}
              >
                추천 순서
              </button>
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={selectedTags.includes(tag) ? styles.filterActive : styles.filter}
                  aria-pressed={selectedTags.includes(tag)}
                  disabled={isViewModeFading}
                  onClick={() => {
                    selectView("all", toggleLogTag(selectedTags, tag));
                  }}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        ref={resultsRef}
        className={`${styles.resultsTransition}${
          isViewModeFading ? ` ${styles.resultsTransitionHidden}` : ""
        }`}
        aria-busy={isViewModeFading || isLoading}
      >
        {viewMode === "recommended" && !(displayMode === "map" && isLoading) && (
          <div className={styles.recommendedIntro} role="note">
            <span>RECOMMENDED READING</span>
            <p>개발을 시작한 배경과 개발에 대한 관점, 현재 AI·SI 에이전트를 활용하기까지의 과정을 따라가는 추천 순서입니다.</p>
          </div>
        )}

        {isLoading && (displayMode === "map" ? visiblePosts.length === 0 : renderedPosts.length === 0) ? (
          <div className={`${styles.empty}${displayMode === "map" ? ` ${styles.mapLoading}` : ""}`}
            style={{ minHeight: displayMode === "map" ? mapHeight : undefined }} role="status">
            <p>기록을 불러오고 있습니다.</p>
          </div>
        ) : loadError ? (
          <div className={styles.empty} role="alert">
            <p>{loadError}</p>
            <button
              type="button"
              onClick={refreshLogs}
            >
              다시 불러오기
            </button>
          </div>
        ) : (displayMode === "map" ? visiblePosts : renderedPosts).length === 0 ? (
          <div className={styles.empty}>
            <p>
              {showingCache ? "마지막으로 불러온 목록에서 현재 조건에 맞는 기록이 없습니다."
                : appliedQuery.trim()
                ? `“${appliedQuery.trim()}”에 해당하는 기록이 없습니다.`
                : viewMode === "recommended"
                  ? "추천 순서에 등록된 기록이 없습니다."
                  : "선택한 태그의 기록이 없습니다."}
            </p>
            <button
              type="button"
              onClick={filters.resetFilters}
            >
              검색과 태그 초기화
            </button>
          </div>
        ) : displayMode === "map" ? (
          <LogRelationshipMap
            key={JSON.stringify([mapFilterRevision, selectedTags, viewMode, visiblePosts.map((post) => post.slug).sort()])}
            posts={visiblePosts}
            filterTag={selectedTags.length === 1 ? selectedTags[0] : null}
            selectFilterTag={(tag) => selectView("all", tag ? [tag] : [])}
          />
        ) : (
          <div className={styles.list}>
            {renderedPosts.map(({ slug, title, date, tags: postTags, summary }, index) => {
            const phase = logListItemPhase(phases, slug);
            return (
            <div
              key={slug}
              className={`${styles.resultItem}${
                phase.animating ? ` ${styles.resultItemAnimating}` : ""
              }${phase.longPhase ? ` ${styles.resultItemLongPhase}` : ""}${
                phase.hidden ? ` ${styles.resultItemHidden}` : ""
              }${
                phase.collapsed ? ` ${styles.resultItemCollapsed}` : ""
              }`}
            >
              <div className={styles.resultItemInner}>
                <article
                  id={`log-card-${slug}`}
                  className={styles.card}
                  tabIndex={-1}
                >
                  <div className={styles.cardMeta}>
                    {(postTags?.length ?? 0) > 0 && (
                      <div className={styles.tagList} aria-label="글 태그">
                        {postTags?.map((tag) => <span key={tag}>#{tag}</span>)}
                      </div>
                    )}
                    {viewMode === "recommended" ? (
                      <span className={styles.recommendedOrder}>
                        추천 {String(index + 1).padStart(2, "0")}
                      </span>
                    ) : (
                      date && <time>{date}</time>
                    )}
                  </div>

                  <div className={styles.cardContent}>
                    <LogReadingLink slug={slug} className={styles.cardLink}>
                      <h3>{title}</h3>
                      {summary && <p>{summary}</p>}
                    </LogReadingLink>

                    <div className={styles.actions}>
                      <AskAiButton
                        className={styles.askAction}
                        reserveSpaceWhileChecking={false}
                        guidedTourTarget={
                          slug === "ask-ai-for-options-before-implementation"
                            ? "log-ai-options-ask-ai"
                            : undefined
                        }
                        question={`기록 「${title}」의 핵심 내용과 이 경험에서 얻은 관점을 자세히 설명해 주세요.`}
                      />
                      <LogReadingLink slug={slug} className={styles.readLink}>
                        기록 읽기
                      </LogReadingLink>
                    </div>
                  </div>
                </article>
              </div>
            </div>
            );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
