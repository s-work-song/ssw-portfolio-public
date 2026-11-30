import { act, browserDocument, browserWindow, mountClient } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadTsxModule } from '../../../support/tsxModule.mjs';

const React = createRequire(import.meta.url)('react');

/**
 * 실제 ThemeProvider를 클라이언트 렌더로 마운트해, 고정 패널 너비가 바뀌어도 테마 컨텍스트 값은
 * 그대로인지와 너비의 CSS 변수·저장·초기화가 이어지는지 본다. next-themes와 시즌 모듈만 틀로 둔다.
 */
const NEXT_THEME = Object.freeze({ setTheme: () => {} });
const { CHAT_DOCK_DEFAULT_WIDTH, THEME_STORAGE_KEY } = loadTsxModule('features/settings/state/accentPalette.ts');
const { ThemeProvider, useChatDockWidth, useTheme } = loadTsxModule('features/settings/state/ThemeContext.tsx', { stubs: {
  'next-themes': { ThemeProvider: ({ children }) => children, useTheme: () => NEXT_THEME },
  'features/seasonal/SeasonController': { SEASON_CHANGE_EVENT: 'portfolio-season-change', hasSeasonThemeOverride: () => false },
} });

const seen = { theme: [], dock: [] };
function ThemeProbe() {
  seen.theme.push(useTheme());
  return null;
}
function DockProbe() {
  seen.dock.push(useChatDockWidth());
  return null;
}

test('패널 너비가 바뀌어도 테마 컨텍스트 값은 그대로이고, 너비는 CSS 변수·저장·초기화로 이어진다', async () => {
  const view = await mountClient(React.createElement(ThemeProvider, null,
    React.createElement(ThemeProbe), React.createElement(DockProbe)));
  const theme = seen.theme.at(-1);
  const themeRenders = seen.theme.length;

  for (const width of [480, 500, 520]) {
    await act(() => seen.dock.at(-1).setChatDockWidth(width));
    assert.equal(seen.dock.at(-1).chatDockWidth, width);
    assert.equal(browserDocument.documentElement.style['--chat-dock-width'], `${width}px`);
  }
  assert.equal(seen.theme.length, themeRenders, '모션·전환만 읽는 화면은 드래그 중 다시 그려지지 않는다');
  assert.equal(seen.theme.at(-1), theme);
  assert.equal(JSON.parse(browserWindow.localStorage.getItem(THEME_STORAGE_KEY)).chatDockWidth, 520);

  // 설정 초기화는 테마 쪽 resetTheme 하나로 너비까지 되돌린다.
  await act(() => theme.resetTheme());
  assert.equal(seen.dock.at(-1).chatDockWidth, CHAT_DOCK_DEFAULT_WIDTH);
  assert.equal(browserDocument.documentElement.style['--chat-dock-width'], `${CHAT_DOCK_DEFAULT_WIDTH}px`);
  await view.unmount();
});
