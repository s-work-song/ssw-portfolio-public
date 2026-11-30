'use client';

/**
 * CareerItem 계약을 받아 경력·연구 항목을 여러 타임라인 배치로 표현한다.
 * 데이터 내용에는 관여하지 않고 배치 선택, 상세 펼침 상태만 관리한다.
 * layoutMode는 같은 데이터를 교체 가능한 배치로 투영하는 Strategy 선택이며, 좁은 props 계약으로
 * 데이터 모듈과 DIP를 유지한다.
 *
 * 휴대폰 너비(768px 이하)에서는 늘 "한 방향" 배치로 보인다. 이 강제는 JS 판정이 아니라
 * CareerTimeline.module.css의 미디어 쿼리가 맡아, 정적 HTML의 첫 페인트부터 화면 너비에 맞는 배치가
 * 나오고 하이드레이션 뒤에 배치가 바뀌지 않는다. 배치마다 다른 모양도 모두 그 CSS에 있다.
 */
import React from 'react';
import { cardClassName } from '@/components/surface/Surface';
import { RadioGroup, RadioItem } from '@/components/ui/RadioGroup';
import { AskAiButton } from '@/features/chat';
import {
  consumePortfolioResearchDetailsRequest,
  PORTFOLIO_RESEARCH_DETAILS_EVENT,
  portfolioResearchDetailsRequestFrom,
  type PortfolioResearchDetailsRequest,
  type PortfolioResearchYear,
} from '@/features/webmcp/portfolioView';
import type { CareerItem, TimelineDescription } from '@/types/career';
import styles from './CareerTimeline.module.css';

type LayoutMode = 'right' | 'alternate' | 'center_period' | 'center_item';

const LAYOUT_MODES: readonly { value: LayoutMode; label: string }[] = [
  { value: 'right', label: '한 방향' },
  { value: 'alternate', label: '지그재그 (연도별)' },
  { value: 'center_period', label: '중심선 (연도별)' },
  { value: 'center_item', label: '중심선 (개별)' },
];

/** 휴대폰 배치(한 방향 고정)와 같은 기준이다. 렌더가 아니라 입력 처리 때만 본다. */
const NARROW_QUERY = '(max-width: 768px)';
const isNarrowViewport = () => window.matchMedia(NARROW_QUERY).matches;

/** 지그재그 배치의 이음선 끝 위치(%)다. 기둥선은 끝단에 가깝게 둔다. */
const EDGE_PERCENT = 6;

/** 항목 색을 연도 머리·카드 줄에 심는다. 옅은 바탕·테두리는 CSS가 color-mix로 섞는다. */
const periodColorStyle = (color: string) => ({ '--period-color': color }) as React.CSSProperties;

export default function CareerTimeline({ items }: { items: CareerItem[] }) {
  const [layoutMode, setLayoutMode] = React.useState<LayoutMode>('center_period');
  const [pinnedCards, setPinnedCards] = React.useState<Record<number, boolean>>({});
  const [hoveredCardIndex, setHoveredCardIndex] = React.useState<number | null>(null);
  const [focusedCardIndex, setFocusedCardIndex] = React.useState<number | null>(null);

  const hasCardDetails = React.useCallback((item: CareerItem) => {
    if (typeof item.desc === 'string') return item.desc.trim().length > 0;
    return item.desc.some(
      ({ summary, details }) =>
        summary.trim().length > 0 || Boolean(details?.length),
    );
  }, []);

  const expandableCardIndices = React.useMemo(
    () =>
      items.flatMap((item, index) =>
        hasCardDetails(item) ? [index] : [],
      ),
    [hasCardDetails, items],
  );

  const isAllExpanded =
    expandableCardIndices.length > 0 &&
    expandableCardIndices.every((index) => pinnedCards[index]);

  const toggleCardPin = (cardIndex: number) => {
    setFocusedCardIndex((current) => current === cardIndex ? null : current);
    if (isNarrowViewport()) {
      setHoveredCardIndex(null);
    }
    setPinnedCards((current) => ({
      ...current,
      [cardIndex]: !current[cardIndex],
    }));
  };

  const setAllExpanded = React.useCallback((expanded: boolean) => {
    setHoveredCardIndex(null);
    setFocusedCardIndex(null);
    setPinnedCards(
      expanded
        ? Object.fromEntries(
            expandableCardIndices.map((index) => [index, true]),
          )
        : {},
    );
  }, [expandableCardIndices]);

  const setResearchYearExpanded = React.useCallback((
    year: PortfolioResearchYear,
    expanded: boolean,
  ) => {
    setHoveredCardIndex(null);
    setFocusedCardIndex(null);
    setPinnedCards((current) => {
      const next = { ...current };
      items.forEach((item, index) => {
        if ((item.year ?? item.period.match(/\d{4}/u)?.[0]) !== year) return;
        if (expanded && hasCardDetails(item)) {
          next[index] = true;
        } else {
          delete next[index];
        }
      });
      return next;
    });
  }, [hasCardDetails, items]);

  React.useEffect(() => {
    const applyRequest = (request: PortfolioResearchDetailsRequest) => {
      if (request.year) {
        setResearchYearExpanded(request.year, request.mode === 'expand');
        return;
      }
      setAllExpanded(request.mode === 'expand');
    };
    const handleDetailsControl = (rawEvent: Event) => {
      const event = rawEvent as CustomEvent<Partial<PortfolioResearchDetailsRequest>>;
      if (event.detail?.mode !== 'expand' && event.detail?.mode !== 'collapse') {
        return;
      }
      // 저장소가 막힌 환경에서는 저장된 지시가 없으므로 이벤트에 실린 지시를 대신 쓴다.
      const request = consumePortfolioResearchDetailsRequest() ?? portfolioResearchDetailsRequestFrom(event.detail);
      if (request) applyRequest(request);
    };

    window.addEventListener(
      PORTFOLIO_RESEARCH_DETAILS_EVENT,
      handleDetailsControl,
    );
    const pendingRequest = consumePortfolioResearchDetailsRequest();
    if (pendingRequest) applyRequest(pendingRequest);
    return () => {
      window.removeEventListener(
        PORTFOLIO_RESEARCH_DETAILS_EVENT,
        handleDetailsControl,
      );
    };
  }, [setAllExpanded, setResearchYearExpanded]);

  const expandPeriod = (period: string) => {
    setPinnedCards((current) => {
      const next = { ...current };
      items.forEach((item, index) => {
        if (item.period === period && hasCardDetails(item)) {
          next[index] = true;
        }
      });
      return next;
    });
  };

  const collapsePeriod = (period: string) => {
    setPinnedCards((current) => {
      const next = { ...current };
      items.forEach((item, index) => {
        if (item.period === period) {
          delete next[index];
        }
      });
      return next;
    });
  };

  const isPeriodAnyExpanded = (period: string) =>
    items.some(
      (item, index) =>
        item.period === period &&
        hasCardDetails(item) &&
        Boolean(pinnedCards[index]),
    );

  const itemGroupIndices = React.useMemo(() => {
    let gIdx = -1;
    return items.map((item, i) => {
      if (i === 0 || items[i - 1].period !== item.period) gIdx++;
      return gIdx;
    });
  }, [items]);

  // ──────────── 공통 헬퍼: 연도 펼치기·접기 단추 ────────────
  const renderToggleButton = (period: string) => {
    const isAnyOpen = isPeriodAnyExpanded(period);
    return (
      <button
        className={`timeline-control-button ${styles.periodToggle}`}
        type="button"
        onClick={() => isAnyOpen ? collapsePeriod(period) : expandPeriod(period)}
        aria-label={`${period} 카드 상세 ${isAnyOpen ? '모두 접기' : '모두 펼치기'}`}
        data-open={isAnyOpen ? 'true' : undefined}
      >
        <span>{isAnyOpen ? '연도 상세 접기 ▲' : '연도 상세 펼치기 ▼'}</span>
      </button>
    );
  };

  // ──────────── 공통 헬퍼: 펼친 카드의 설명 목록 ────────────
  const renderDescItems = (descItems: TimelineDescription[]) => (
    <div className={styles.details}>
      {descItems.map((descItem, dIdx) => (
        <div key={dIdx} className={styles.detail}>
          {descItem.summary && (
            <p className={styles.summary}>
              {descItem.summary}
            </p>
          )}
          {descItem.details && descItem.details.length > 0 && (
            <ul className={styles.bullets}>
              {descItem.details.map((bullet, idx) => (
                <li key={idx}>{bullet}</li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );

  const isAlternate = layoutMode === 'alternate';
  const isCenter = layoutMode.startsWith('center');

  return (
    <div className={styles.timeline} data-layout={layoutMode}>

      {/* ── 전체 상세 및 레이아웃 모드 토글 ── */}
      <div className={styles.controls}>
        <div className={styles.controlStack}>
          {/* 배치 선택은 넓은 화면에서만 보인다. 방향키로 배치를 옮겨 고른다(공용 RadioGroup). */}
          <RadioGroup value={layoutMode} aria-label="타임라인 배치" className={styles.layoutPicker}>
            {LAYOUT_MODES.map((mode) => (
              <RadioItem
                className={`timeline-control-button ${styles.layoutOption}`}
                key={mode.value}
                value={mode.value}
                type="button"
                onClick={() => setLayoutMode(mode.value)}
                role="radio"
                aria-checked={layoutMode === mode.value}
              >
                {mode.label}
              </RadioItem>
            ))}
          </RadioGroup>
          <button
            className={`timeline-control-button ${styles.expandAll}`}
            type="button"
            onClick={() => setAllExpanded(!isAllExpanded)}
            aria-expanded={isAllExpanded}
          >
            {isAllExpanded ? '전체 상세 접기 ▲' : '전체 상세 펼치기 ▼'}
          </button>
        </div>
      </div>

      {/* ── 한 방향 보기: 고정 세로선(휴대폰은 늘 이 배치) ── */}
      <div className={styles.axisRight} />

      {/* ── 중심선 교차 보기: 고정 세로선 ── */}
      {isCenter && <div className={styles.axisCenter} />}

      {items.map((item, i) => {
        const showPeriodHeader = i === 0 || items[i - 1].period !== item.period;
        const accentColor = item.color || 'var(--accent, #6366f1)';
        const periodYear = item.year ?? item.period.match(/\d{4}/u)?.[0];
        const periodAnchorId = showPeriodHeader && periodYear
          ? `research-year-${periodYear}`
          : undefined;

        let descItems: TimelineDescription[] = [];
        if (typeof item.desc === 'string') {
          descItems = [{ summary: item.desc, details: [] }];
        } else if (Array.isArray(item.desc)) {
          descItems = item.desc as TimelineDescription[];
        }
        const hasDetails = hasCardDetails(item);
        const isCardPinned = Boolean(pinnedCards[i]);
        const isCardExpanded =
          isCardPinned ||
          focusedCardIndex === i ||
          hoveredCardIndex === i;
        const detailId = `timeline-card-detail-${i}`;

        const gIdx = itemGroupIndices[i];
        const isLeft = isAlternate && gIdx % 2 === 1;
        const isPrevLeft = isAlternate && (gIdx - 1) % 2 === 1;
        const isCenterLeft = layoutMode === 'center_item' ? i % 2 === 0 : gIdx % 2 !== 0;
        const side = isAlternate ? (isLeft ? 'left' : 'right') : isCenter ? (isCenterLeft ? 'left' : 'right') : undefined;

        // 지그재그 이음선의 시작·끝 위치(viewBox 0~1000 기준)
        const startXCoord = isPrevLeft ? (100 - EDGE_PERCENT) * 10 : EDGE_PERCENT * 10;
        const endXCoord = isLeft ? (100 - EDGE_PERCENT) * 10 : EDGE_PERCENT * 10;
        const direction = endXCoord > 500 ? -1 : 1;
        const lineY = item.periodDesc ? 90 : 50;

        const badge = (
          <div id={periodAnchorId} tabIndex={periodAnchorId ? -1 : undefined} className={styles.badge}>
            {item.period}
          </div>
        );

        return (
          <React.Fragment key={i}>

            {/* ════════════════════════════════════════════════════════
                [연도 머리] 한 방향 배치가 기본이고, 넓은 화면에서는 고른 배치 모양을 CSS가 덧씌운다.
               ════════════════════════════════════════════════════════ */}
            {showPeriodHeader && (
              <div
                className={styles.header}
                style={periodColorStyle(accentColor)}
                data-first={i === 0 ? 'true' : undefined}
                data-described={item.periodDesc ? 'true' : undefined}
                data-turn={isPrevLeft ? 'low' : undefined}
              >
                {/* 지그재그: 이후 연도의 Z자 이음선(양끝 마커 도트는 생략) */}
                {isAlternate && i > 0 && (
                  <svg className={`${styles.altOnly} ${styles.connector}`} viewBox="0 0 1000 160" preserveAspectRatio="none">
                    <path
                      d={[
                        `M ${startXCoord} 0`,
                        `L ${startXCoord} ${lineY - 20}`,
                        `Q ${startXCoord} ${lineY}, ${startXCoord > 500 ? startXCoord - 20 : startXCoord + 20} ${lineY}`,
                        `L ${endXCoord > 500 ? endXCoord - 20 : endXCoord + 20} ${lineY}`,
                        `Q ${endXCoord} ${lineY}, ${endXCoord} ${lineY + 20}`,
                        `L ${endXCoord} 160`
                      ].join(' ')}
                      fill="none" stroke="var(--border)" strokeWidth="2"
                    />
                  </svg>
                )}
                {/* 지그재그: 첫 연도 위에서 내려오는 짧은 선 */}
                {isAlternate && i === 0 && <div className={`${styles.altOnly} ${styles.firstLineTop}`} />}

                {/* 한 방향 배치의 연도 표시 점 */}
                <div className={styles.headerDot} />

                <div className={styles.headerLabel}>
                  <div className={styles.badgeSlot}>{badge}</div>
                  {item.periodDesc && (
                    <div className={styles.periodDescription}>
                      <span className={styles.dash}>— </span>{item.periodDesc}
                    </div>
                  )}
                </div>

                {/* 지그재그: 첫 연도 아래로 갈라지는 이음선 */}
                {isAlternate && i === 0 && <div className={`${styles.altOnly} ${styles.firstLineMiddle}`} />}
                {isAlternate && i === 0 && (
                  <svg
                    className={`${styles.altOnly} ${styles.firstConnector}`}
                    viewBox="0 0 1000 80"
                    preserveAspectRatio="none"
                  >
                    <path
                      d={[
                        'M 500 0',
                        `L 500 10`,
                        `Q 500 30, ${500 - 20 * direction} 30`,
                        `L ${endXCoord + 20 * direction} 30`,
                        `Q ${endXCoord} 30, ${endXCoord} 50`,
                        `L ${endXCoord} 80`
                      ].join(' ')}
                      fill="none"
                      stroke="var(--border)"
                      strokeWidth="2"
                    />
                  </svg>
                )}

                {/* 토글 버튼(지그재그에서는 가로선과 겹치지 않게 빈 공간에 둔다) */}
                <div className={styles.toggleSlot}>
                  {renderToggleButton(item.period)}
                </div>
              </div>
            )}

            {/* ════════════════════════════════════════════════════════
                [카드 배치 컨테이너]
               ════════════════════════════════════════════════════════ */}
            <div className={styles.row} style={periodColorStyle(accentColor)} data-side={side}>

              {/* 지그재그: 카드 영역 세로 기둥선(1px 어긋남 보정으로 SVG 선과 중앙을 맞춘다) */}
              {isAlternate && <div className={`${styles.altOnly} ${styles.pillar}`} />}

              {/* 중심선 교차 보기: 도트와 카드를 연결하는 짧은 가로선 */}
              {isCenter && <div className={styles.centerLink} />}

              {/* 카드 연결 도트 */}
              <div className={styles.rowDot}>
                <div className={styles.rowDotCore} />
              </div>

              {/* 카드 */}
              <div className={cardClassName({ raised: true }, `hover-timeline-card ${styles.card}`)} data-research-year={periodYear}
                tabIndex={hasDetails ? 0 : undefined}
                onFocus={(event) => {
                  if (hasDetails && event.target === event.currentTarget) {
                    setFocusedCardIndex(i);
                  }
                }}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    setFocusedCardIndex((current) => current === i ? null : current);
                  }
                }}
                onClick={(event) => {
                  if (
                    hasDetails &&
                    event.target instanceof Element &&
                    !event.target.closest('button, a, input, select, textarea')
                  ) {
                    event.currentTarget.focus({ preventScroll: true });
                  }
                }}
                onPointerEnter={(event) => {
                  // 휴대폰 배치에서는 포인터를 올려 미리 펼치지 않는다.
                  if (event.pointerType === 'mouse' && hasDetails && !isNarrowViewport()) {
                    setHoveredCardIndex(i);
                  }
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === 'mouse') {
                    setHoveredCardIndex((current) => current === i ? null : current);
                  }
                }}
              >
                {/* 제목 행 */}
                <div className={styles.titleRow}>
                  <h4 className={styles.role}>
                    {item.role}
                  </h4>
                  <span className={styles.periodTag}>
                    {item.period}
                  </span>
                  {item.org && <span className={styles.organization}>{item.org}</span>}
                  {item.tags && item.tags.length > 0 && (
                    <div className={styles.tags}>
                      {item.tags.map(tag => (
                        <span key={tag} className={styles.tag}>{tag}</span>
                      ))}
                    </div>
                  )}
                </div>

                <div className={styles.actions}>
                  <AskAiButton
                    question={`연구 경험의 「${item.role}」 항목을 배경, 수행 내용, 검증 결과 중심으로 자세히 설명해 주세요.`}
                  />
                  {hasDetails && (
                    <button
                      type="button"
                      className={styles.pin}
                      onClick={() => toggleCardPin(i)}
                      aria-expanded={isCardExpanded}
                      aria-pressed={isCardPinned}
                      aria-controls={detailId}
                      aria-label={isCardPinned ? '상세 고정 해제' : '상세 고정'}
                    >
                      {isCardPinned ? '고정 해제' : '상세 고정'}
                    </button>
                  )}
                </div>

                {/* 포인터를 올리거나 카드에 포커스하면 미리 열리고, 버튼으로 고정하면 포커스가 벗어나도 유지한다. */}
                {hasDetails && (
                  <div
                    id={detailId}
                    className={`timeline-card-detail${isCardExpanded ? ' is-open' : ''}`}
                    aria-hidden={!isCardExpanded}
                  >
                    <div className="timeline-card-detail-inner">
                      <div className="timeline-card-detail-content">
                        {renderDescItems(descItems)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

          </React.Fragment>
        );
      })}
    </div>
  );
}
