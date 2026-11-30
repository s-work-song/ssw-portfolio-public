import { act, mountClient } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { sharedInfrastructureDeploymentSource, sharedInfrastructureServices } from '../../../../src/features/architecture/data/sharedInfrastructureDiagram.ts';
import { loadSiteModule, renderRecorded } from '../../../support/recordedRender.mjs';
import { childElements, htmlIds } from './architectureRender.mjs';

const React = createRequire(import.meta.url)('react');
const Diagram = loadSiteModule('features/architecture/diagrams/SharedInfrastructureDeploymentDiagram.tsx').default;
const PROPS = { title: '공용 인프라 제목', description: '첫 줄\n\n둘째 줄' };

test('주요 공용 기능과 운영 기능은 이름과 역할이 있는 개별 서비스 카드로 나눈다', () => {
  assert.equal(new Set(sharedInfrastructureServices.map(service => service.id)).size, sharedInfrastructureServices.length);
  for (const service of sharedInfrastructureServices) {
    assert.ok(service.title && service.role);
    assert.ok(sharedInfrastructureDeploymentSource.includes(`${service.id}["${service.title}`));
  }
  assert.doesNotMatch(sharedInfrastructureDeploymentSource, /Services\[/u);
});

test('공용 인프라 도식에는 다른 프로젝트나 내부 주소를 싣지 않는다', () => {
  assert.doesNotMatch(sharedInfrastructureDeploymentSource, /CommerceAPI|Asset|https?:\/\/|localhost|\bport\b|[A-Z]:[\\/]/iu);
});

test('데스크톱 SVG와 모바일 카드 목록은 같은 서비스 정보를 같은 순서로 그린다', () => {
  const view = renderRecorded(Diagram, PROPS);
  const ids = sharedInfrastructureServices.map(({ id }) => id);
  const desktop = view.find(({ props }) => props.role === 'img' && props.className?.split(' ').includes('desktop'));
  const mobile = view.find(({ type, props }) => type === 'div' && props.className === 'mobile');
  assert.ok(desktop && mobile);
  // SVG 그룹(g)과 모바일 목록(li)이 각각 서비스마다 한 번씩, 데이터 순서대로 나온다.
  for (const tag of ['g', 'li']) {
    const cards = view.filter(({ type, props }) => type === tag && props['data-infra-service']);
    assert.deepEqual(cards.map(({ props }) => props['data-infra-service']), ids, tag);
  }
  for (const service of sharedInfrastructureServices) {
    assert.equal(view.html.split(`>${service.title}<`).length - 1, 2, service.id);
    assert.equal(view.html.split(`>${service.role}<`).length - 1, 2, service.id);
  }
});

test('그림 영역은 제목·설명을 가리키는 이미지 역할이고 외부 요청이나 HTML 주입 없이 그린다', () => {
  const view = renderRecorded(Diagram, PROPS);
  const viewport = view.find(({ props }) => props.role === 'img');
  const caption = view.find(({ type }) => type === 'figcaption');
  const description = view.find(({ type, props }) => type === 'ul' && props.id === viewport.props['aria-describedby']);
  assert.equal(viewport.props['aria-labelledby'], caption.props.id);
  assert.ok(htmlIds(view.html).has(caption.props.id));
  assert.equal(caption.props.children, PROPS.title);
  // 설명은 빈 줄을 뺀 한 줄씩 목록이 된다.
  assert.deepEqual(childElements(description).map(({ props }) => props.children), ['첫 줄', '둘째 줄']);
  assert.equal(view.filter(({ props }) => 'dangerouslySetInnerHTML' in props).length, 0);
  assert.doesNotMatch(view.html, /https?:\/\//u);
  // 화살표 표식은 그림 안의 marker를 가리킨다.
  const marker = view.find(({ type }) => type === 'marker');
  for (const path of view.filter(({ props }) => props.markerEnd)) assert.equal(path.props.markerEnd, `url(#${marker.props.id})`);
});

test('정적 SVG는 마운트 직후 캐러셀에 준비 완료를 한 번 알린다', async () => {
  let settled = 0;
  const onSettled = () => { settled += 1; };
  const { unmount } = await mountClient(React.createElement(Diagram, { ...PROPS, onSettled }));
  assert.equal(settled, 1);
  await act(() => {});
  assert.equal(settled, 1);
  await unmount();
});

test('좁은 화면에서는 SVG를 숨기고 모바일 카드 목록을 보여 준다', async () => {
  const css = await readFile(new URL('../../../../src/features/architecture/diagrams/SharedInfrastructureDeploymentDiagram.module.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*\.desktop \{ display: none/u);
  assert.match(css, /\.mobile \{ display: block/u);
});
