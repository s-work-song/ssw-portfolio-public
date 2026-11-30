/**
 * 선택된 ResearchTabId에 해당하는 연구 본문 패널만 렌더링한다.
 * 탭 상태와 콘텐츠 인덱스는 상위 조정자·data/research에 위임하고, 탭마다 본문은
 * panels/ 아래 파일 하나가 맡는다. 탭 ID로 패널을 고르는 상태 기반 Strategy 패턴이며
 * 새 탭은 ID·탭 데이터·패널을 함께 확장한다.
 */
import type { ComponentType } from 'react';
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
