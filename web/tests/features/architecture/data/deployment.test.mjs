import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { renderSitePage } from '../../../support/recordedRender.mjs';
import { carouselDiagramFor, childElements, componentNamed, htmlIds, renderStatic, stubModule } from './architectureRender.mjs';
import * as deploymentModule from '../../../../src/features/architecture/data/deployment.ts';
import { agentExperiments } from '../../../../src/features/experiments/data/agentExperiments.ts';
import { portfolioDiagramLayouts } from '../../../../src/features/architecture/data/portfolioDiagram.ts';
import {
  deploymentDiagrams,
  deploymentMemoryComparison,
  deploymentMemoryServices,
  deploymentMemoryTotals,
  deploymentMemorySource,
  deploymentProjects,
  infrastructureTransition,
  infrastructureMigrationReasons,
  portfolioLinkedExperiments,
} from '../../../../src/features/architecture/data/deployment.ts';

const portfolio = deploymentDiagrams.find(({ id }) => id === 'portfolio');
const commerce = deploymentDiagrams.find(({ id }) => id === 'e-commerce');
const edges = (source) => [...source.matchAll(/\b(\w+) -->[^\n]*?\b(\w+)\s*$/gmu)]
  .map(([, from, to]) => [from, to]);
const renderOverview = () => renderStatic('features/architecture/ui/DeploymentOverview.tsx', {
  stubs: { 'features/architecture/ui/DeploymentDiagramCarousel': stubModule('DeploymentDiagramCarousel') },
});
const renderMemory = () => renderStatic('features/architecture/ui/DeploymentMemoryHistory.tsx');

test('프로젝트 카드와 상세 슬라이드는 같은 순서·이름을 쓴다', () => {
  assert.deepEqual(deploymentDiagrams.map(({ id }) => id), deploymentProjects.map(({ id }) => id));
  assert.deepEqual(deploymentDiagrams.map(({ title }) => title), deploymentProjects.map(({ label }) => label));
});

test('배포 구성은 전체 연결 그림 없이 네 프로젝트 단위로만 제공한다', () => {
  assert.deepEqual(Object.keys(deploymentModule).filter((name) => /^deploymentOverview/u.test(name)), []);
  const view = renderOverview();
  // 프로젝트 카드는 데이터 순서대로 하나씩, 그 뒤에 프로젝트별 상세 캐러셀 하나만 둔다.
  const cards = view.filter(({ type }) => type === 'article');
  assert.deepEqual(cards.map((card) => childElements(card).find(({ type }) => type === 'h4').props.children),
    deploymentProjects.map(({ label }) => label));
  const carousels = view.filter(componentNamed('DeploymentDiagramCarousel'));
  assert.equal(carousels.length, 1);
  assert.deepEqual(carousels[0].props.diagrams, deploymentDiagrams);
  assert.ok(view.elements.indexOf(cards.at(-1)) < view.elements.indexOf(carousels[0]));
  assert.equal(view.filter(componentNamed('MermaidDiagram')).length, 0);
});

test('프로젝트 구성은 세로 흐름이며 이커머스는 분리된 시안용 연결을 사용하지 않는다', () => {
  for (const diagram of deploymentDiagrams) {
    assert.match(diagram.source, /^flowchart TB\n/u);
    assert.match(diagram.compactSource, /^flowchart TB\n/u);
    assert.ok(diagram.description.trim());
  }
  assert.doesNotMatch(commerce.source + commerce.compactSource, /~~~|BusinessClient|SharedClient/u);
});


test('포트폴리오의 외부 실험 링크는 갤러리의 실제 공개 작품을 가리키고 API·추론 경로와 분리한다', () => {
  const experiments = new Map(agentExperiments.map(experiment => [experiment.id, experiment]));
  for (const item of portfolioLinkedExperiments.flatMap(group => group.experiments)) {
    const experiment = experiments.get(item.id);
    assert.ok(experiment?.demoUrl && !experiment.hidden, item.id);
    assert.ok(portfolio.source.includes(item.label), item.label);
  }
  for (const source of [portfolio.source, portfolio.compactSource]) {
    const graph = edges(source);
    for (const node of ['GPTSites', 'StaticDemo']) {
      assert.equal(graph.some(([from]) => from === node), false);
      assert.equal(graph.some(([from, to]) => from !== 'Browser' && to === node), false);
    }
  }
});

test('포트폴리오 API 기둥은 직선이고 두 외부 데모는 데스크톱·모바일 모두 같은 오른쪽으로 분기한다', () => {
  for (const layout of Object.values(portfolioDiagramLayouts)) {
    const byId = new Map(layout.nodes.map(node => [node.id, node]));
    const center = id => byId.get(id).x + byId.get(id).width / 2;
    const mainIds = ['PortfolioPages', 'Browser', 'PiApi', 'ColabTunnel', 'Colab'];
    assert.ok(mainIds.every(id => center(id) === center('Browser')));
    assert.ok(['GPTSites', 'StaticDemo'].every(id => byId.get(id).x > byId.get('Browser').x + byId.get('Browser').width));
    for (const { label } of portfolioLinkedExperiments[1].experiments) {
      assert.ok(byId.get('StaticDemo').lines.includes(label));
    }
    assert.ok(byId.get('StaticDemo').height >= byId.get('StaticDemo').lines.length * 24 + 40);
    assert.ok(byId.get('StaticDemo').y + byId.get('StaticDemo').height + 20 <= layout.height);
    assert.deepEqual(layout.links.map(({ from, to }) => [from, to]).sort(), edges(portfolio.source).sort());
    for (const node of layout.nodes) {
      assert.ok(node.x >= 0 && node.y >= 0 && node.x + node.width <= layout.width && node.y + node.height <= layout.height);
    }
    for (const link of layout.links) {
      for (let i = 1; i < link.points.length; i++) {
        const [x, y] = link.points[i];
        const [px, py] = link.points[i - 1];
        assert.ok(x === px || y === py, `${link.from}-${link.to}`);
      }
    }
  }
});

test('캐러셀은 프로젝트마다 맞는 그림을 그리고, 전용 그림이 없는 프로젝트만 Mermaid로 그린다', () => {
  const expected = { portfolio: 'PortfolioDeploymentDiagram', 'e-commerce': 'ECommerceDeploymentDiagram',
    'shared-infrastructure': 'SharedInfrastructureDeploymentDiagram' };
  for (const diagram of deploymentDiagrams) {
    const { name, props } = carouselDiagramFor(diagram);
    assert.equal(name, expected[diagram.id] ?? 'MermaidDiagram', diagram.id);
    assert.equal(props.title, diagram.title);
    assert.equal(props.description, diagram.description);
    assert.equal(typeof props.onSettled, 'function');
    if (name === 'MermaidDiagram') {
      assert.equal(props.diagram, diagram.source);
      assert.equal(props.compactDiagram, diagram.compactSource);
      // 꺾임 펴기는 챗봇 구조 실험 흐름도만 켠다.
      assert.equal(props.straightenEdges, undefined);
    }
  }
  assert.ok(deploymentDiagrams.some(({ id }) => !expected[id]), '전용 그림이 없는 프로젝트도 하나 이상 있다');
});


test('이커머스의 프런트·백엔드·추론·공용 파일과 채팅은 하나의 연결된 프로젝트이며 클라이언트는 중복하지 않는다', () => {
  for (const source of [commerce.source, commerce.compactSource]) {
    const ids = [...source.matchAll(/^\s+(\w+)\[/gmu)].map(([, id]) => id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(ids.filter(id => id === 'Browser').length, 1);
    assert.equal(ids.filter(id => id === 'Workers').length, 1);
    const graph = edges(source);
    const reached = new Set(['Browser']);
    let changed = true;
    while (changed) {
      changed = false;
      for (const [from, to] of graph) {
        if (!reached.has(from) && !reached.has(to)) continue;
        for (const id of [from, to]) if (!reached.has(id)) { reached.add(id); changed = true; }
      }
    }
    assert.deepEqual(reached, new Set(ids));
    assert.ok(graph.some(([from, to]) => from === 'Workers' && to === 'InferenceTunnel'));
    assert.ok(graph.some(([from, to]) => from === 'InferenceTunnel' && to === 'LLM'));
    assert.equal(graph.some(([from, to]) => from === 'Browser' && to === 'LLM'), false);
  }
});


test('메모리 비교의 합계·배율은 서비스별 값에서 계산한 값과 같다', () => {
  assert.equal(new Set(deploymentMemoryServices.map(service => service.id)).size, deploymentMemoryServices.length);
  for (const service of deploymentMemoryServices) for (const key of ['before', 'after']) assert.ok(Number.isFinite(service[key]) && service[key] > 0);
  const sum = (rows, key) => Number(rows.reduce((total, row) => total + row[key], 0).toFixed(2));
  const before = sum(deploymentMemoryServices, 'before');
  const after = sum(deploymentMemoryServices, 'after');
  assert.deepEqual(deploymentMemoryTotals.map(total => [total.before, total.after]), [[before, after]]);
  assert.equal(deploymentMemoryComparison.before.memoryMiB, before);
  assert.equal(deploymentMemoryComparison.after.memoryMiB, after);
  assert.equal(Number((before / after).toFixed(1)), deploymentMemoryComparison.ratio);
  assert.equal(Number(((1 - after / before) * 100).toFixed(2)), deploymentMemoryComparison.reductionPercent);
});


test('메모리 비교 라벨은 단계와 나머지(언어·실행 환경)를 나눠 표시한다', () => {
  const view = renderMemory();
  const labels = view.find(({ type, props }) => type === 'div' && props.className === 'chartLabels');
  const rows = childElements(labels);
  const comparison = deploymentMemoryComparison;
  assert.deepEqual(rows.map((row) => childElements(row).map(({ type, props }) => [type, props.children])),
    [comparison.before, comparison.after].map(({ label }) => {
      const [phase, ...details] = label.split(' · ');
      return [['strong', phase], ['span', details.join(' · ')]];
    }));
  assert.equal(view.filter(({ type }) => type === 'br').length, 0);
});

test('메모리 기록은 정적 요약과 전후 비교 표 하나로 표시하고 이관 탭에 한 번만 둔다', async () => {
  const migration = renderStatic('features/architecture/ui/InfrastructureMigration.tsx', {
    stubs: { 'features/architecture/ui/DeploymentMemoryHistory': stubModule('DeploymentMemoryHistory') },
  });
  assert.equal(migration.filter(componentNamed('DeploymentMemoryHistory')).length, 1);
  const reasons = migration.find(({ type, props }) => type === 'ul' && props.className === 'reasons');
  assert.deepEqual(childElements(reasons).map(({ key }) => key), infrastructureMigrationReasons.map(({ id }) => id));

  // renderStatic은 훅·fetch를 쓰면 실패한다: 메모리 기록은 클라이언트 상태 없는 정적 HTML이다.
  const view = renderMemory();
  assert.deepEqual([view.fetches.length, view.injected.length], [0, 0]);
  assert.equal(view.filter(({ type }) => type === 'table').length, 1);
  const rows = view.filter(({ type, props }) => type === 'tr' && props['data-memory-service']);
  assert.deepEqual(rows.map(({ props }) => props['data-memory-service']), deploymentMemoryServices.map(({ id }) => id));
  for (const row of [...rows, ...view.filter(({ type, props }) => type === 'tr' && props['data-memory-total'])]) {
    const [head, ...cells] = childElements(row);
    assert.equal(head.type, 'th');
    assert.equal(head.props.scope, 'row');
    // 좁은 화면 CSS가 attr(data-label)로 열 이름을 보여 주므로 값 칸마다 열 이름이 붙는다.
    assert.equal(cells.length, 2);
    for (const cell of cells) assert.ok(cell.props['data-label']);
  }
  assert.equal(htmlIds(view.html).has('host-memory-title'), false);
  for (const removed of ['deploymentHostMemoryHistory', 'baselineA', 'baselineB']) assert.equal(removed in deploymentModule, false, removed);

  const css = await readFile(new URL('../../../../src/features/architecture/ui/DeploymentMemoryHistory.module.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /hostTable/u);
  assert.match(css, /content: attr\(data-label\)/u);
  assert.doesNotMatch(css, /overflow-x: (?:auto|scroll)|min-width: \d{3,}px/u);
});

test('메모리 요약은 눈금과 상단 여유가 있는 세로 막대에서 같은 0 기준·실제 수치 비율을 사용한다', async () => {
  const view = renderMemory();
  const plot = view.find(({ props }) => props['data-memory-chart'] === 'columns');
  const axisMax = plot.props['data-memory-axis-max'];
  const values = [deploymentMemoryComparison.before.memoryMiB, deploymentMemoryComparison.after.memoryMiB];
  const step = 1000;
  // 축 최댓값은 가장 큰 값보다 크거나 같은 다음 눈금이고, 눈금은 0부터 같은 간격이다.
  assert.equal(axisMax % step, 0);
  assert.ok(axisMax >= Math.max(...values) && axisMax - Math.max(...values) < step);
  const ticks = view.filter(({ props }) => props['data-memory-tick'] !== undefined);
  assert.deepEqual(ticks.map(({ props }) => props['data-memory-tick']),
    Array.from({ length: axisMax / step + 1 }, (_, index) => index * step));
  for (const { props } of ticks) assert.equal(props.style.bottom, `${(props['data-memory-tick'] / axisMax) * 100}%`);

  const bars = view.filter(({ props }) => props['data-memory-bar']);
  assert.deepEqual(bars.map(({ props }) => [props['data-memory-bar'], props['data-memory-mib']]), [['before', values[0]], ['after', values[1]]]);
  for (const [index, bar] of bars.entries()) {
    const row = index ? deploymentMemoryComparison.after : deploymentMemoryComparison.before;
    assert.equal(bar.props.role, 'group');
    assert.ok(bar.props['aria-label'].includes(row.label) && bar.props['aria-label'].includes(row.value));
    const [fill] = childElements(bar);
    // 막대 높이는 같은 0 기준에서 실제 수치에 비례하고, 폭으로 그리지 않는다.
    assert.equal(fill.props.style.height, `${(row.memoryMiB / axisMax) * 100}%`);
    assert.equal(fill.props.style.width, undefined);
    assert.equal(fill.props['aria-hidden'], 'true');
  }

  const figure = view.find(({ type }) => type === 'figure');
  const ids = htmlIds(view.html);
  assert.ok(ids.has(figure.props['aria-labelledby']) && ids.has(figure.props['aria-describedby']));
  assert.equal(view.find(({ props }) => props.className === 'flowArrow').props['aria-hidden'], 'true');

  const css = await readFile(new URL('../../../../src/features/architecture/ui/DeploymentMemoryHistory.module.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /barTrack|chartAxis\s*\{/u);
  const markStyle = css.match(/\.barFill\s*\{([^}]+)\}/u)?.[1];
  assert.ok(markStyle);
  assert.doesNotMatch(markStyle, /min-height|scale|gradient|border:/u);
});

test('메모리 기록 화면은 자료 날짜·정리 문구를 렌더링하지 않는다', () => {
  const { html } = renderMemory();
  for (const value of Object.values(deploymentMemorySource)) assert.equal(html.includes(value), false, value);
  assert.doesNotMatch(html, /\d{4}-\d{2}-\d{2}|20\d{2}년/u);
});

test('구성 상세는 독립 탭으로 옮기고 소개에는 짧은 안내를 한 번만 남긴다', async () => {
  // 배포 구성 본문은 정적 HTML이다(훅·fetch를 쓰면 renderStatic이 실패한다).
  const overview = renderOverview();
  assert.equal(overview.find(({ type }) => type === 'section').props.id, 'deployment-overview');
  assert.deepEqual([overview.fetches.length, overview.injected.length], [0, 0]);

  const page = await renderSitePage('app/about-me/page.tsx', { pathname: '/about-me' });
  for (const name of ['DeploymentOverview', 'DevelopmentEnvironmentOverview']) assert.equal(page.filter(componentNamed(name)).length, 0, name);
  const previews = page.filter(componentNamed('ArchitecturePreview'));
  assert.equal(previews.length, 1);
  const order = [page.find(({ props }) => props.id === 'featured-projects'), previews[0], page.find(componentNamed('AiWorkflowPreview'))]
    .map((element) => page.elements.indexOf(element));
  assert.ok(order.every((position, index) => position >= 0 && (!index || position > order[index - 1])), String(order));

  const architecture = await renderSitePage('app/about-me/architecture/page.tsx');
  for (const name of ['DeploymentOverview', 'DevelopmentEnvironmentOverview']) assert.equal(architecture.filter(componentNamed(name)).length, 1, name);
});

test('공개 데이터에 내부 주소·키·파일 경로나 미검증 현재 온라인 주장을 싣지 않는다', () => {
  const content = JSON.stringify({ deploymentProjects, deploymentDiagrams, infrastructureTransition, infrastructureMigrationReasons, deploymentMemoryComparison, deploymentMemoryServices, deploymentMemorySource });
  assert.doesNotMatch(content, /https?:\/\/|localhost|127\.0\.0\.1|192\.168\.|10\.\d+\.|\.local\b|\btoken\b|api[_-]?key|[A-Z]:[\\/]|docs\/ops\/history/iu);
  assert.doesNotMatch(content, /현재 온라인|항상 온라인|현재 정상 가동|현재 연결됨/u);
});
