import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { ACCENTS, DEFAULT_ACCENT } from '../../src/features/settings/state/accentPalette.ts';
import { ACCENTS as ACCENT_KEYS } from '../../src/features/portfolio-tools/settings.ts';
import { renderSitePage } from '../support/recordedRender.mjs';
import { renderSettingsPage } from '../features/settings/ui/settingsPageRender.mjs';

const css = await readFile(new URL('../../src/app/globals.css', import.meta.url), 'utf8');
function tokens(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, selector);
  const block = css.slice(start, css.indexOf('}', start));
  const raw = Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)]
    .map(([, key, value]) => [key, value.trim()]));
  // 같은 블록 안의 `var(--x)` 참조(예: --border: var(--border-base))는 값으로 풀어 둔다.
  const resolve = (value, depth = 0) => {
    const ref = /^var\((--[\w-]+)\)$/.exec(value);
    return ref && ref[1] in raw && depth < 8 ? resolve(raw[ref[1]], depth + 1) : value;
  };
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, resolve(value)]));
}

test('기본 강조색은 설정 목록에 있고 CSS 기본 토큰과 같으며 다크 테마가 덮어쓰지 않는다', () => {
  assert.ok(ACCENT_KEYS.includes(DEFAULT_ACCENT));
  assert.deepEqual(Object.keys(ACCENTS), [...ACCENT_KEYS]);
  const light = tokens(':root');
  for (const [token, key] of [['--accent', 'color'], ['--accent-2', 'color2'], ['--accent-soft', 'soft'], ['--accent-contrast', 'contrast']]) {
    assert.equal(light[token], ACCENTS[DEFAULT_ACCENT][key]);
    assert.equal(tokens("[data-theme='dark']")[token], undefined);
  }
});

function luminance(hex) {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

test('양쪽 테마의 설명·네트워크 글자는 공통 패널 위에서 대비를 유지한다', () => {
  const light = tokens(':root');
  const dark = tokens("[data-theme='dark']");
  const contrast = (a, b) => {
    const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (values[0] + .05) / (values[1] + .05);
  };
  assert.ok(contrast(light['--panel-border'], light['--panel-bg']) >= 1.3);
  for (const theme of [light, dark]) {
    for (const surface of ['--panel-bg', '--panel-card-bg', '--panel-inset-bg']) {
      for (const foreground of ['--text', '--text-dim', '--network-color']) {
        assert.ok(contrast(theme[foreground], theme[surface]) >= 4.5, `${foreground} / ${surface}`);
      }
    }
  }
});

test('설정의 색 이름과 옵션 안내에 실제 팔레트의 대문자 HEX 코드를 표시한다', () => {
  const view = renderSettingsPage();
  const expected = Object.entries(ACCENTS).map(([key, meta]) => [key, `${meta.label} (${meta.color.toUpperCase()})`]);
  const radios = view.filter(({ props }) => props?.['data-option'] === 'accent' && props.role === 'radio');
  assert.deepEqual(radios.map(({ props }) => [props.value, props['aria-label']]), expected);
  assert.deepEqual(radios.map(({ props }) => [props.value, props.title]), expected);
  const caption = view.find(({ type, props }) => type?.name === 'ValueCaption' && props.option === 'accent');
  assert.deepEqual(caption.props.options.map(({ value, label }) => [value, label]), expected);
});

test('다크 본문·보조 글자와 블루 버튼 글자는 4.5 이상 대비를 확보한다', () => {
  const dark = tokens("[data-theme='dark']");
  const pairs = ['--text', '--text-dim', '--text-mute']
    .flatMap((text) => ['--bg', '--bg-elev', '--bg-elev-2'].map((background) => [dark[text], dark[background]]));
  pairs.push(['#ffffff', ACCENTS.blue.color]);
  for (const [foreground, background] of pairs) {
    const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    assert.ok((values[0] + 0.05) / (values[1] + 0.05) >= 4.5, `${foreground} / ${background}`);
  }
});

test('반전 이동 버튼은 강조색 글자 규칙에서 제외하고 라이트·다크 대비를 유지한다', async () => {
  assert.match(css, /:root\[data-theme='dark'\] \.hover-btn-primary:not\(\.hover-btn-inverse\)\s*\{[^}]*color:\s*var\(--accent-contrast\) !important;/);
  assert.doesNotMatch(css, /:root\[data-theme='dark'\] \.hover-btn-primary\s*\{[^}]*color:/);
  const darkHover = css.match(/:root\[data-theme='dark'\] \.hover-btn-primary:hover\s*\{([^}]+)\}/)?.[1];
  assert.ok(darkHover);
  assert.doesNotMatch(darkHover, /color:/);
  // 페이지 끝의 다음 장 이동 단추는 페이지마다 하나이고, 라이트에서는 글자색 바탕에 배경색 글자로 반전한다.
  for (const [entry, pathname] of [
    ['app/about-me/page.tsx', '/about-me'],
    ['app/about-me/resume/page.tsx', '/about-me/resume'],
    ['app/about-me/cover-letter/page.tsx', '/about-me/cover-letter'],
    ['app/about-me/log/page.tsx', '/about-me/log'],
    ['features/research/ui/ResearchViewer.tsx', '/about-me/research'],
  ]) {
    const page = await renderSitePage(entry, { pathname });
    const inverse = page.filter(({ props }) => typeof props?.className === 'string' && props.className.split(' ').includes('hover-btn-inverse'));
    assert.equal(inverse.length, 1, entry);
    // 다섯 페이지 모두 공용 NextStepCta 단추(전역 반전 버튼 클래스 + 부품의 link 클래스)를 쓴다.
    assert.deepEqual(inverse[0].props.className.split(' '), ['hover-btn-primary', 'hover-btn-inverse', 'link'], entry);
  }
  // 라이트에서의 반전(글자색 바탕에 배경색 글자)은 그 link 클래스가 칠한다.
  const ctaCss = await readFile(new URL('../../src/components/page/NextStepCta.module.css', import.meta.url), 'utf8');
  const link = ctaCss.match(/^\.link\s*\{([^}]+)\}/mu)?.[1];
  assert.ok(link);
  assert.match(link, /background:\s*var\(--text\);/u);
  assert.match(link, /color:\s*var\(--bg\);/u);
  for (const selector of [':root', "[data-theme='dark']"]) {
    const theme = tokens(selector);
    const values = [luminance(theme['--bg']), luminance(theme['--text'])].sort((a, b) => b - a);
    assert.ok((values[0] + 0.05) / (values[1] + 0.05) >= 4.5, selector);
  }
});

test('다크 반전 버튼에만 포인트 색을 옅게 섞고 모든 팔레트에서 글자 대비를 유지한다', () => {
  const inverse = css.match(/:root\[data-theme='dark'\] \.hover-btn-inverse\s*\{([^}]+)\}/)?.[1];
  assert.ok(inverse);
  assert.match(inverse, /background:\s*color-mix\(in srgb, var\(--accent\) 14%, var\(--text\)\) !important;/);
  assert.doesNotMatch(inverse, /color:/);
  const dark = tokens("[data-theme='dark']");
  for (const palette of Object.entries(ACCENTS)) {
    const accent = palette[1].color;
    const background = '#' + [1, 3, 5].map((offset) => Math.round(
      Number.parseInt(accent.slice(offset, offset + 2), 16) * .14
      + Number.parseInt(dark['--text'].slice(offset, offset + 2), 16) * .86,
    ).toString(16).padStart(2, '0')).join('');
    const values = [luminance(dark['--bg']), luminance(background)].sort((a, b) => b - a);
    assert.ok((values[0] + .05) / (values[1] + .05) >= 4.5, palette[0]);
  }
});

test('둘러보기 본문은 기본 채팅 크기와 본문 대비를 쓰고 종료 후 변형을 남기지 않는다', async () => {
  const tour = await readFile(new URL('../../src/features/chat/onboarding/GuidedTourCard.module.css', import.meta.url), 'utf8');
  assert.match(tour, /\.message,\s*\.instruction\s*\{[^}]*color:\s*var\(--chat-text\);/u);
  for (const name of ['tour-enter', 'tour-panel-reveal']) {
    assert.match(tour, new RegExp(`animation:\\s*${name}[^;]*\\bbackwards;`, 'u'));
    const keyframes = tour.slice(tour.indexOf(`@keyframes ${name}`));
    assert.match(keyframes, /^@keyframes[^]*?to\s*\{[^}]*transform:\s*none;/u);
  }
  const chat = await readFile(new URL('../../src/features/chat/ui/ChatWidget.module.css', import.meta.url), 'utf8');
  const dock = chat.match(/\.panelDocked\s*\{([^}]+)\}/u)?.[1];
  assert.ok(dock);
  assert.doesNotMatch(dock, /will-change\s*:/u);
  for (const name of ['desktopDockIn', 'desktopPanelIn']) {
    assert.match(chat, new RegExp(`animation:\\s*${name}[^;]*\\bbackwards;`, 'u'));
    const keyframes = chat.slice(chat.indexOf(`@keyframes ${name}`));
    assert.match(keyframes, /^@keyframes[^]*?to\s*\{[^}]*transform:\s*none;/u);
  }
});
