import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { agentExperiments } from '../../../src/features/experiments/data/agentExperiments.ts';
import { AGENT_EXPERIMENT_CATEGORY_ANCHORS } from '../../../src/features/experiments/data/agentExperimentNavigation.ts';
import { AGENT_EXPERIMENT_VIEW_ACTIONS, AGENT_EXPERIMENT_VIEW_TARGETS,
  PUBLIC_AGENT_EXPERIMENT_TARGETS, agentExperimentViewTargetForAnchor } from '../../../src/features/experiments/data/agentExperimentViewTargets.ts';
import { readActiveAgentExperiment, resolvePortfolioNavigationTarget,
  createTargetLayoutStabilityCheck } from '../../../src/features/portfolio-tools/experimentNavigation.ts';
import { experimentDomFixture, installGallerySelectionEffect } from './experimentNavigationFixtures.mjs';
import { renderAgentExperimentGallery } from '../experiments/ui/agentExperimentGalleryRender.mjs';
import { createExperimentSelection } from '../../../src/features/experiments/ui/agentExperimentGallerySelection.ts';
import { portfolioViewControlInput } from '../../../src/features/portfolio-tools/view.ts';
import { readPortfolioViewState, resolvePortfolioViewTarget } from '../../../src/features/webmcp/portfolioView.ts';
import { parseTurnEvent } from '../../../src/features/chat/transport/sse.ts';
import { CHAT_ACTION_TARGET_PREPARE_EVENT } from '../../../src/features/chat/navigation.ts';

test('실험 제목 핑은 카드 안쪽 곡률을 공유해 둥근 clipping 경계에서 잘리지 않는다', () => {
  const css = readFileSync(new URL('../../../src/features/experiments/ui/AgentExperimentGallery.module.css', import.meta.url), 'utf8');
  const stage = css.match(/\.stage\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(stage, /border-radius:\s*var\(--experiment-stage-radius\)/u);
  assert.match(stage, /overflow:\s*hidden/u);
  // 공통 [data-chat-action-target]보다 구체적으로 지정하고 animated/static 모두 적용한다.
  const highlight = css.match(/\.experimentHeading:global\(\[data-chat-action-target\]\)\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(highlight, /border-radius:\s*calc\(var\(--experiment-stage-radius\) - var\(--experiment-stage-border-width\)\)\s+calc\(var\(--experiment-stage-radius\) - var\(--experiment-stage-border-width\)\)\s+0\s+0/u);
  assert.doesNotMatch(highlight, /(?:z-index|overflow|position|scroll-margin|padding):/u);
});

function useDom(t, id = 'svg-illustrations') {
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const f = experimentDomFixture(undefined, id);
  globalThis.document = f.document;
  globalThis.window = { location: { hash: `#${id}` }, getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) };
  t.after(() => { globalThis.window = previousWindow; globalThis.document = previousDocument; });
  return f;
}

test('실험 이동 목록은 공개 실험과 원문 순서·제목이 같고 숨김 항목과 모르는 목적지는 거절한다', () => {
  assert.deepEqual(PUBLIC_AGENT_EXPERIMENT_TARGETS,
    agentExperiments.filter(item => !item.hidden).map(({ id, title, category }) => ({ id, title, category })));
  assert.equal(new Set(AGENT_EXPERIMENT_VIEW_ACTIONS).size, AGENT_EXPERIMENT_VIEW_ACTIONS.length);
  for (const target of AGENT_EXPERIMENT_VIEW_TARGETS) {
    assert.deepEqual(portfolioViewControlInput.parse({ action: target.action }), { action: target.action });
    assert.throws(() => portfolioViewControlInput.parse({ action: target.action, target: 'all' }));
    const resolved = resolvePortfolioViewTarget(target.action);
    assert.equal(resolved.route, target.route);
    assert.equal(resolved.label, target.label);
    assert.equal(agentExperimentViewTargetForAnchor(target.anchor), target);
    const request = parseTurnEvent({ event: 'tool_request', data: JSON.stringify({ turnId: 'experiment-test',
      calls: [{ callId: `test-${target.action}`, name: 'control_portfolio_view', arguments: { action: target.action } }] }) });
    assert.deepEqual(portfolioViewControlInput.parse(request.calls[0].arguments), { action: target.action });
  }
  for (const [category, anchor] of Object.entries(AGENT_EXPERIMENT_CATEGORY_ANCHORS)) {
    const target = agentExperimentViewTargetForAnchor(anchor);
    if (!PUBLIC_AGENT_EXPERIMENT_TARGETS.some(item => item.category === category)) {
      // 공개 작품이 없는 분류는 탭이 없으므로 이동 대상도 아니다.
      assert.equal(target, undefined, anchor);
      continue;
    }
    assert.equal(target.label, category);
    assert.equal(target.itemId, PUBLIC_AGENT_EXPERIMENT_TARGETS.find(item => item.category === category).id);
  }
  for (const item of agentExperiments.filter(item => item.hidden)) {
    assert.equal(agentExperimentViewTargetForAnchor(item.id), undefined);
    assert.throws(() => portfolioViewControlInput.parse({ action: `agent-experiment-${item.id}` }));
    assert.equal(resolvePortfolioViewTarget(`agent-experiment-${item.id}`), undefined);
  }
  for (const action of ['agent-experiment-unknown', 'agent-experiments-2d', 'https://example.com']) {
    assert.throws(() => portfolioViewControlInput.parse({ action }));
  }
});

test('같은 분류의 미선택 메뉴 버튼과 다른 분류는 본문 도착 대상으로 인정하지 않는다', t => {
  const f = useDom(t, 'planet-defense');
  assert.ok(document.getElementById('oscillo-rhythm-game'), '같은 분류의 메뉴는 DOM에 존재한다');
  assert.equal(resolvePortfolioNavigationTarget('oscillo-rhythm-game'), null);
  assert.equal(resolvePortfolioNavigationTarget('modern-warfare-sample'), null);
  f.commit('oscillo-rhythm-game');
  assert.equal(resolvePortfolioNavigationTarget('oscillo-rhythm-game'), f.heading);
  assert.notEqual(resolvePortfolioNavigationTarget('oscillo-rhythm-game'), f.itemButtons['oscillo-rhythm-game']);
  assert.equal(resolvePortfolioNavigationTarget('agent-experiments-2d-games'), null, '분류는 첫 공개 항목 선택까지 필요하다');
  f.commit('planet-defense');
  assert.equal(resolvePortfolioNavigationTarget('agent-experiments-2d-games'), f.categoryButtons['agent-experiments-2d-games']);
  assert.equal(resolvePortfolioNavigationTarget('agent-experiments-intro'), f.intro);
});

test('갤러리·버튼·본문의 선택 일치와 숨김·커밋·진입 애니메이션을 모두 확인한다', t => {
  const f = useDom(t, 'modern-warfare-sample');
  assert.equal(readActiveAgentExperiment().item.id, 'modern-warfare-sample');
  f.article.dataset.agentExperimentId = 'planet-defense';
  assert.equal(resolvePortfolioNavigationTarget('modern-warfare-sample'), null);
  f.commit('modern-warfare-sample');
  for (const state of [{ articleHidden: true }, { articleVisible: false }, { rendered: false },
    { animations: [{ playState: 'running' }] }]) {
    const old = Object.fromEntries(Object.keys(state).map(key => [key, f.state[key]]));
    Object.assign(f.state, state);
    assert.equal(resolvePortfolioNavigationTarget('modern-warfare-sample'), null);
    Object.assign(f.state, old);
  }
  const button = f.itemButtons['modern-warfare-sample'];
  const readAttribute = button.getAttribute;
  button.getAttribute = () => 'false';
  assert.equal(readActiveAgentExperiment(), null);
  button.getAttribute = readAttribute;
  f.state.animations = [{ playState: 'finished' }];
  assert.equal(resolvePortfolioNavigationTarget('modern-warfare-sample'), f.heading);
});

test('현재 화면 조회는 수동 선택 후 남은 옛 실험 해시 대신 실제 공개 본문을 보고한다', t => {
  const f = useDom(t, 'modern-warfare-sample');
  window.location.hash = '#oscillo-rhythm-game';
  assert.equal(readPortfolioViewState('/about-me').anchor, 'modern-warfare-sample');
  window.location.hash = '#agent-experiments-2d-games';
  assert.equal(readPortfolioViewState('/about-me').anchor, 'agent-experiments-3d-games');
  f.state.rendered = false;
  assert.equal(readPortfolioViewState('/about-me').anchor, null);
  window.location.hash = '#agent-experiments-intro';
  assert.equal(readPortfolioViewState('/about-me').anchor, 'agent-experiments-intro');
});

test('목표 레이아웃은 자동 스크롤을 제외하고 100ms 안정화하며 크기·뷰포트·커밋 변경 시 다시 기다린다', () => {
  const scroller = { scrollTop: 0 };
  const f = experimentDomFixture(scroller);
  const stable = createTargetLayoutStabilityCheck();
  const check = (at, width = 1440) => stable(f.heading, at, scroller.scrollTop, width, 800);
  assert.equal(check(0), false);
  scroller.scrollTop = 400;
  assert.equal(check(99), false);
  assert.equal(check(100), true);
  f.state.documentTop += 100;
  assert.equal(check(110), false);
  assert.equal(check(210), true);
  f.state.width = 350;
  assert.equal(check(220, 375), false);
  assert.equal(check(320, 375), true);
  assert.equal(stable(null, 330, scroller.scrollTop), false);
  assert.equal(check(500, 375), false);
  assert.equal(check(600, 375), true);
  f.commit('planet-defense');
  assert.equal(check(700, 375), false);
});

test('실제 Gallery effect는 해시·뒤로/앞으로·같은 해시 prepare를 선택 전에 처리하고 중단·숨김은 무시한다', () => {
  const events = new EventTarget();
  const window = { location: { hash: '#oscillo-rhythm-game' },
    addEventListener: (...args) => events.addEventListener(...args),
    removeEventListener: (...args) => events.removeEventListener(...args) };
  const changes = [];
  const hook = installGallerySelectionEffect(window, id => changes.push(id));
  assert.equal(hook.selected.id, 'oscillo-rhythm-game');
  window.location.hash = '#agent-experiments-3d-games';
  events.dispatchEvent(new Event('hashchange'));
  assert.equal(hook.selected.id, 'flight-simulator-experiment');
  window.location.hash = '#modern-warfare-sample';
  events.dispatchEvent(new Event('popstate'));
  assert.equal(hook.selected.id, 'modern-warfare-sample');
  hook.selected.id = 'svg-illustrations';
  events.dispatchEvent(new CustomEvent(CHAT_ACTION_TARGET_PREPARE_EVENT, { detail: { anchor: 'modern-warfare-sample' } }));
  assert.equal(hook.selected.id, 'modern-warfare-sample');
  const controller = new AbortController();
  controller.abort();
  for (const detail of [{ anchor: 'oscillo-rhythm-game', signal: controller.signal },
    { anchor: 'fps-model-comparison' }, { anchor: 'blender-3d-assets' }, { anchor: 'https://example.com' }]) {
    events.dispatchEvent(new CustomEvent(CHAT_ACTION_TARGET_PREPARE_EVENT, { detail }));
    assert.equal(hook.selected.id, 'modern-warfare-sample');
  }
  assert.equal(hook.selected.category, '3D 게임 실험');
  assert.equal(hook.selected.model, 0);
  hook.cleanup();
  const count = changes.length;
  window.location.hash = '#oscillo-rhythm-game';
  events.dispatchEvent(new Event('hashchange'));
  events.dispatchEvent(new Event('popstate'));
  events.dispatchEvent(new CustomEvent(CHAT_ACTION_TARGET_PREPARE_EVENT, { detail: { anchor: 'oscillo-rhythm-game' } }));
  assert.equal(changes.length, count);
});

test('Gallery 앞뒤·키보드 선택은 끝에서 돌고 키보드로 고른 단추에만 포커스를 옮긴다', () => {
  const experiments = agentExperiments.filter(item => !item.hidden && item.category === '2D 게임 실험');
  const selected = [];
  const focused = [];
  const { select, handleKey } = createExperimentSelection({
    experiments, setSelectedId: id => selected.push(id), setSelectedModel: model => assert.equal(model, 0),
    focusItem: index => focused.push(index),
  });
  select(-1);
  select(experiments.length);
  for (const [key, index] of [['End', 0], ['Home', 2], ['ArrowRight', 2], ['ArrowLeft', 0]]) {
    let prevented = false;
    handleKey({ key, preventDefault: () => { prevented = true; } }, index);
    assert.equal(prevented, true);
  }
  let prevented = false;
  handleKey({ key: 'Enter', preventDefault: () => { prevented = true; } }, 0);
  assert.equal(prevented, false);
  assert.deepEqual(selected, ['oscillo-rhythm-game', 'planet-defense', 'oscillo-rhythm-game',
    'planet-defense', 'planet-defense', 'oscillo-rhythm-game']);
  assert.deepEqual(focused, [2, 0, 0, 2]);
});

test('실제 Gallery의 키보드 단추는 포커스할 때 페이지를 스크롤하지 않고, 실행 링크는 새 탭으로만 열며 음원·영상을 자동 재생하지 않는다', () => {
  const games = agentExperiments.filter(item => !item.hidden && item.category === '2D 게임 실험');
  const view = renderAgentExperimentGallery(games[0].id);
  const buttons = view.filter(({ type, props }) => type === 'button' && games.some(item => item.id === props.id));
  assert.deepEqual(buttons.map(({ props }) => props.id), games.map(item => item.id));
  // 실제 ref 연결로 단추를 기억시키고 End 키를 눌러 마지막 단추의 포커스 옵션을 본다.
  const focused = [];
  buttons.forEach(({ props }, index) => props.ref({ focus: options => focused.push([index, options]) }));
  buttons[0].props.onKeyDown({ key: 'End', preventDefault() {} });
  assert.deepEqual(focused, [[games.length - 1, { preventScroll: true }]]);
  for (const item of agentExperiments.filter(entry => !entry.hidden)) {
    const { html, filter } = renderAgentExperimentGallery(item.id);
    assert.doesNotMatch(html, /autoplay/iu, item.id);
    if (!item.demoUrl) continue;
    const links = filter(({ type, props }) => type === 'a' && props.href === item.demoUrl);
    assert.equal(links.length, 1, item.id);
    assert.equal(links[0].props.target, '_blank');
    assert.equal(links[0].props.rel, 'noopener noreferrer');
  }
});
