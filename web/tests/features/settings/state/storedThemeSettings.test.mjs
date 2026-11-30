import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHAT_DOCK_DEFAULT_WIDTH, CHAT_DOCK_MAX_WIDTH, CHAT_DOCK_MIN_WIDTH, DEFAULT_ACCENT, DEFAULT_CHAT_FONT,
  DEFAULT_CHAT_FONT_SIZE, DEFAULT_CHAT_LAYOUT, DEFAULT_FAB_ANIM, DEFAULT_FAB_MODE, DEFAULT_GLOW, DEFAULT_MOTION,
  DEFAULT_PAGE_TRANSITION, DEFAULT_THEME_MODE, THEME_STORAGE_KEY,
} from '../../../../src/features/settings/state/accentPalette.ts';
import {
  THEME_BOOT_SCRIPT, THEME_MODE_STORAGE_KEY, themeSettingsDataset,
} from '../../../../src/features/settings/state/settingsDataset.ts';
import {
  STORED_THEME_SETTING_VERSIONS, THEME_STORAGE_VERSION, decodeStoredThemeMode, decodeStoredThemeSettings,
  parseStoredThemeSettings,
} from '../../../../src/features/settings/state/storedThemeSettings.ts';
import { SEASON_PRESET_STORAGE_KEY } from '../../../../src/features/settings/state/seasonPresets.ts';
import {
  NOTO_SANS_KR_STYLESHEET_ID, chatFontNeedsNotoStylesheet, ensureNotoSansKrStylesheet, notoSansKrStylesheetHref,
} from '../../../../src/features/settings/state/chatFontStylesheet.ts';
import { SEASON_NONE, SEASON_THEME_STORAGE_KEY } from '../../../../src/features/seasonal/seasonPolicy.ts';

/** 기본값과 다른, 허용 목록 안의 저장값이다. */
const CHOSEN = {
  accent: 'rose', motion: 'off', fabMode: 'quick-menu', fabAnim: 'pop', pageTransition: 'lift',
  chatLayout: 'dock', chatDockWidth: 500, chatFont: 'system', chatFontSize: 'xlarge', glow: false,
};

test('지금 버전으로 저장한 값은 모두 그대로 복원한다', () => {
  assert.deepEqual(decodeStoredThemeSettings({ v: THEME_STORAGE_VERSION, ...CHOSEN }), CHOSEN);
  for (const versions of Object.values(STORED_THEME_SETTING_VERSIONS)) assert.ok(versions.includes(THEME_STORAGE_VERSION));
});

test('버전 없는 옛 블롭은 포인트 색과 글로우만 믿는다', () => {
  assert.deepEqual(decodeStoredThemeSettings({ ...CHOSEN }), { accent: CHOSEN.accent, glow: CHOSEN.glow });
  assert.deepEqual(decodeStoredThemeSettings({ v: String(THEME_STORAGE_VERSION), ...CHOSEN }), { accent: CHOSEN.accent, glow: CHOSEN.glow });
});

test('항목마다 그 항목을 믿는 버전에서만 복원한다', () => {
  for (const [key, versions] of Object.entries(STORED_THEME_SETTING_VERSIONS)) {
    for (let v = 0; v <= THEME_STORAGE_VERSION + 1; v += 1) {
      assert.equal(key in decodeStoredThemeSettings({ v, ...CHOSEN }), versions.includes(v), `${key} v${v}`);
    }
  }
});

test('옛 빠른 메뉴 연출 fade는 blur로 옮기고, 고정 패널 너비는 허용 범위로 자른다', () => {
  assert.equal(decodeStoredThemeSettings({ v: THEME_STORAGE_VERSION, fabAnim: 'fade' }).fabAnim, 'blur');
  assert.equal(decodeStoredThemeSettings({ v: THEME_STORAGE_VERSION, chatDockWidth: 99999 }).chatDockWidth, CHAT_DOCK_MAX_WIDTH);
  assert.equal(decodeStoredThemeSettings({ v: THEME_STORAGE_VERSION, chatDockWidth: -5 }).chatDockWidth, CHAT_DOCK_MIN_WIDTH);
  assert.equal(decodeStoredThemeSettings({ v: THEME_STORAGE_VERSION, chatDockWidth: '500' }).chatDockWidth, undefined);
});

test('허용 목록 밖의 값, 프로토타입 키, 깨진 저장값은 믿지 않는다', () => {
  assert.deepEqual(decodeStoredThemeSettings({
    v: THEME_STORAGE_VERSION, accent: '__proto__', motion: 'constructor', fabMode: 'menu', fabAnim: 'toString',
    pageTransition: 'zoom', chatLayout: 'left', chatFont: 'comic', chatFontSize: 'huge', glow: 'false',
  }), {});
  for (const raw of [null, '', '{broken', 'null', '5', '"rose"']) assert.deepEqual(parseStoredThemeSettings(raw), {}, String(raw));
  assert.equal(decodeStoredThemeMode('sepia'), undefined);
  assert.equal(decodeStoredThemeMode('__proto__'), undefined);
  assert.equal(decodeStoredThemeMode('dark'), 'dark');
});

/**
 * 부트 스크립트를 가짜 문서·저장소에서 돌려 `<html>`에 심긴 data 속성과 CSS 변수를 본다.
 * 시즌 테마는 끄고 묶음 기록을 그 테마로 맞춰, 포인트 색이 시즌 묶음 판정을 타지 않게 한다.
 */
function runBoot(customRaw, modeRaw) {
  const dataset = {};
  const styles = {};
  const storage = {
    [THEME_STORAGE_KEY]: customRaw, [THEME_MODE_STORAGE_KEY]: modeRaw,
    [SEASON_THEME_STORAGE_KEY]: 'off', [SEASON_PRESET_STORAGE_KEY]: SEASON_NONE,
  };
  const links = [];
  const document = {
    documentElement: { dataset, style: { setProperty: (name, value) => { styles[name] = value; } } },
    head: { appendChild: (node) => links.push(node) },
    getElementById: (id) => links.find((node) => node.id === id) ?? null,
    createElement: (tag) => ({ tag, attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } }),
  };
  const localStorage = { getItem: (key) => storage[key] ?? null };
  const sessionStorage = { getItem: () => null, setItem() {} };
  new Function('document', 'localStorage', 'sessionStorage', 'location', THEME_BOOT_SCRIPT)(
    document, localStorage, sessionStorage, { search: '' });
  return { dataset, styles, links };
}

/** ThemeContext가 같은 저장값으로 복원했을 때 `<html>`에 쓰는 값이다. 빠진 항목은 기본값이다. */
function restoredByProvider(customRaw, modeRaw) {
  const stored = parseStoredThemeSettings(customRaw);
  return {
    dataset: themeSettingsDataset({
      mode: decodeStoredThemeMode(modeRaw) ?? DEFAULT_THEME_MODE,
      accent: stored.accent ?? DEFAULT_ACCENT,
      motion: stored.motion ?? DEFAULT_MOTION,
      pageTransition: stored.pageTransition ?? DEFAULT_PAGE_TRANSITION,
      fabMode: stored.fabMode ?? DEFAULT_FAB_MODE,
      fabAnim: stored.fabAnim ?? DEFAULT_FAB_ANIM,
      chatLayout: stored.chatLayout ?? DEFAULT_CHAT_LAYOUT,
      chatFont: stored.chatFont ?? DEFAULT_CHAT_FONT,
      chatFontSize: stored.chatFontSize ?? DEFAULT_CHAT_FONT_SIZE,
      glow: stored.glow ?? DEFAULT_GLOW,
    }),
    dockWidth: `${stored.chatDockWidth ?? CHAT_DOCK_DEFAULT_WIDTH}px`,
  };
}

test('부트 스크립트와 ThemeContext의 해석기는 낡은·깨진·허용 밖·정상 저장값에서 같은 결과를 낸다', () => {
  const variants = [
    CHOSEN,
    { accent: 'emerald', motion: 'system', fabMode: 'chat', fabAnim: 'fade', pageTransition: 'none',
      chatLayout: 'floating', chatDockWidth: 99999, chatFont: 'noto-sans-kr', chatFontSize: 'small', glow: true },
    { accent: 'chartreuse', motion: 'fast', fabMode: 'menu', fabAnim: 'spin', pageTransition: 'zoom',
      chatLayout: 'left', chatDockWidth: '500', chatFont: 'comic', chatFontSize: 'huge', glow: 'false' },
    { accent: '__proto__', motion: 'constructor', fabAnim: 'toString', chatDockWidth: -50 },
    { accent: 'indigo' },
  ];
  const versions = [undefined, null, '8', ...Array.from({ length: THEME_STORAGE_VERSION + 2 }, (_, index) => index)];
  const raws = [null, '', '{broken', 'null', '5', '"rose"', '[]', '{}'];
  for (const v of versions) for (const variant of variants) raws.push(JSON.stringify(v === undefined ? variant : { v, ...variant }));
  for (const modeRaw of [null, 'light', 'dark', 'system', 'sepia']) {
    for (const raw of raws) {
      const boot = runBoot(raw, modeRaw);
      const provider = restoredByProvider(raw, modeRaw);
      for (const [key, value] of Object.entries(provider.dataset)) {
        assert.equal(boot.dataset[key], value, `${key} / ${raw} / ${modeRaw}`);
      }
      assert.equal(boot.styles['--chat-dock-width'], provider.dockWidth, `dock / ${raw}`);
    }
  }
});

test('부트 스크립트는 저장된 채팅 글꼴이 Noto일 때만 그 글꼴 CSS를 첫 페인트 전에 한 번 붙인다', () => {
  const stored = (chatFont) => JSON.stringify({ v: THEME_STORAGE_VERSION, chatFont });
  const noto = runBoot(stored('noto-sans-kr'), null);
  assert.equal(noto.links.length, 1);
  const [link] = noto.links;
  assert.equal(link.tag, 'link');
  assert.equal(link.rel, 'stylesheet');
  assert.equal(link.id, NOTO_SANS_KR_STYLESHEET_ID);
  assert.equal(link.href, notoSansKrStylesheetHref());
  assert.equal(link.attributes.blocking, 'render', '첫 페인트가 글꼴 CSS를 기다린다');
  assert.equal(noto.dataset.chatFont, 'noto-sans-kr', '다른 설정은 그대로 심는다');
  for (const chatFont of ['pretendard', 'system', 'comic']) {
    assert.deepEqual(runBoot(stored(chatFont), null).links, [], chatFont);
  }
  assert.deepEqual(runBoot(null, null).links, [], '저장값이 없으면 붙이지 않는다');
});

test('설정·도구로 Noto를 고르면 붙이는 스타일시트는 문서에 하나만 둔다', () => {
  const head = [];
  const doc = {
    head: { appendChild: (node) => head.push(node) },
    getElementById: (id) => head.find((node) => node.id === id) ?? null,
    createElement: (tag) => ({ tag }),
  };
  ensureNotoSansKrStylesheet(doc);
  ensureNotoSansKrStylesheet(doc);
  assert.equal(head.length, 1);
  assert.equal(head[0].href, notoSansKrStylesheetHref());
  assert.equal(chatFontNeedsNotoStylesheet('noto-sans-kr'), true);
  assert.equal(chatFontNeedsNotoStylesheet('pretendard'), false);
});
