import assert from 'node:assert/strict';
import test from 'node:test';
import { researchTabSelectionRequest } from '../../../../src/features/research/model/researchTabSelectionPolicy.ts';
import { researchOptimizationTabs, researchPrimaryTabs } from '../../../../src/features/research/data/research.ts';
import { loadTsxModule } from '../../../support/tsxModule.mjs';
import { recordingRuntime, renderRecorded } from '../../../support/recordedRender.mjs';

// Radix 탭 부품은 위 단계 node_modules의 다른 React 사본을 써서, 받은 값을 남기고 자식만 그리는 틀로 둔다.
function TabsRoot({ children }) { return children; }
function TabsList({ children }) { return children; }
function TabsTrigger({ children }) { return children; }
function TabsContent() { return null; }
const ResearchTabs = loadTsxModule('features/research/ui/ResearchTabs.tsx', { stubs: {
  'react/jsx-runtime': recordingRuntime,
  '@radix-ui/react-tabs': { Root: TabsRoot, List: TabsList, Trigger: TabsTrigger, Content: TabsContent },
} }).default;
const renderTabs = (props) => renderRecorded(ResearchTabs, props);

test('Radix 입력과 뒤따르는 click은 확정 전 같은 선택 요청 하나로 합친다', () => {
  const pending = researchTabSelectionRequest('overview', 'optimization', null);
  assert.deepEqual(pending, { activeTab: 'overview', targetTab: 'optimization' });
  assert.equal(researchTabSelectionRequest('overview', 'optimization', pending), null);
  assert.equal(researchTabSelectionRequest('overview', 'overview', pending), null);
});

test('확정 전 다른 목표는 허용하고 가장 최근 목표의 중복만 차단한다', () => {
  const first = researchTabSelectionRequest('optimization', 'cpu', null);
  const next = researchTabSelectionRequest('optimization', 'memory', first);
  assert.deepEqual(next, { activeTab: 'optimization', targetTab: 'memory' });
  assert.equal(researchTabSelectionRequest('optimization', 'memory', next), null);
  assert.deepEqual(researchTabSelectionRequest('optimization', 'cpu', next), first);
});

test('활성 탭이 확정되면 새 선택을 허용하고 이미 활성인 탭은 선택하지 않는다', () => {
  const pending = { activeTab: 'cpu', targetTab: 'memory' };
  assert.equal(researchTabSelectionRequest('memory', 'memory', pending), null);
  assert.deepEqual(researchTabSelectionRequest('memory', 'cpu', pending), {
    activeTab: 'memory', targetTab: 'cpu',
  });
  assert.deepEqual(researchTabSelectionRequest('cpu', 'memory', null), pending);
});

test('탭은 controlled manual Radix 탐색과 기존 DOM 클릭 계약을 함께 유지한다', () => {
  const selected = [];
  const view = renderTabs({ tabs: researchPrimaryTabs, activeTab: 'overview', onSelect: (tab) => selected.push(tab), actionTargetTab: 'meta' });
  const [root] = view.filter(({ type }) => type === TabsRoot);
  assert.equal(root.props.asChild, true);
  assert.equal(root.props.value, 'overview');
  assert.equal(root.props.activationMode, 'manual');
  const [list] = view.filter(({ type }) => type === TabsList);
  assert.equal(list.props.asChild, true);
  assert.equal(list.props.loop, true);
  const triggers = view.filter(({ type }) => type === TabsTrigger);
  assert.deepEqual(triggers.map(({ key, props }) => [key, props.asChild, props.value]), researchPrimaryTabs.map(({ id }) => [id, true, id]));
  assert.equal(view.filter(({ type }) => type === TabsContent).length, 0);

  // 탭 막대와 단추의 DOM·보조기술 계약(기본 접두사)
  const nav = view.find(({ type }) => type === 'nav');
  assert.equal(nav.props.role, 'tablist');
  assert.equal(nav.props['aria-label'], '연구 세부 주제');
  const buttons = view.filter(({ type, props }) => type === 'button' && props.role === 'tab');
  assert.deepEqual(buttons.map(({ props }) => [props.id, props['aria-selected'], props['aria-controls'], props['data-chat-action-research-tab-target']]),
    researchPrimaryTabs.map(({ id }) => [`research-tab-${id}`, id === 'overview', `research-panel-${id}`, id === 'meta' ? 'true' : undefined]));
  for (const tab of researchPrimaryTabs) {
    assert.ok(view.html.includes(`<span aria-hidden="true">${tab.emoji}</span><span>${tab.label}</span>`), tab.id);
  }
  assert.ok(!view.elements.some(({ props }) => props?.onKeyDown || props?.onMouseDown));

  // 모르는 값은 버리고, Radix 선택과 뒤따르는 클릭은 하나의 선택으로 합친다.
  root.props.onValueChange('unknown');
  assert.deepEqual(selected, []);
  root.props.onValueChange('meta');
  buttons.find(({ props }) => props.id === 'research-tab-meta').props.onClick();
  assert.deepEqual(selected, ['meta']);
  // 이미 활성인 탭은 다시 고르지 않는다.
  buttons.find(({ props }) => props.id === 'research-tab-overview').props.onClick();
  assert.deepEqual(selected, ['meta']);

  // 하위 탭 막대는 접두사와 테두리 모양만 바꾼다.
  const secondary = renderTabs({ tabs: researchOptimizationTabs, activeTab: 'cpu', onSelect() {}, variant: 'secondary',
    tabIdPrefix: 'research-sub-tab', panelIdPrefix: 'research-sub-panel', ariaLabel: '성능 최적화 세부 주제' });
  const secondaryNav = secondary.find(({ type }) => type === 'nav');
  assert.equal(secondaryNav.props['aria-label'], '성능 최적화 세부 주제');
  assert.equal(secondaryNav.props.style.border, '1px solid var(--border)');
  assert.equal(nav.props.style.border, 'none');
  assert.ok(secondary.find(({ props }) => props.id === 'research-sub-tab-cpu' && props['aria-controls'] === 'research-sub-panel-cpu'));
});
