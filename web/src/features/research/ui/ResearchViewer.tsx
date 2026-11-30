"use client";

/**
 * 연구 화면의 상태·탭·본문·후속 CTA를 조합하는 얇은 조정자 컴포넌트다.
 * 상태는 useResearchTabs, 탐색은 ResearchTabs에 위임하고, 본문은 서버가 탭마다 미리 그린
 * ResearchPanels(panels)를 받아 고른 탭 것만 보인다. 그래서 본문 JSX는 이 클라이언트 묶음에
 * 실리지 않는다. 선택된 탭 ID로 보일 본문을 고르는 상태 기반 Strategy 패턴을 사용한다.
 */
import React, { type ReactNode } from 'react';
import {
  researchOptimizationTabs,
  researchPrimaryTabFromTab,
  researchPrimaryTabs,
  researchTabs,
  type ResearchTabId,
} from '@/features/research/data/research';
import {
  CHAT_ACTION_IN_PAGE_TAB_EVENT,
  type ChatActionInPageTabDetail,
} from '@/features/chat/navigation';
import { researchTabForAnchor } from '@/features/research/navigation/researchAnchors';
import ResearchTabs from '@/features/research/ui/ResearchTabs';
import { useResearchTabs } from '@/features/research/hooks/useResearchTabs';
import { useTheme } from '@/features/settings/state/ThemeContext';
import { shouldReduceMotion } from '@/features/settings/state/motionPreference';
import { NextStepCta } from '@/components/page/NextStepCta';

const RESEARCH_PANEL_EXIT_DURATION_MS = 150;
const RESEARCH_PANEL_ENTRY_FALLBACK_MS = 600;
const RESEARCH_TAB_ATTRACTION_MS = 520;

function researchTabFromHash(hash: string): ResearchTabId | null {
  return researchTabForAnchor(decodeURIComponent(hash.replace(/^#/u, '')));
}

export default function ResearchViewer({
  panels,
}: {
  /** 탭마다 서버가 미리 그린 본문(researchPanelElements)이다. */
  panels: Readonly<Record<ResearchTabId, ReactNode>>;
}) {
  const { activeTab, selectTab } = useResearchTabs();
  const { motion, pageTransition } = useTheme();
  const [transitionDirection, setTransitionDirection] = React.useState<
    'forward' | 'backward'
  >('forward');
  const [exitingTab, setExitingTab] = React.useState<ResearchTabId | null>(
    null,
  );
  const [animatedTab, setAnimatedTab] = React.useState<ResearchTabId | null>(
    null,
  );
  const [actionTargetTab, setActionTargetTab] =
    React.useState<ResearchTabId | null>(null);
  // 대분류 강조는 대분류가 실제로 바뀔 때만 켠다. 같은 대분류 안 소분류 이동에서 다시 켜지면 강조가 겹쳐 보인다.
  const [actionTargetPrimaryTab, setActionTargetPrimaryTab] = React.useState<
    ReturnType<typeof researchPrimaryTabFromTab> | null
  >(null);
  const activeTabRef = React.useRef(activeTab);
  const transitionTimerRef = React.useRef(0);
  const entryTimerRef = React.useRef(0);
  const attractionTimerRef = React.useRef(0);

  React.useEffect(
    () => () => {
      window.clearTimeout(transitionTimerRef.current);
      window.clearTimeout(entryTimerRef.current);
      window.clearTimeout(attractionTimerRef.current);
    },
    [],
  );

  const completePanelEntry = React.useCallback(() => {
    window.clearTimeout(entryTimerRef.current);
    entryTimerRef.current = 0;
    setExitingTab(null);
    setAnimatedTab(null);
  }, []);

  const selectResearchTab = React.useCallback((targetTab: ResearchTabId) => {
    if (targetTab === activeTab) return;

    const targetHash = `#research-panel-${targetTab}`;
    // 채팅 액션의 세부 앵커는 해당 탭을 고르는 정보까지 포함한다. 이 경우
    // panel 해시로 덮어쓰지 않아야 최종 카드 위치와 새로고침 주소가 보존된다.
    if (
      window.location.hash !== targetHash &&
      researchTabFromHash(window.location.hash) !== targetTab
    ) {
      const targetUrl = new URL(window.location.href);
      targetUrl.hash = targetHash;
      window.history.replaceState(
        window.history.state,
        '',
        `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`,
      );
    }

    const currentIndex = researchTabs.findIndex((tab) => tab.id === activeTab);
    const targetIndex = researchTabs.findIndex((tab) => tab.id === targetTab);
    setTransitionDirection(
      targetIndex >= currentIndex ? 'forward' : 'backward',
    );

    if (pageTransition === 'none' || shouldReduceMotion(motion)) {
      window.clearTimeout(entryTimerRef.current);
      setAnimatedTab(null);
      selectTab(targetTab);
      return;
    }

    window.clearTimeout(transitionTimerRef.current);
    setExitingTab(activeTab);
    transitionTimerRef.current = window.setTimeout(() => {
      setAnimatedTab(targetTab);
      selectTab(targetTab);
      transitionTimerRef.current = 0;
      window.clearTimeout(entryTimerRef.current);
      entryTimerRef.current = window.setTimeout(
        completePanelEntry,
        RESEARCH_PANEL_ENTRY_FALLBACK_MS,
      );
    }, RESEARCH_PANEL_EXIT_DURATION_MS);
  }, [activeTab, completePanelEntry, motion, pageTransition, selectTab]);

  const selectResearchTabRef = React.useRef(selectResearchTab);

  React.useEffect(() => {
    selectResearchTabRef.current = selectResearchTab;
    activeTabRef.current = activeTab;
  }, [activeTab, selectResearchTab]);

  React.useEffect(() => {
    const selectHashTarget = (event?: Event) => {
      const requestedTab = researchTabFromHash(window.location.hash);
      if (!requestedTab) return;
      const requestedPrimaryTab = researchPrimaryTabFromTab(requestedTab);
      // 처음 들어올 때는 다른 페이지에서 넘어온 것이라 대분류도 강조한다.
      const primaryChanged =
        !event ||
        requestedPrimaryTab !== researchPrimaryTabFromTab(activeTabRef.current);
      window.clearTimeout(attractionTimerRef.current);
      setActionTargetTab(requestedTab);
      setActionTargetPrimaryTab(primaryChanged ? requestedPrimaryTab : null);
      attractionTimerRef.current = window.setTimeout(() => {
        attractionTimerRef.current = 0;
        setActionTargetTab(null);
        setActionTargetPrimaryTab(null);
      }, RESEARCH_TAB_ATTRACTION_MS);
      selectResearchTabRef.current(requestedTab);
    };
    // 채팅·둘러보기 이동이 이 화면의 탭을 바꾸면 탭 막대를 알려, 막대까지 올라간 뒤 탭을 바꾸게 한다.
    const answerInPageTabQuery = (event: Event) => {
      const { detail } = event as CustomEvent<ChatActionInPageTabDetail>;
      const requestedTab = researchTabFromHash(`#${detail.anchor}`);
      if (!requestedTab || requestedTab === activeTabRef.current) return;
      detail.tabBar = document.getElementById('research-experiments');
    };

    selectHashTarget();
    window.addEventListener('hashchange', selectHashTarget);
    window.addEventListener(CHAT_ACTION_IN_PAGE_TAB_EVENT, answerInPageTabQuery);
    return () => {
      window.removeEventListener('hashchange', selectHashTarget);
      window.removeEventListener(CHAT_ACTION_IN_PAGE_TAB_EVENT, answerInPageTabQuery);
    };
  }, []);

  const activePrimaryTab = researchPrimaryTabFromTab(activeTab);
  const isOptimizationSection = activePrimaryTab === 'optimization';

  const selectPrimaryResearchTab = React.useCallback(
    (targetTab: ResearchTabId) => {
      if (targetTab === activePrimaryTab) return;
      selectResearchTab(targetTab);
    },
    [activePrimaryTab, selectResearchTab],
  );

  const panelClassName = [
    'research-panel-content',
    pageTransition !== 'none' && animatedTab === activeTab
      ? `research-panel-transition-${pageTransition}`
      : '',
    exitingTab === activeTab ? 'research-panel-content-exiting' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      id="research-experiments"
      tabIndex={-1}
      style={{ display: 'flex', flexDirection: 'column', gap: '32px', scrollMarginTop: '96px' }}
    >
      <ResearchTabs
        tabs={researchPrimaryTabs}
        activeTab={activePrimaryTab}
        onSelect={selectPrimaryResearchTab}
        actionTargetTab={actionTargetPrimaryTab}
        ariaLabel="연구 대분류"
        tabIdPrefix="research-primary-tab"
        panelIdPrefix="research-section"
      />

      <div
        id={`research-section-${activePrimaryTab}`}
        role="tabpanel"
        aria-labelledby={`research-primary-tab-${activePrimaryTab}`}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: isOptimizationSection ? '20px' : 0,
          minWidth: 0,
        }}
      >
        {isOptimizationSection && (
          <ResearchTabs
            tabs={researchOptimizationTabs}
            activeTab={activeTab}
            onSelect={selectResearchTab}
            actionTargetTab={actionTargetTab}
            ariaLabel="성능 최적화 세부 주제"
            tabIdPrefix="research-optimization-tab"
            panelIdPrefix="research-panel"
            variant="secondary"
          />
        )}

        <div className="research-panel-transition-viewport">
          <div
            key={activeTab}
            id={`research-panel-${activeTab}`}
            className={panelClassName}
            role={isOptimizationSection ? 'tabpanel' : undefined}
            aria-labelledby={
              isOptimizationSection
                ? `research-optimization-tab-${activeTab}`
                : undefined
            }
            data-page-transition={pageTransition}
            data-page-direction={transitionDirection}
            onAnimationEnd={(event) => {
              if (
                event.currentTarget === event.target &&
                exitingTab !== activeTab
              ) {
                completePanelEntry();
              }
            }}
          >
            {panels[activeTab]}
          </div>
        </div>
      </div>

      {/* 예전부터 표면 표식 없이 그려 시즌 썰매가 첫 패널로 잡지 않는다(통일 후보). */}
      <NextStepCta
        variant="compact"
        panelMarker={false}
        title="AI·SI(Super Intelligence, 초지능) 활용 단계 살펴보기"
        description="채팅부터 여러 에이전트의 협업까지, 나와 우리 팀·조직의 AI·SI 활용 단계를 살펴보세요."
        href="/about-me/ai-workflow/"
        label="AI·SI 활용 단계 확인하기"
      />
    </div>
  );
}
