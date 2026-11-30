import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadTsxModule } from '../../../support/tsxModule.mjs';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

test('설정 화면은 채팅 글꼴 미리보기를 위해 Noto Sans KR 스타일시트를 싣고 본문을 그대로 그린다', () => {
  const { default: SettingsLayout } = loadTsxModule('app/settings/layout.tsx');
  const { notoSansKrStylesheetHref } = loadTsxModule('features/settings/state/chatFontStylesheet.ts');
  const html = renderToStaticMarkup(React.createElement(SettingsLayout, null, React.createElement('main', null, '설정 본문')));
  const links = [...html.matchAll(/<link\b[^>]*>/gu)].map(([tag]) => tag);
  assert.equal(links.length, 1);
  assert.match(links[0], /rel="stylesheet"/u);
  assert.ok(links[0].includes(`href="${notoSansKrStylesheetHref()}"`));
  assert.match(html, /<main>설정 본문<\/main>/u);
});
