import assert from 'node:assert/strict';
import test from 'node:test';
import { getBasePath, getRagApiBaseUrl, withBasePath } from '../../src/lib/env.ts';

/** 실행 중에 바꾼 환경 변수를 테스트가 끝나면 되돌린다. */
function withEnv(t, values) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
}

test('배포 앞 경로가 없으면 사이트 경로를 그대로 쓰고, 있으면 앞에 붙인다', (t) => {
  withEnv(t, { NEXT_PUBLIC_BASE_PATH: undefined });
  assert.equal(getBasePath(), '');
  assert.equal(withBasePath('/images/a.webp'), '/images/a.webp');
  process.env.NEXT_PUBLIC_BASE_PATH = '/ssw-portfolio-public';
  assert.equal(withBasePath('/images/a.webp'), '/ssw-portfolio-public/images/a.webp');
});

test('API 주소는 앞뒤 공백을 떼고, 비었거나 공백뿐이면 서버 기능이 없는 배포로 본다', (t) => {
  withEnv(t, { NEXT_PUBLIC_RAG_API_BASE_URL: '  https://api.example.test/  ' });
  assert.equal(getRagApiBaseUrl(), 'https://api.example.test/');
  for (const blank of ['', '   ', undefined]) {
    if (blank === undefined) delete process.env.NEXT_PUBLIC_RAG_API_BASE_URL; else process.env.NEXT_PUBLIC_RAG_API_BASE_URL = blank;
    assert.equal(getRagApiBaseUrl(), undefined);
  }
});

test('비공개 저장소가 Node에서 바로 부르는 화면 조회 모듈은 env 모듈을 거쳐도 그대로 불러와진다', async (t) => {
  withEnv(t, { NEXT_PUBLIC_BASE_PATH: '/ssw-portfolio-public' });
  const view = await import('../../src/features/webmcp/portfolioView.ts');
  assert.equal(typeof view.resolvePortfolioViewTarget, 'function');
  assert.equal(typeof view.readPortfolioViewState, 'function');
  // 하위 경로 배포의 주소도 앞 경로를 벗겨 같은 화면으로 읽는다.
  globalThis.window = { location: { hash: '' } };
  globalThis.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  assert.equal(view.readPortfolioViewState('/ssw-portfolio-public/about-me/research/').page,
    view.readPortfolioViewState('/about-me/research/').page);
});
