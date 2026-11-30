import { act, browserDocument, browserWindow, mountClient, waitInAct } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadSiteModule, renderRecorded, renderSitePage } from '../../../support/recordedRender.mjs';
import { childElements, componentNamed, renderStatic, stubModule } from '../data/architectureRender.mjs';
import { infrastructureMigrationReasons, infrastructureTransition } from '../../../../src/features/architecture/data/deployment.ts';
import { ABOUT_SECTIONS } from '../../../../src/features/chat/navigation.ts';
import { aboutTabPathFromPath } from '../../../../src/features/chat/navigation.ts';
import { architectureTabFromHash, architectureTabHash } from '../../../../src/features/architecture/navigation/architectureTabNavigation.ts';
import { readPortfolioViewState, resolvePortfolioViewTarget, runPortfolioViewAction } from '../../../../src/features/webmcp/portfolioView.ts';
import { ACTION_LABELS, ACTION_ROUTES } from '../../../../src/features/chat/constants.ts';
import { parseTurnEvent } from '../../../../src/features/chat/transport/sse.ts';
import { portfolioViewControlInput } from '../../../../src/features/portfolio-tools/view.ts';

const React = createRequire(import.meta.url)('react');
const ARCHITECTURE_PATH = ABOUT_SECTIONS.find(({ page }) => page === 'architecture').path;

/** 서버 SSE가 이 이동을 브라우저 도구 호출로 넘길 때 그대로 통과하는지 확인한다. */
const toolRequestArguments = args => parseTurnEvent({ event: 'tool_request', data: JSON.stringify({ turnId: 'architecture-test',
  calls: [{ callId: 'architecture-test', name: 'control_portfolio_view', arguments: args }] }) }).calls[0].arguments;

test('개발·배포 환경의 네 목적지는 도구 입력 검증·화면 실행기·탭 해시를 공유한다', () => {
  const cases = [
    ['architecture', 'architecture', 'development-environment', 'development'],
    ['development-environment', 'development_environment', 'development-environment', 'development'],
    ['deployment-overview', 'deployment_overview', 'deployment-overview', 'deployment'],
    ['migration-memory-history', 'migration_memory_history', 'migration-memory-history', 'migration'],
  ];
  for (const [action, buttonId, anchor, tab] of cases) {
    const target = resolvePortfolioViewTarget(action);
    assert.equal(target.route, `/about-me/architecture#${anchor}`);
    assert.equal(ACTION_ROUTES[buttonId], target.route);
    assert.equal(architectureTabFromHash(`#${anchor}`), tab);
    const visited = [];
    assert.deepEqual(runPortfolioViewAction(action, route => visited.push(route)), target);
    assert.deepEqual(visited, [target.route]);
    assert.ok(ACTION_LABELS[buttonId]);
    assert.deepEqual(portfolioViewControlInput.parse(toolRequestArguments({ action })), { action });
    assert.throws(() => portfolioViewControlInput.parse(toolRequestArguments({ action, year: '2026' })),
      '모르는 인자가 붙은 이동은 실행기 검증에서 거절한다');
  }
});

test('개발·배포 화면 조회는 낡은 해시 대신 실제 마운트된 탭과 하위 앵커를 보고한다', t => {
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document; else globalThis.document = previousDocument;
  });
  const memory = { id: 'migration-memory-history' };
  const deployment = { id: 'deployment-overview', contains: element => element === deployment };
  const migration = { id: 'infrastructure-migration', contains: element => element === migration || element === memory };
  const development = { id: 'development-environment', contains: element => element === development };
  let elements = { 'development-environment': development };
  globalThis.window = { location: { hash: '#migration-memory-history' } };
  globalThis.document = { getElementById: id => elements[id] ?? null };
  const read = () => readPortfolioViewState('/about-me/architecture/');
  assert.deepEqual(read(), { page: 'architecture', anchor: 'development-environment',
    researchTab: null, researchYear: null, researchDetails: null });
  elements = { 'infrastructure-migration': migration, 'migration-memory-history': memory };
  assert.equal(read().anchor, 'migration-memory-history');
  assert.deepEqual(JSON.parse(JSON.stringify(read())), read(), 'clientState로 보내는 화면 상태는 JSON 직렬화로 바뀌지 않는다');
  globalThis.window.location.hash = '#development-environment';
  assert.equal(read().anchor, 'infrastructure-migration');
  elements = { 'deployment-overview': deployment };
  assert.equal(read().anchor, 'deployment-overview');
  elements = {};
  assert.equal(read().anchor, null);
  assert.equal(readPortfolioViewState('/about-me/architecture-extra').page, 'unknown');
});

test('개발·배포 환경 페이지는 정적 본문을 좌우 탭의 슬롯으로 제공한다', async () => {
  const page = await renderSitePage('app/about-me/architecture/page.tsx');
  const tabs = page.filter(componentNamed('ArchitectureTabs'));
  assert.equal(tabs.length, 1);
  // 탭 슬롯마다 서버 렌더 본문 하나를 넘긴다.
  const slots = { development: 'DevelopmentEnvironmentOverview', deployment: 'DeploymentOverview', migration: 'InfrastructureMigration' };
  for (const [slot, name] of Object.entries(slots)) {
    assert.equal(tabs[0].props[slot].type.name, name, slot);
    assert.equal(page.filter(componentNamed(name)).length, 1, name);
  }
  // 페이지 안 빠른 이동 링크(#앵커)는 두지 않는다.
  assert.doesNotMatch(page.html, /href="#/u);
});

test('세 환경 탭은 접근성·키보드 처리를 제공하고 비활성 본문을 강제로 마운트하지 않는다', async () => {
  const Tabs = loadSiteModule('features/architecture/ui/ArchitectureTabs.tsx').default;
  const slots = { development: 'D', deployment: 'P', migration: 'M' };
  const view = renderRecorded(Tabs, slots);
  const root = view.find(componentNamed('TabsRoot'));
  // 서버 렌더는 해시를 모르므로 기본 탭(개발 환경)으로 그린다.
  assert.equal(root.props.value, 'development');
  assert.equal(root.props.activationMode, 'automatic');
  assert.ok(view.find(componentNamed('TabsList')).props['aria-label']);
  const order = ['development', 'deployment', 'migration'];
  assert.deepEqual(view.filter(componentNamed('TabsTrigger')).map(({ props }) => props.value), order);
  const contents = view.filter(componentNamed('TabsContent'));
  assert.deepEqual(contents.map(({ props }) => [props.value, props.children]), order.map((value) => [value, slots[value]]));
  for (const { props } of contents) assert.equal(props.forceMount, undefined);
  const css = await readFile(new URL('../../../../src/features/architecture/ui/ArchitectureTabs.module.css', import.meta.url), 'utf8');
  assert.match(css, /:focus-visible/u);
});

test('탭은 주소 해시를 따르고, 고르면 해시를 남기며, 상세 앵커는 탭이 열린 뒤 그 위치로 옮긴다', async (t) => {
  const roots = [];
  const parts = {
    Root: (props) => { roots.push(props); return React.createElement('div', null, props.children); },
    List: ({ children }) => children,
    Trigger: () => null,
    Content: ({ children }) => children,
  };
  const Tabs = loadSiteModule('features/architecture/ui/ArchitectureTabs.tsx', { stubs: { '@radix-ui/react-tabs': parts } }).default;
  const { location, history } = browserWindow;
  const { getElementById } = browserDocument;
  const pushed = [];
  const scrolled = [];
  const hashchanges = [];
  const onHashChange = () => hashchanges.push(browserWindow.location.hash);
  t.after(() => {
    Object.assign(browserWindow, { location, history });
    browserDocument.getElementById = getElementById;
    browserWindow.removeEventListener('hashchange', onHashChange);
  });
  browserWindow.location = { ...location, hash: '#migration-memory-history' };
  browserWindow.history = { ...history, pushState: (state, title, url) => { pushed.push(url); browserWindow.location.hash = url; } };
  browserDocument.getElementById = (id) => ({ scrollIntoView: (options) => scrolled.push([id, options]) });
  browserWindow.addEventListener('hashchange', onHashChange);

  const { unmount } = await mountClient(React.createElement(Tabs, { development: 'D', deployment: 'P', migration: 'M' }));
  const current = () => roots.at(-1);
  // 메모리 상세 링크로 들어오면 이관 탭을 열고, 두 프레임 뒤 그 앵커로 스크롤한다.
  assert.equal(current().value, 'migration');
  await waitInAct(60);
  assert.deepEqual(scrolled, [['migration-memory-history', { block: 'start' }]]);

  // 같은 탭이나 모르는 값은 무시하고, 다른 탭은 그 탭 해시를 남긴 뒤 hashchange로 알린다.
  await act(() => { current().onValueChange('migration'); current().onValueChange('elsewhere'); });
  assert.deepEqual(pushed, []);
  await act(() => current().onValueChange('deployment'));
  assert.deepEqual(pushed, [architectureTabHash('deployment')]);
  assert.deepEqual(hashchanges, [architectureTabHash('deployment')]);
  assert.equal(current().value, 'deployment');
  // 탭 기본 해시로 바뀐 것은 스크롤하지 않는다.
  await waitInAct(60);
  assert.equal(scrolled.length, 1);

  // 뒤로 가기(popstate)로 해시가 바뀌어도 탭을 다시 고른다.
  await act(() => {
    browserWindow.location.hash = architectureTabHash('development');
    browserWindow.dispatchEvent(new Event('popstate'));
  });
  assert.equal(current().value, 'development');
  await unmount();
  // 마운트가 풀리면 해시 구독도 풀린다.
  const renders = roots.length;
  await act(() => {
    browserWindow.location.hash = architectureTabHash('migration');
    browserWindow.dispatchEvent(new Event('popstate'));
  });
  assert.equal(roots.length, renders);
});


test('기존 개발·배포·메모리 상세 링크는 알맞은 탭을 선택한다', () => {
  for (const hash of ['', '#development-environment', '#development-topology-title']) assert.equal(architectureTabFromHash(hash), 'development');
  for (const hash of ['#deployment-overview', '#deployment-overview-title']) assert.equal(architectureTabFromHash(hash), 'deployment');
  for (const hash of ['#infrastructure-migration', '#infrastructure-migration-title', '#migration-memory-history', '#migration-memory-title', '#memory-chart-title', '#service-memory-title']) assert.equal(architectureTabFromHash(hash), 'migration');
  assert.equal(architectureTabFromHash('#deployment-other-page'), 'deployment');
  assert.equal(architectureTabFromHash('#deploymentExtra'), 'development');
  assert.equal(architectureTabHash('development'), '#development-environment');
  assert.equal(architectureTabHash('deployment'), '#deployment-overview');
  assert.equal(architectureTabHash('migration'), '#infrastructure-migration');
  assert.equal(architectureTabFromHash('#infrastructure-migrationExtra'), 'development');
});

test('이관 배경·전환 단계·메모리 비교는 새 탭에 한 번만 표시하고 배포 구성에는 남기지 않는다', () => {
  const migration = renderStatic('features/architecture/ui/InfrastructureMigration.tsx', {
    stubs: { 'features/architecture/ui/DeploymentMemoryHistory': stubModule('DeploymentMemoryHistory') },
  });
  assert.deepEqual([migration.fetches.length, migration.injected.length], [0, 0]);
  const section = migration.find(({ type }) => type === 'section');
  assert.equal(section.props.id, 'infrastructure-migration');
  assert.equal(migration.find(({ type }) => type === 'h3').props.id, section.props['aria-labelledby']);
  const reasons = migration.find(({ type }) => type === 'ul');
  const steps = migration.find(({ type }) => type === 'ol');
  assert.deepEqual(childElements(reasons).map(({ key }) => key), infrastructureMigrationReasons.map(({ id }) => id));
  assert.deepEqual(childElements(steps).map(({ key }) => key), infrastructureTransition.map(({ id }) => id));
  assert.equal(migration.filter(componentNamed('DeploymentMemoryHistory')).length, 1);
  for (const name of ['MermaidDiagram', 'DeploymentDiagramCarousel']) assert.equal(migration.filter(componentNamed(name)).length, 0, name);

  const deployment = renderStatic('features/architecture/ui/DeploymentOverview.tsx', {
    stubs: { 'features/architecture/ui/DeploymentDiagramCarousel': stubModule('DeploymentDiagramCarousel') },
  });
  assert.equal(deployment.filter(componentNamed('DeploymentMemoryHistory')).length, 0);
  for (const { title } of [...infrastructureMigrationReasons, ...infrastructureTransition]) {
    assert.equal(deployment.html.includes(title), false, title);
  }
});

test('소개에는 렌더링 엔진 없이 짧은 진입 카드만 남기고 상세 탭으로 연결한다', () => {
  const preview = renderStatic('features/architecture/ui/ArchitecturePreview.tsx');
  const links = preview.filter(({ props }) => props.href !== undefined);
  assert.equal(links.length, 1);
  assert.equal(aboutTabPathFromPath(links[0].props.href), ARCHITECTURE_PATH);
  for (const name of ['MermaidDiagram', 'DeploymentDiagramCarousel', 'DeploymentMemoryHistory']) {
    assert.equal(preview.filter(componentNamed(name)).length, 0, name);
  }
  assert.equal(preview.filter(({ type }) => type === 'svg' || type === 'table').length, 0);
});

test('개발·배포 환경은 소개 탭 목록 밖에서 설정 옆 버튼으로 제공한다', async () => {
  const headerLinks = async (pathname) => {
    const layout = await renderSitePage('app/about-me/layout.tsx', { pathname, props: { children: null } });
    const hrefs = (element) => childElements(element).filter(({ props }) => props.href !== undefined);
    return {
      tabs: hrefs(layout.find(({ type }) => type === 'nav')),
      actions: hrefs(layout.find(({ props }) => props.className === 'about-header-actions')),
    };
  };
  // 탭 막대에는 개발·배포 환경을 걸지 않고, 머리 동작 영역에서 설정 링크 앞에 둔다.
  const active = await headerLinks('/about-me/architecture/');
  assert.ok(active.tabs.length > 0);
  assert.equal(active.tabs.some(({ props }) => props.href === ARCHITECTURE_PATH), false);
  assert.deepEqual(active.actions.map(({ props }) => props.href), [ARCHITECTURE_PATH, '/settings']);
  const [architecture] = active.actions;
  assert.equal(architecture.props['data-about-tab-path'], ARCHITECTURE_PATH);
  assert.equal(architecture.props['aria-current'], 'page');
  const elsewhere = await headerLinks('/about-me/resume');
  assert.equal(elsewhere.actions[0].props['aria-current'], undefined);

  assert.equal(aboutTabPathFromPath('/about-me/architecture/'), '/about-me/architecture');
  assert.equal(aboutTabPathFromPath('/about-me/architecture-extra'), null);
  assert.equal(aboutTabPathFromPath('/about-me/architecture/details/'), '/about-me/architecture');
});
