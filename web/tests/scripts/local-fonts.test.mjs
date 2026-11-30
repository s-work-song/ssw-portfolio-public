import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEFAULT_TARGET, vendorNotoStylesheet } from '../../scripts/vendor-noto-stylesheet.mjs';
import { loadTsxModule } from '../support/tsxModule.mjs';

const webRoot = new URL('../../', import.meta.url);
const fontRoot = new URL('src/assets/fonts/', webRoot);
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const manifest = JSON.parse(await readFile(new URL('manifest.json', fontRoot), 'utf8'));

test('Google 폰트는 빌드와 화면에서 외부 조회 대신 로컬 CSS를 사용한다', async () => {
  assert.deepEqual(manifest.fonts.map((font) => font.family), ['Noto Sans KR', 'JetBrains Mono']);
  // 레이아웃 모듈을 실제로 불러 next/font/google을 부르지 않는지 본다(부르면 빌드가 외부에서 글꼴을 받는다).
  let googleFonts = false;
  const fontStubs = { get 'next/font/google'() { googleFonts = true; return {}; } };
  // Noto를 따로 붙이는 새 경로(설정 화면 레이아웃·스타일시트 모듈)도 같은 계약을 지킨다.
  for (const entry of ['app/layout.tsx', 'app/settings/layout.tsx', 'features/settings/state/chatFontStylesheet.ts']) {
    loadTsxModule(entry, { stubs: fontStubs });
  }
  assert.equal(googleFonts, false);
  // 글꼴 CSS 연결은 CSS의 @import 자체가 계약이라 문서를 그대로 읽는다.
  // Noto Sans KR은 채팅 글꼴로 고를 때만 따로 붙이므로(chatFontStylesheet) 전역 CSS에는 토큰만 남는다.
  const globals = await readFile(new URL('src/app/globals.css', webRoot), 'utf8');
  assert.doesNotMatch(globals, /fonts\.(googleapis|gstatic)\.com/);
  assert.doesNotMatch(globals, /@import '[^']*noto-sans-kr\.css'/);
  assert.match(globals, /@import '\.\.\/assets\/fonts\/jetbrains-mono\.css'/);
  assert.match(globals, /--font-noto-sans-kr: 'Noto Sans KR'/);
});

test('Noto Sans KR 스타일시트는 원본 CSS·글꼴을 바꾸지 않고 같은 폴더 구조로 내보낸다', async () => {
  const target = await mkdtemp(path.join(tmpdir(), 'noto-vendor-'));
  try {
    const files = await vendorNotoStylesheet(target);
    const noto = manifest.fonts.find((font) => font.family === 'Noto Sans KR');
    assert.deepEqual(files, [noto.stylesheet, ...noto.files.map((file) => file.path)]);
    for (const relative of files) {
      const [copied, original] = await Promise.all([
        readFile(path.join(target, relative)), readFile(new URL(relative, fontRoot)),
      ]);
      assert.ok(copied.equals(original), relative);
    }
    // 스타일시트 주소(chatFontStylesheet)와 복사 위치(public/vendor/fonts)가 같은 파일을 가리킨다.
    const href = loadTsxModule('features/settings/state/chatFontStylesheet.ts').notoSansKrStylesheetHref('');
    assert.equal(path.join(DEFAULT_TARGET, noto.stylesheet), path.join(fileURLToPath(new URL('public', webRoot)), href));
  } finally {
    await rm(target, { recursive: true, force: true });
  }
});

for (const font of manifest.fonts) {
  test(`${font.family}: 로컬 subset, 굵기, 해시와 배포 라이선스를 보존한다`, async () => {
    const css = await readFile(new URL(font.stylesheet, fontRoot), 'utf8');
    assert.equal(sha256(css), font.stylesheetSha256);
    assert.doesNotMatch(css, /https?:\/\//);
    assert.match(css, /unicode-range:/);
    assert.match(css, /font-display: swap/);
    assert.match(css, font.family === 'Noto Sans KR' ? /font-weight: 100 900/ : /font-weight: 400 700/);
    const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1]);
    assert.equal(new Set(urls).size, font.files.length);
    await Promise.all(font.files.map(async (file) => {
      assert.ok(urls.includes(`./${file.path}`));
      const bytes = await readFile(new URL(file.path, fontRoot));
      assert.equal(bytes.subarray(0, 4).toString('ascii'), 'wOF2');
      assert.equal(bytes.length, file.bytes);
      assert.equal(sha256(bytes), file.sha256);
    }));
    const license = await readFile(new URL(font.licensePath, webRoot));
    assert.equal(sha256(license), font.licenseSha256);
    assert.match(license.toString('utf8'), /SIL OPEN FONT LICENSE Version 1\.1/);
  });
}
