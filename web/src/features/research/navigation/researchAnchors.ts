/**
 * 연구 페이지의 앵커(HTML id)가 어느 탭에 속하는지 정하는 순수 모듈이다.
 *
 * 연구 화면(해시로 탭 열기)과 외부 도구 쪽 화면 상태 보고(`webmcp/portfolioView`)가
 * 이 표 하나를 쓴다. 탭 이름은 화면의 탭 id(`ResearchTabId`) 체계로만 적고, 도구가
 * 보고하는 이름(timeline·tools 등)으로 바꾸는 일은 도구 쪽에서 한다.
 *
 * 값 import에 `.ts` 확장자를 붙인 이유: 이 모듈을 쓰는 `portfolioView`를 Node가
 * 직접 불러 쓴다(테스트·비공개 저장소의 점검 스크립트).
 */
import { researchTabs, type ResearchTabId } from '../data/research.ts';
import { PORTFOLIO_RESEARCH_YEARS } from '../../portfolio-tools/view.ts';

/** 탭 패널 하나를 가리키는 앵커의 머리다. 뒤에 탭 id가 붙는다(`research-panel-cpu`). */
export const RESEARCH_PANEL_ANCHOR_PREFIX = 'research-panel-';

/** 탭 안의 절 앵커에서 그 절이 있는 탭으로 가는 표다. 연도 앵커는 아래에서 덧붙인다. */
const RESEARCH_SECTION_ANCHOR_TABS = {
  'research-timeline-overview': 'overview',
  'research-timeline': 'overview',
  'research-optimization-overview': 'optimization',
  'research-optimization-caution': 'optimization',
  'research-benchmark-code': 'optimization',
  'research-csharp-optimization': 'optimization',
  'research-cpu-simd': 'cpu',
  'research-counting-sort': 'cpu',
  'research-memory-layout': 'memory',
  'research-memory-mmf': 'memory',
  'research-serialization-packing': 'serialization',
  'research-serialization-bandwidth': 'serialization',
  'research-tools-ai': 'meta',
  'research-ai-verification': 'meta',
  'research-chatbot-architecture': 'open-weight',
  'research-training-data': 'open-weight',
  'research-training-line': 'open-weight',
  'research-training-examples': 'open-weight',
} as const satisfies Record<string, ResearchTabId>;

/** 절 앵커와 연구 여정의 연도 앵커(`research-year-2024`)를 합친 표다. 연도는 모두 이력 탭에 있다. */
const RESEARCH_ANCHOR_TABS: Readonly<Record<string, ResearchTabId>> = {
  ...RESEARCH_SECTION_ANCHOR_TABS,
  ...Object.fromEntries(PORTFOLIO_RESEARCH_YEARS.map((year) => [`research-year-${year}`, 'overview'])),
};

/** 값이 연구 탭 id인지 본다. `constructor` 같은 프로토타입 키는 걸러진다. */
export function isResearchTabId(value: string): value is ResearchTabId {
  return researchTabs.some(({ id }) => id === value);
}

/**
 * 앵커가 속한 연구 탭을 찾는다. 절·연도 앵커는 표로, 탭 패널 앵커는 머리 뒤의
 * 탭 id로 찾는다. 연구 페이지에 없는 앵커는 null이다.
 */
export function researchTabForAnchor(anchor: string): ResearchTabId | null {
  if (Object.hasOwn(RESEARCH_ANCHOR_TABS, anchor)) return RESEARCH_ANCHOR_TABS[anchor];
  if (!anchor.startsWith(RESEARCH_PANEL_ANCHOR_PREFIX)) return null;
  const tab = anchor.slice(RESEARCH_PANEL_ANCHOR_PREFIX.length);
  return isResearchTabId(tab) ? tab : null;
}
