import { act, browserWindow, mountClient } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadSiteModule, renderRecorded } from '../../../support/recordedRender.mjs';
import { carouselDiagramFor, childElements, htmlIds } from './architectureRender.mjs';
import { commerceConnectionPath, commerceDiagramGroups, commerceDiagramLinks, commerceDiagramNodes, commerceDiagramSize } from '../../../../src/features/architecture/data/commerceDiagram.ts';
import { deploymentDiagrams } from '../../../../src/features/architecture/data/deployment.ts';

const commerce = deploymentDiagrams.find(diagram => diagram.id === 'e-commerce');
const nodeById = new Map(commerceDiagramNodes.map(node => [node.id, node]));
const edgeKey = (from, to) => `${from}-${to}`;

test('수동 SVG는 기존 상세도의 모든 노드와 의미 연결을 유지한다', () => {
  const ids = [...commerce.source.matchAll(/^\s+(\w+)\[/gmu)].map(([, id]) => id);
  const edges = [...commerce.source.matchAll(/\b(\w+) -->[^\n]*?\b(\w+)\s*$/gmu)].map(([, from, to]) => edgeKey(from, to));
  assert.deepEqual(new Set(nodeById.keys()), new Set(ids));
  assert.deepEqual(new Set(commerceDiagramLinks.map(({ from, to }) => edgeKey(from, to))), new Set(edges));
  assert.equal(nodeById.size, commerceDiagramNodes.length);
  assert.equal(commerceDiagramLinks.length, edges.length);
});

test('업무와 공용 인프라는 같은 높이와 폭의 대칭 열이며 카드끼리 겹치지 않는다', () => {
  const [business, shared] = commerceDiagramGroups;
  for (const key of ['y', 'width', 'height']) assert.equal(business[key], shared[key]);
  assert.equal(business.x, commerceDiagramSize.width - shared.x - shared.width);
  for (const node of commerceDiagramNodes) {
    assert.ok(node.x >= 0 && node.y >= 0);
    assert.ok(node.x + node.width <= commerceDiagramSize.width);
    assert.ok(node.y + node.height <= commerceDiagramSize.height);
    for (const other of commerceDiagramNodes) {
      if (node.id === other.id) continue;
      assert.ok(node.x + node.width <= other.x || other.x + other.width <= node.x || node.y + node.height <= other.y || other.y + other.height <= node.y, `${node.id} / ${other.id}`);
    }
  }
  assert.equal(nodeById.get('CommerceTunnel').y, nodeById.get('InfraTunnel').y);
  assert.equal(nodeById.get('CommerceAPI').y, nodeById.get('InfraGateway').y);
});

test('모든 선은 해당 카드 경계에서 시작하고 끝나며 다른 카드 내부를 지나지 않는다', () => {
  const onBoundary = ([x, y], node) => (
    ((x === node.x || x === node.x + node.width) && y >= node.y && y <= node.y + node.height)
    || ((y === node.y || y === node.y + node.height) && x >= node.x && x <= node.x + node.width)
  );
  for (const link of commerceDiagramLinks) {
    assert.ok(onBoundary(link.route[0], nodeById.get(link.from)), link.from);
    assert.ok(onBoundary(link.route.at(-1), nodeById.get(link.to)), link.to);
    assert.doesNotThrow(() => commerceConnectionPath(link.route));
    for (let index = 1; index < link.route.length; index++) {
      const [x, y] = link.route[index];
      const [previousX, previousY] = link.route[index - 1];
      for (const node of commerceDiagramNodes) {
        const crosses = x === previousX
          ? x > node.x && x < node.x + node.width && Math.max(y, previousY) > node.y && Math.min(y, previousY) < node.y + node.height
          : y > node.y && y < node.y + node.height && Math.max(x, previousX) > node.x && Math.min(x, previousX) < node.x + node.width;
        assert.equal(crosses, false, `${link.from}-${link.to} crosses ${node.id}`);
      }
    }
  }
  assert.throws(() => commerceConnectionPath([[0, 0], [1, 1]]), /orthogonal/u);
});

test('브라우저는 인증 서버로 바로 가지 않고 업무 DB는 공용 인프라로 연결하지 않는다', () => {
  assert.equal(commerceDiagramLinks.some(link => link.from === 'Browser' && link.to === 'InfraAuth'), false);
  assert.equal(commerceDiagramLinks.some(link => link.from === 'CommerceDB' && link.to.startsWith('Infra')), false);
});

test('고객·관리자 Workers는 별도 추론 Tunnel 뒤의 LLM에 연결한다', () => {
  const links = new Set(commerceDiagramLinks.map(link => edgeKey(link.from, link.to)));
  assert.ok(links.has('Workers-InferenceTunnel'));
  assert.ok(links.has('InferenceTunnel-LLM'));
  assert.equal(links.has('Workers-LLM'), false);
  assert.equal(links.has('CommerceTunnel-LLM'), false);
  assert.equal(links.has('InfraTunnel-LLM'), false);
});


const React = createRequire(import.meta.url)('react');
const PROPS = { title: '이커머스 제목', description: '첫 줄\n둘째 줄', compactDiagram: 'flowchart TB\n  A --> B' };

/** 간략도 자리에 들어가는 MermaidDiagram은 받은 값만 기록한다(머메이드 동작은 자체 테스트가 본다). */
const mermaidCalls = [];
function MermaidDiagram(props) {
  mermaidCalls.push(props);
  return null;
}
const ECommerceDiagram = loadSiteModule('features/architecture/diagrams/ECommerceDeploymentDiagram.tsx', {
  stubs: { 'components/diagrams/MermaidDiagram': { __esModule: true, default: MermaidDiagram } },
}).default;

/** (max-width: 760px) 조건을 바꿀 수 있는 matchMedia다. change 구독도 기록한다. */
function useCompactMedia(t, matches) {
  const previous = browserWindow.matchMedia;
  const queries = new Map();
  browserWindow.matchMedia = (query) => {
    if (!queries.has(query)) {
      const listeners = new Set();
      queries.set(query, { media: query, matches, listeners,
        addEventListener: (type, listener) => { if (type === 'change') listeners.add(listener); },
        removeEventListener: (type, listener) => { if (type === 'change') listeners.delete(listener); } });
    }
    return queries.get(query);
  };
  t.after(() => { browserWindow.matchMedia = previous; });
  return queries;
}

test('데스크톱 그림은 데이터의 모든 노드·연결을 그리고 제목·설명을 가리키는 이미지 역할이다', () => {
  const view = renderRecorded(ECommerceDiagram, PROPS);
  const nodes = view.filter(({ props }) => props['data-commerce-node']);
  const links = view.filter(({ props }) => props['data-commerce-link']);
  assert.deepEqual(nodes.map(({ props }) => props['data-commerce-node']), commerceDiagramNodes.map(({ id }) => id));
  assert.deepEqual(links.map(({ props }) => [props['data-commerce-link'], props.d]),
    commerceDiagramLinks.map((link) => [edgeKey(link.from, link.to), commerceConnectionPath(link.route)]));
  assert.deepEqual(view.filter(({ props }) => props['data-commerce-group']).map(({ props }) => props['data-commerce-group']),
    commerceDiagramGroups.map(({ id }) => id));
  const marker = view.find(({ type }) => type === 'marker');
  for (const { props } of links) assert.equal(props.markerEnd, `url(#${marker.props.id})`);

  const viewport = view.find(({ props }) => props.role === 'img');
  const caption = view.find(({ type }) => type === 'figcaption');
  const description = view.find(({ type, props }) => type === 'ul' && props.id === viewport.props['aria-describedby']);
  assert.equal(viewport.props['aria-labelledby'], caption.props.id);
  assert.ok(htmlIds(view.html).has(caption.props.id));
  assert.deepEqual(childElements(description).map(({ props }) => props.children), ['첫 줄', '둘째 줄']);
  assert.equal(view.find(({ props }) => props['data-diagram-status']).props['data-diagram-status'], 'ready');
  // 서버 렌더는 데스크톱 그림이며 간략도 렌더러를 부르지 않는다.
  assert.equal(view.filter(({ type }) => type === MermaidDiagram).length, 0);
  assert.equal(view.filter(({ props }) => 'dangerouslySetInnerHTML' in props).length, 0);
  assert.doesNotMatch(view.html, /https?:\/\//u);
});

test('넓은 화면은 정적 SVG를 그리고 바로 준비 완료를 알린다', async (t) => {
  useCompactMedia(t, false);
  mermaidCalls.length = 0;
  let settled = 0;
  const { container, unmount } = await mountClient(React.createElement(ECommerceDiagram, { ...PROPS, onSettled: () => { settled += 1; } }));
  assert.equal(settled, 1);
  assert.equal(mermaidCalls.length, 0);
  assert.equal(container.firstChild.nodeName, 'FIGURE');
  await unmount();
});

test('좁은 화면은 간략 Mermaid 그림에 준비 알림을 넘기고, 화면이 넓어지면 SVG로 바꿔 알린다', async (t) => {
  const queries = useCompactMedia(t, true);
  mermaidCalls.length = 0;
  let settled = 0;
  const onSettled = () => { settled += 1; };
  const { container, unmount } = await mountClient(React.createElement(ECommerceDiagram, { ...PROPS, onSettled }));
  const compact = queries.get('(max-width: 760px)');
  assert.ok(compact, '모바일 간략도 기준은 다른 그림과 같은 760px이다');
  const last = mermaidCalls.at(-1);
  assert.equal(last.diagram, PROPS.compactDiagram);
  assert.equal(last.title, PROPS.title);
  assert.equal(last.description, PROPS.description);
  assert.equal(last.onSettled, onSettled);
  assert.equal(last.straightenEdges, undefined);
  // 간략도가 직접 알리므로 이 단계에서는 알리지 않는다.
  assert.equal(settled, 0);
  assert.equal(container.firstChild, null);

  await act(() => {
    compact.matches = false;
    for (const listener of compact.listeners) listener();
  });
  assert.equal(container.firstChild.nodeName, 'FIGURE');
  assert.equal(settled, 1);
  await unmount();
  assert.equal(compact.listeners.size, 0);
});

test('배포 캐러셀은 이커머스 슬라이드에 이 그림과 간략 소스를 넘긴다', () => {
  const diagram = carouselDiagramFor(commerce);
  assert.equal(diagram.name, 'ECommerceDeploymentDiagram');
  assert.equal(diagram.props.compactDiagram, commerce.compactSource);
  assert.equal(diagram.props.title, commerce.title);
  assert.equal(diagram.props.description, commerce.description);
  assert.equal(typeof diagram.props.onSettled, 'function');
});

test('그림 색은 사이트 테마 변수를 따른다', async () => {
  const css = await readFile(new URL('../../../../src/features/architecture/diagrams/ECommerceDeploymentDiagram.module.css', import.meta.url), 'utf8');
  assert.match(css, /var\(--text\)/u);
  assert.match(css, /var\(--accent\)/u);
});
