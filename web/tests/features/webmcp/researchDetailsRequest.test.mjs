import assert from 'node:assert/strict';
import test from 'node:test';
import {
  consumePortfolioResearchDetailsRequest,
  portfolioResearchDetailsRequestFrom,
  publishPortfolioResearchDetailsRequest,
  PORTFOLIO_RESEARCH_DETAILS_EVENT,
} from '../../../src/features/webmcp/portfolioView.ts';

/** 세션 저장소와 이벤트만 있는 창이다. blocked면 저장소 접근이 예외를 던진다(사생활 보호 모드 등). */
function installWindow(t, { blocked = false } = {}) {
  const values = new Map();
  const events = [];
  const guard = () => { if (blocked) throw new DOMException('denied', 'SecurityError'); };
  globalThis.window = {
    sessionStorage: {
      getItem: (key) => { guard(); return values.get(key) ?? null; },
      setItem: (key, value) => { guard(); values.set(key, String(value)); },
      removeItem: (key) => { guard(); values.delete(key); },
    },
    dispatchEvent: (event) => { events.push(event); return true; },
  };
  globalThis.CustomEvent ??= class extends Event { constructor(type, init) { super(type); this.detail = init?.detail; } };
  t.after(() => { delete globalThis.window; });
  return { values, events };
}

test('상세 제어 지시는 동작과 연도가 맞을 때만 받아들인다', () => {
  assert.deepEqual(portfolioResearchDetailsRequestFrom({ mode: 'expand' }), { mode: 'expand' });
  assert.deepEqual(portfolioResearchDetailsRequestFrom({ mode: 'collapse', year: '2025' }), { mode: 'collapse', year: '2025' });
  for (const bad of [null, undefined, 'expand', { mode: 'open' }, { mode: 'expand', year: '1999' }, { mode: 'expand', year: 2025 }]) {
    assert.equal(portfolioResearchDetailsRequestFrom(bad), null, JSON.stringify(bad));
  }
});

test('저장소가 되면 지시를 한 번만 꺼내 쓰고, 막혀 있으면 저장된 지시가 없어 이벤트에 실린 지시로 대신한다', (t) => {
  const open = installWindow(t);
  publishPortfolioResearchDetailsRequest('expand', '2025');
  assert.equal(open.events.at(-1).type, PORTFOLIO_RESEARCH_DETAILS_EVENT);
  assert.deepEqual(consumePortfolioResearchDetailsRequest(), { mode: 'expand', year: '2025' });
  assert.equal(consumePortfolioResearchDetailsRequest(), null);

  const blocked = installWindow(t, { blocked: true });
  publishPortfolioResearchDetailsRequest('collapse');
  const { detail } = blocked.events.at(-1);
  // CareerTimeline의 이벤트 처리기와 같은 순서: 저장소 먼저, 없으면 이벤트의 지시.
  assert.equal(consumePortfolioResearchDetailsRequest(), null);
  assert.deepEqual(consumePortfolioResearchDetailsRequest() ?? portfolioResearchDetailsRequestFrom(detail), { mode: 'collapse' });
});
