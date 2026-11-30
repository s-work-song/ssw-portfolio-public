/**
 * 선택된 ResearchTabId에 해당하는 연구 본문 패널만 렌더링한다.
 * 탭 상태와 콘텐츠 인덱스는 상위 조정자·data/research에 위임하고, 탭마다 본문은
 * panels/ 아래 파일 하나가 맡는다. 탭 ID로 패널을 고르는 상태 기반 Strategy 패턴이며
 * 새 탭은 ID·탭 데이터·패널을 함께 확장한다.
 *
 * 서버 컴포넌트다. 연구 페이지가 탭마다 본문을 미리 그려(researchPanelElements) 클라이언트
 * 조정자(ResearchViewer)에 넘기므로, 본문 JSX는 클라이언트 JS에 실리지 않고 정적 export의
 * RSC 자료로 함께 나간다. 탭을 바꿔도 본문을 따로 내려받지 않아 해시·도구 이동이 곧바로
 * 그 탭의 DOM을 만난다.
 */
import type { ComponentType, ReactNode } from 'react';
import type { ResearchTabId } from '@/features/research/data/research';
import OverviewPanel from './panels/OverviewPanel';
import OptimizationOverviewPanel from './panels/OptimizationOverviewPanel';
import CpuSimdPanel from './panels/CpuSimdPanel';
import MemoryIoPanel from './panels/MemoryIoPanel';
import SerializationPanel from './panels/SerializationPanel';
import MetaProgrammingPanel from './panels/MetaProgrammingPanel';
import OpenWeightPanel from './panels/OpenWeightPanel';

const RESEARCH_PANELS: Readonly<Record<ResearchTabId, ComponentType>> = {
  overview: OverviewPanel,
  optimization: OptimizationOverviewPanel,
  cpu: CpuSimdPanel,
  memory: MemoryIoPanel,
  serialization: SerializationPanel,
  meta: MetaProgrammingPanel,
  'open-weight': OpenWeightPanel,
};

export default function ResearchPanels({ activeTab }: { activeTab: ResearchTabId }) {
  const Panel = RESEARCH_PANELS[activeTab];
  return (
    <div>
      <Panel />
    </div>
  );
}

/** 탭마다 미리 그린 본문이다. 서버(연구 페이지)가 만들어 ResearchViewer의 panels로 넘긴다. */
export function researchPanelElements(): Readonly<Record<ResearchTabId, ReactNode>> {
  const entries = (Object.keys(RESEARCH_PANELS) as ResearchTabId[])
    .map((tab) => [tab, <ResearchPanels key={tab} activeTab={tab} />] as const);
  return Object.fromEntries(entries) as Record<ResearchTabId, ReactNode>;
}
