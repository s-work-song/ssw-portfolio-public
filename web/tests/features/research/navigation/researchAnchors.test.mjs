import assert from 'node:assert/strict';
import test from 'node:test';
import { researchTabs } from '../../../../src/features/research/data/research.ts';
import { PORTFOLIO_RESEARCH_YEARS } from '../../../../src/features/portfolio-tools/view.ts';
import { isResearchTabId, researchTabForAnchor } from '../../../../src/features/research/navigation/researchAnchors.ts';

test('탭 패널 앵커는 그 탭을, 연구 여정의 연도 앵커는 이력 탭을 연다', () => {
  for (const { id } of researchTabs) assert.equal(researchTabForAnchor(`research-panel-${id}`), id);
  for (const year of PORTFOLIO_RESEARCH_YEARS) assert.equal(researchTabForAnchor(`research-year-${year}`), 'overview');
});

test('연구 페이지에 없는 앵커와 프로토타입 키는 탭으로 잡히지 않는다', () => {
  for (const anchor of ['', 'research-panel-', 'research-panel-unknown', 'research-year-1999', 'constructor',
    '__proto__', 'research-panel-constructor', 'development-environment']) {
    assert.equal(researchTabForAnchor(anchor), null, anchor);
  }
  assert.equal(isResearchTabId('toString'), false);
});
