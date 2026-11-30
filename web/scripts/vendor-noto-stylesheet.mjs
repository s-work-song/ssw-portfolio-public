import { copyFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * Noto Sans KR 글꼴 CSS와 WOFF2를 public/vendor/fonts/로 복사한다(predev·prebuild에서 실행).
 *
 * Noto는 채팅 글꼴로 고를 때만 쓰므로 전역 CSS에 넣지 않고, 부트 스크립트·설정 화면·테마 설정이
 * 필요할 때만 이 주소의 스타일시트를 붙인다. 원본은 src/assets/fonts(manifest로 해시를 고정)이고
 * 여기서는 그 파일을 바꾸지 않고 그대로 옮긴다. CSS의 글꼴 주소가 상대 경로라 basePath 아래에서도
 * 같은 폴더 구조로 풀린다. 네트워크를 쓰지 않는다.
 */
const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fontRoot = path.join(webRoot, 'src/assets/fonts');
export const DEFAULT_TARGET = path.join(webRoot, 'public/vendor/fonts');

/** manifest의 Noto Sans KR 항목대로 CSS와 글꼴 파일을 target에 복사하고 복사한 상대 경로를 돌려준다. */
export async function vendorNotoStylesheet(target = DEFAULT_TARGET) {
  const manifest = JSON.parse(await readFile(path.join(fontRoot, 'manifest.json'), 'utf8'));
  const font = manifest.fonts.find((entry) => entry.family === 'Noto Sans KR');
  if (!font) throw new Error('manifest에 Noto Sans KR 항목이 없습니다.');
  const files = [font.stylesheet, ...font.files.map((file) => file.path)];
  for (const relative of files) {
    const destination = path.join(target, relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(fontRoot, relative), destination);
  }
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = await vendorNotoStylesheet();
  console.log(`Prepared Noto Sans KR stylesheet and ${files.length - 1} font files for static hosting.`);
}
