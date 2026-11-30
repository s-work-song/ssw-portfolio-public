import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  readPortfolioViewState,
  resolvePortfolioViewTarget,
} from '../../../../src/features/webmcp/portfolioView.ts';
import {
  researchPrimaryTabs,
  researchOptimizationTabs,
  researchPrimaryTabFromTab,
} from '../../../../src/features/research/data/research.ts';
import { researchTabForAnchor } from '../../../../src/features/research/navigation/researchAnchors.ts';
import {
  avx512Products,
  avx512SubsetGroups,
} from '../../../../src/features/research/data/avx512Support.ts';
import {
  chatbotArchitectureDiagram,
  chatbotArchitectureStages,
} from '../../../../src/features/research/data/chatbotArchitecture.ts';
import { BENCHMARK_CATALOGS, SIMD_RECORD_BASELINE_COMMIT } from '../../../../src/features/research/data/benchmarks.ts';
import { researchTimelineItems } from '../../../../src/features/research/data/research.ts';
import { ACTION_ROUTES } from '../../../../src/features/chat/constants.ts';
import { renderSitePage } from '../../../support/recordedRender.mjs';
import { MermaidDiagram, componentNamed, navigatedRoutes, renderResearchPanels, renderResearchPart } from '../ui/researchRender.mjs';


test('표현 변경 후에도 연구 탭 식별자와 분류 계약을 유지한다', () => {
  assert.deepEqual(researchPrimaryTabs.map((item) => item.id), ['overview', 'optimization', 'meta', 'open-weight']);
  assert.deepEqual(researchOptimizationTabs.map((item) => item.id), ['optimization', 'cpu', 'memory', 'serialization']);
  for (const item of researchOptimizationTabs) assert.equal(researchPrimaryTabFromTab(item.id), 'optimization');
  assert.equal(researchPrimaryTabFromTab('overview'), 'overview');
  assert.equal(researchPrimaryTabFromTab('meta'), 'meta');
  assert.equal(researchPrimaryTabFromTab('open-weight'), 'open-weight');
});

test('성능 최적화 하위 탭 이동은 각 탭의 첫 앵커로 가고, 그 앵커가 해당 탭을 연다', async () => {
  const expected = {
    'research-cpu': ['research-cpu-simd', 'cpu'],
    'research-memory': ['research-memory-layout', 'memory'],
    'research-serialization': ['research-serialization-packing', 'serialization'],
  };
  for (const [action, [anchor, tab]] of Object.entries(expected)) {
    const target = resolvePortfolioViewTarget(action);
    assert.equal(target.route, `/about-me/research#${anchor}`, action);
    assert.equal(researchTabForAnchor(anchor), tab, anchor);
  }
});

test('소개 페이지의 성능 최적화 카드는 하위 탭으로 바로 간다', () => {
  const view = renderResearchPart('features/research/ui/OptimizationPreview.tsx');
  for (const route of ['research_cpu', 'research_memory', 'research_serialization', 'research_optimization']) {
    const href = ACTION_ROUTES[route];
    const link = view.find(({ props }) => props.href === href && typeof props.onClick === 'function');
    assert.ok(link, route);
    // 카드는 채팅과 같은 이동 경로로 탭을 바꾼다. 보조 키 클릭은 브라우저에 맡긴다.
    navigatedRoutes.length = 0;
    let prevented = false;
    link.props.onClick({ button: 0, defaultPrevented: false, preventDefault: () => { prevented = true; } });
    assert.deepEqual(navigatedRoutes, [href], route);
    assert.equal(prevented, true);
    link.props.onClick({ button: 0, ctrlKey: true, defaultPrevented: false, preventDefault() { assert.fail('보조 키 클릭을 막았다'); } });
    assert.deepEqual(navigatedRoutes, [href], route);
  }
});

test('도구 & SI 접목 탭 이동은 다른 하위 탭처럼 탭의 첫 카드로 간다', async () => {
  const tab = renderResearchPanels('meta');
  assert.equal(tab.find(({ props }) => props.id === 'research-tools-ai')?.props.tabIndex, -1);
  assert.ok(tab.html.indexOf('id="research-tools-ai"') < tab.html.indexOf('id="research-ai-verification"'));
});


test('챗봇 구조 실험 카드로 바로 이동하고, 도착한 앵커를 오픈웨이트 모델 실험 탭 위치로 읽는다', async () => {
  const target = resolvePortfolioViewTarget('research-chatbot-architecture');
  assert.equal(target.route, '/about-me/research#research-chatbot-architecture');
  // 연구 화면과 도구의 위치 보고가 같은 표(research/navigation)로 이 앵커를 오픈웨이트 탭에 둔다.
  assert.equal(researchTabForAnchor('research-chatbot-architecture'), 'open-weight');
});

test('오픈웨이트 모델 실험 탭과 학습 데이터 카드로 바로 이동하고, 각 앵커가 오픈웨이트 모델 실험 탭을 연다', (t) => {
  for (const [action, anchor] of [
    ['research-open-weight', 'research-chatbot-architecture'],
    ['research-training-data', 'research-training-data'],
    ['research-training-examples', 'research-training-examples'],
  ]) {
    assert.equal(resolvePortfolioViewTarget(action).route, `/about-me/research#${anchor}`, action);
    assert.equal(researchTabForAnchor(anchor), 'open-weight', anchor);
  }
  const tab = renderResearchPanels('open-weight');
  for (const anchor of ['research-training-data', 'research-training-line', 'research-training-examples']) {
    assert.equal(tab.find(({ props }) => props.id === anchor)?.props.tabIndex, -1, anchor);
  }
  // 이 탭이 열려 있으면 도구의 위치 보고도 오픈웨이트 모델 실험 탭으로 읽는다.
  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  t.after(() => { globalThis.window = oldWindow; globalThis.document = oldDocument; });
  globalThis.window = { innerHeight: 800, location: { hash: '' }, getComputedStyle: () => ({ scrollPaddingTop: '96px' }) };
  globalThis.document = { documentElement: {}, getElementById: () => null, querySelector: () => ({ id: 'research-panel-open-weight' }), querySelectorAll: () => [] };
  assert.equal(readPortfolioViewState('/about-me/research').researchTab, 'open-weight');
});

test('챗봇 구조 실험 카드는 오픈웨이트 모델 실험 탭에 있고 다섯 단계와 관찰 범위를 함께 보여 준다', () => {
  assert.equal(researchTabForAnchor('research-chatbot-architecture'), 'open-weight');
  const { html } = renderResearchPanels('open-weight');
  const card = html.indexOf('id="research-chatbot-architecture"');
  assert.ok(card >= 0);
  for (const tab of ['meta', 'overview']) assert.doesNotMatch(renderResearchPanels(tab).html, /id="research-chatbot-architecture"/u, tab);
  // 같은 탭에서 구조 실험(흐름도 펼침) 다음에 학습 데이터 카드가 온다.
  const details = html.indexOf('aria-label="챗봇 구조 실험의 흐름도와 단계별 설명"', card);
  assert.ok(details > card && details < html.indexOf('id="research-training-data"'));
});

test('챗봇 구조 실험은 GitHub 문서 대신 카드 안에서 흐름도와 단계별 설명을 펼친다', () => {
  assert.doesNotMatch(renderResearchPanels('open-weight').html, /chatbot-decision-flow\.md/u);

  // 펼침 버튼이 영역을 가리키고, 처음 펼칠 때만 흐름도를 마운트한다.
  const folded = renderResearchPart('features/research/ui/ChatbotArchitectureDetails.tsx');
  const button = folded.find(({ type, props }) => type === 'button' && 'aria-expanded' in props);
  assert.equal(button.props['aria-expanded'], false);
  const region = folded.find(({ props }) => props.role === 'region');
  assert.equal(region.props.id, button.props['aria-controls']);
  assert.equal(region.props.hidden, true);
  assert.equal(folded.filter(({ type }) => type === MermaidDiagram).length, 0);
  const opened = renderResearchPart('features/research/ui/ChatbotArchitectureDetails.tsx', {}, { expanded: true });
  assert.equal(opened.find(({ props }) => props.role === 'region').props.hidden, false);
  const [overall] = opened.filter(({ type }) => type === MermaidDiagram);
  assert.equal(overall.props.diagram, chatbotArchitectureDiagram.source);
  assert.equal(overall.props.compactDiagram, chatbotArchitectureDiagram.compactSource);

  // 흐름도 두 형태 모두 단계마다 묶음을 그린다.
  for (const { number } of chatbotArchitectureStages) {
    for (const source of [chatbotArchitectureDiagram.source, chatbotArchitectureDiagram.compactSource]) {
      assert.ok(source.includes(`subgraph s${number}[`), `흐름도: ${number}단계`);
    }
  }
  // 방향을 비워 두면 머메이드가 부모(TB)와 반대인 LR로 그리므로 좁은 화면용은 TB를 명시한다.
  assert.match(chatbotArchitectureDiagram.compactSource, /direction TB/u);
  assert.doesNotMatch(chatbotArchitectureDiagram.compactSource, /direction LR/u);
});

test('단계별 상세 흐름도는 넓은 화면·좁은 화면 소스와 설명을 머메이드에 넘긴다', () => {
  const opened = renderResearchPart('features/research/ui/ChatbotArchitectureDetails.tsx', {}, { expanded: true });
  const [, ...stages] = opened.filter(({ type }) => type === MermaidDiagram);
  assert.deepEqual(stages.map(({ props }) => [props.diagram, props.compactDiagram, props.description]),
    chatbotArchitectureStages.map((stage) => [stage.flow, stage.compactFlow, stage.flowDescription]));
});


test('학창 시절 이동은 타임라인 탭·두 카드·실제로 보이는 2011 구간을 같은 연도로 읽는다', (t) => {
  const yearTarget = resolvePortfolioViewTarget('research-2011');
  assert.equal(yearTarget.action, 'research-2011');
  assert.equal(yearTarget.route, '/about-me/research#research-year-2011');
  assert.equal(resolvePortfolioViewTarget('expand-research-year-details', '2011').researchYear, '2011');
  assert.equal(researchTabForAnchor('research-year-2011'), 'overview');
  // 타임라인은 연도마다 첫 구간에 앵커를 달고, 그해 카드마다 연도를 적어 위치 보고가 같은 연도로 묶는다.
  const overview = renderResearchPanels('overview');
  const yearOf = (item) => item.year ?? item.period.match(/\d{4}/u)?.[0];
  const schoolCards = researchTimelineItems.filter((item) => yearOf(item) === '2011');
  assert.equal(schoolCards.length, 2);
  assert.equal(overview.filter(({ props }) => props['data-research-year'] === '2011').length, schoolCards.length);
  assert.equal(overview.filter(({ props }) => props.id === 'research-year-2011').length, 1);
  for (const year of new Set(researchTimelineItems.map(yearOf))) {
    assert.ok(overview.find(({ props }) => props.id === `research-year-${year}`), year);
  }

  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  t.after(() => {
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
  });
  let tab = 'overview';
  let schoolTop = 100;
  let nextYearTop = 700;
  const elements = {
    'research-timeline': { getBoundingClientRect: () => ({ bottom: 2000 }) },
    'research-year-2011': { getBoundingClientRect: () => ({ top: schoolTop }) },
    'research-year-2022': { getBoundingClientRect: () => ({ top: nextYearTop }) },
  };
  const details = ['첫 카드', '둘째 카드'].map((role) => ({
    classList: { contains: (value) => value === 'is-open' },
    parentElement: { dataset: { researchYear: '2011' }, textContent: `학창 시절 ${role}` },
  }));
  globalThis.window = {
    innerHeight: 800,
    location: { hash: '#research-year-2025' },
    getComputedStyle: () => ({ scrollPaddingTop: '96px' }),
  };
  globalThis.document = {
    documentElement: {},
    getElementById: (id) => elements[id] ?? null,
    querySelector: () => ({ id: `research-panel-${tab}` }),
    querySelectorAll: () => tab === 'overview' ? details : [],
  };
  const state = readPortfolioViewState('/about-me/research');
  assert.equal(state.researchTab, 'timeline');
  assert.equal(state.anchor, 'research-year-2011');
  assert.equal(state.researchYear, '2011');
  assert.deepEqual(state.researchDetails, { expanded: 2, total: 2, expandedYears: ['2011'] });
  schoolTop = -800;
  nextYearTop = 100;
  assert.equal(readPortfolioViewState('/about-me/research').researchYear, '2022');
  tab = 'cpu';
  globalThis.window.location.hash = '#research-year-2011';
  assert.deepEqual(readPortfolioViewState('/about-me/research'), {
    page: 'research', anchor: null, researchTab: 'cpu', researchYear: null, researchDetails: null,
  });
});


test('최적화 탭의 주의점 카드는 벤치마크 목록 뒤에 놓이고 숨겨 둔 기록 깨기는 드러내지 않는다', () => {
  const { html: tab } = renderResearchPanels('optimization');
  const anchor = (catalogId) => BENCHMARK_CATALOGS.find((catalog) => catalog.id === catalogId).anchorId;
  const overview = tab.indexOf('id="research-optimization-overview"');
  const caution = tab.indexOf('id="research-optimization-caution"');
  const catalog = tab.indexOf(`id="${anchor('performance')}"`);
  const csharpCatalog = tab.indexOf(`id="${anchor('csharp')}"`);
  // 개요가 "아래에 연결했다"고 한 벤치마크 목록들을 바로 다음에 두고, 주의점은 그 뒤에 둔다.
  assert.ok(
    overview >= 0 && catalog > overview && csharpCatalog > catalog && caution > csharpCatalog,
    '개요, 벤치마크 목록, C# 최적화 목록, 주의점 순서',
  );
  const card = tab.slice(caution);
  // 기록 깨기는 숨긴 이스터에그라 개요 카드에 드러내지 않는다.
  assert.doesNotMatch(card, /토발즈|Torvalds|painful|악랄|🥚|기록 깨기/u);
  // 연구 화면도, 채팅이 현재 위치를 읽을 때도 같은 표로 이 카드를 성능 최적화 탭으로 본다.
  assert.equal(researchTabForAnchor('research-optimization-caution'), 'optimization');
});

test('SIMD 카드의 기록 깨기는 접힌 채 두고 소개 페이지와 최적화 개요에는 나오지 않는다', async () => {
  const cpu = renderResearchPanels('cpu');
  const simd = cpu.html.indexOf('id="research-cpu-simd"');
  const challengeView = renderResearchPart('features/research/ui/SimdRecordChallenge.tsx', { context: 'research' });
  // CPU & SIMD 첫 카드 안(다음 카드 앞)에 연구 화면용 접기가 있다.
  assert.equal(cpu.find(componentNamed('SimdRecordChallenge'))?.props.context, 'research');
  const challengeAt = cpu.html.indexOf(challengeView.html);
  assert.ok(simd >= 0 && challengeAt > simd && challengeAt < cpu.html.indexOf('id="research-counting-sort"'), 'CPU & SIMD 첫 카드 안에 있다');
  // 접기 본문은 연구 페이지와 자기소개서가 함께 쓰는 컴포넌트에 있다.
  const details = challengeView.find(({ type }) => type === 'details');
  assert.ok(details);
  const egg = challengeView.html;
  assert.ok(!details.props.open, '처음에는 접혀 있다');
  assert.doesNotMatch(egg, /__TRACK\d__/u, '빈칸이 남지 않는다');
  const runner = await readFile(new URL('../../../../../benchmarks/simd-avx2/bench/SSW.Benchmarks.SimdAvx2.Benchmarks/RangeSumBenchmarks.cs', import.meta.url), 'utf8');
  assert.ok(runner.includes('new UnrolledPairedLookaheadMultiplyAddAvx2RangeSumCalculator()') && runner.includes('new PairedPrefetchMultiplyAddAvx2RangeSumCalculator()'), '두 기준 코드를 러너에서 함께 잰다');
  // 기준 코드 링크는 main이 아니라 기준 코드를 넣은 커밋 해시에 고정한다.
  assert.match(SIMD_RECORD_BASELINE_COMMIT, /^[0-9a-f]{40}$/u);
  // 다른 탭의 카드라 해시 링크로는 스크롤되지 않으므로, 탭 전환과 스크롤을 맡는 ResearchLink로 잇는다.
  const cautionLink = challengeView.find(({ type, props }) => componentNamed('ResearchLink')({ type }) && props.href === '/about-me/research#research-optimization-caution');
  assert.equal(cautionLink?.props.arrow, false);
  assert.doesNotMatch(egg, /<a href="#research-/u);
  // 트랙 1 기준 코드와 그것이 기대는 구현은 unsafe 키워드와 포인터 없이 작성한다(주석은 빼고 본다).
  for (const file of ['Stage3Collaboration/UnrolledPairedLookaheadMultiplyAddAvx2RangeSumCalculator.cs', 'Stage3Collaboration/PairedLookaheadMultiplyAddAvx2RangeSumCalculator.cs', 'Stage2SingleAgent/MultiplyAddAvx2RangeSumCalculator.cs']) {
    const track1 = await readFile(new URL(`../../../../../benchmarks/simd-avx2/src/SSW.Benchmarks.SimdAvx2/Implementations/Simd/${file}`, import.meta.url), 'utf8');
    const track1Code = track1.split(/\r?\n/u).filter((line) => !line.trim().startsWith('//')).join('\n');
    assert.doesNotMatch(track1Code, /\bunsafe\b|\bfixed\s*\(|\b(?:byte|sbyte|short|int|long|void)\*/u, file);
  }
  // 소개 페이지·성능 최적화 미리보기·최적화 탭의 주의점 카드에는 드러내지 않는다.
  const overview = (await renderSitePage('app/about-me/page.tsx', { pathname: '/about-me' })).html;
  const preview = renderResearchPart('features/research/ui/OptimizationPreview.tsx').html;
  const optimization = renderResearchPanels('optimization').html;
  const caution = optimization.slice(optimization.indexOf('id="research-optimization-caution"'));
  assert.ok(overview.includes(preview), '소개 페이지가 미리보기를 그린다');
  for (const html of [overview, preview, caution]) assert.doesNotMatch(html, /🥚|기록 깨기|MultiplyAdd/u);
});

test('AVX-512 표의 제품은 있는 열만 가리키고 지원 열이 비면 사정을 적는다', () => {
  const groupIds = new Set(avx512SubsetGroups.map(({ id }) => id));
  assert.equal(groupIds.size, avx512SubsetGroups.length);
  assert.equal(new Set(avx512Products.map(({ name }) => name)).size, avx512Products.length);
  for (const item of avx512Products) {
    for (const group of item.supported) assert.ok(groupIds.has(group), `${item.name}: ${group}`);
    if (item.supported.length === 0) assert.ok(item.note?.length > 0, item.name);
  }
  const optimization = renderResearchPanels('optimization');
  const caution = optimization.html.slice(optimization.html.indexOf('id="research-optimization-caution"'));
  assert.ok(caution.includes(renderResearchPart('features/research/ui/Avx512SupportTable.tsx').html));
});
