import assert from 'node:assert/strict';
import test from 'node:test';
import { renderSitePage } from '../../../support/recordedRender.mjs';
import { researchTabs } from '../../../../src/features/research/data/research.ts';
import { researchTabForAnchor } from '../../../../src/features/research/navigation/researchAnchors.ts';
import { renderResearchPanels } from './researchRender.mjs';

const anchorsIn = (html) => [...html.matchAll(/\bid="(research-[^"]+)"/gu)].map(([, id]) => id);

test('연구 페이지 첫 화면은 기본 탭 본문만 그리고, 다른 탭 본문은 넘겨받기만 한다', async () => {
  const page = await renderSitePage('app/about-me/research/page.tsx', { pathname: '/about-me/research' });
  const shown = anchorsIn(page.html).map(researchTabForAnchor).filter(Boolean);
  assert.ok(shown.length > 0);
  // 탭 막대 앵커(research-panel-*)가 아닌 본문 앵커는 모두 기본 탭(이력) 것이다.
  const sections = anchorsIn(page.html).filter((id) => !id.startsWith('research-panel-') && researchTabForAnchor(id));
  assert.ok(sections.length > 0);
  for (const id of sections) assert.equal(researchTabForAnchor(id), 'overview', id);
  assert.match(page.html, /id="research-panel-overview"/u);
  // 조정자는 탭마다 미리 그린 본문을 받는다(본문을 직접 불러오지 않는다).
  const viewer = page.find(({ type, props }) => typeof type === 'function' && type.name === 'ResearchViewer' && props.panels);
  assert.ok(viewer);
  assert.deepEqual(Object.keys(viewer.props.panels).sort(), researchTabs.map(({ id }) => id).sort());
});

test('탭 본문의 이동 앵커는 해시·도구 이동이 여는 바로 그 탭에 있다', () => {
  const seen = new Set();
  for (const { id: tab } of researchTabs) {
    const anchors = anchorsIn(renderResearchPanels(tab).html).filter((id) => researchTabForAnchor(id) !== null);
    assert.ok(anchors.length > 0, tab);
    for (const anchor of anchors) {
      assert.equal(researchTabForAnchor(anchor), tab, `${tab}: ${anchor}`);
      assert.equal(seen.has(anchor), false, `${anchor}가 두 탭에 있다`);
      seen.add(anchor);
    }
  }
});
