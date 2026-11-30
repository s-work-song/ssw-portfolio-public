import assert from 'node:assert/strict';
import test from 'node:test';
import { renderSitePage } from '../../../support/recordedRender.mjs';

/*
 * 소개 하위 페이지의 제목은 단계를 건너뛰지 않는다(h3 다음에 바로 h5가 오지 않는다).
 * 화면 읽기 도구는 제목 단계로 문서 구조를 짚으므로, 보이는 크기와 별개로 단계를 지킨다.
 * 레이아웃의 h1 아래에서 시작하므로 첫 제목은 h2까지 허용한다.
 */
const PAGES = [
  ['app/about-me/page.tsx', '/about-me'],
  ['app/about-me/resume/page.tsx', '/about-me/resume'],
  ['app/about-me/cover-letter/page.tsx', '/about-me/cover-letter'],
];

for (const [entry, pathname] of PAGES) {
  test(`${pathname} 제목은 단계를 건너뛰지 않는다`, async () => {
    const { html } = await renderSitePage(entry, { pathname });
    const levels = [...html.matchAll(/<h([1-6])[\s>]/gu)].map(([, level]) => Number(level));
    assert.ok(levels.length > 0);
    let previous = 1;
    for (const [index, level] of levels.entries()) {
      assert.ok(level <= previous + 1, `${index}번째 제목 h${previous} 다음 h${level}`);
      previous = level;
    }
  });
}
