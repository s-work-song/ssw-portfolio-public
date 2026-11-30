import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const SRC = fileURLToPath(new URL('../../src/', import.meta.url));

/**
 * 실제 컴포넌트 모듈(TSX)을 통째로 CommonJS로 바꿔 불러온다. src 안의 상대·`@/` import는
 * 같은 방식으로 따라가 불러오고, 패키지는 그대로 require한다. 소스를 자르거나 글자를 대조하지
 * 않고 모듈을 실행하므로, 테스트는 렌더 결과(DOM)와 동작만 본다.
 *
 * stubs는 import 문자열 또는 src 기준 경로(확장자 없이, 예: 'features/chat/state/ChatContext')를
 * 열쇠로 그 모듈 대신 쓸 값을 준다. CSS 모듈은 클래스 이름을 그대로 돌려주는 객체가 되고, 패키지
 * 스타일시트('swiper/css' 등)도 같은 객체로 대신한다.
 */
export function loadTsxModule(entry, { stubs = {} } = {}) {
  const cache = new Map();
  const cssModule = { __esModule: true, default: new Proxy({}, { get: (_, key) => (typeof key === 'string' ? key : undefined) }) };

  const resolveFile = (base) => {
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
      if (/\.tsx?$/u.test(candidate) && existsSync(candidate)) return candidate;
    }
    return null;
  };
  const stubKey = (file) => path.relative(SRC, file).replaceAll('\\', '/').replace(/\.tsx?$/u, '');

  const load = (file) => {
    if (cache.has(file)) return cache.get(file).exports;
    const key = stubKey(file);
    if (Object.hasOwn(stubs, key)) return stubs[key];
    const loaded = { exports: {} };
    cache.set(file, loaded);
    const compiled = ts.transpileModule(readFileSync(file, 'utf8'), {
      fileName: file,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText;
    const localRequire = (specifier) => {
      if (Object.hasOwn(stubs, specifier)) return stubs[specifier];
      if (specifier.endsWith('.css')) return cssModule;
      const local = specifier.startsWith('@/') ? path.join(SRC, specifier.slice(2))
        : specifier.startsWith('.') ? path.resolve(path.dirname(file), specifier) : null;
      if (local) {
        const target = resolveFile(local.replace(/\.tsx?$/u, '')) ?? resolveFile(local);
        if (!target) throw new Error(`${specifier}를 ${file}에서 찾지 못했습니다.`);
        return load(target);
      }
      const packageRequire = createRequire(file);
      // 'swiper/css'처럼 패키지 경로로 부르는 스타일시트도 CSS 모듈과 같이 빈 값으로 둔다.
      if (packageRequire.resolve(specifier).endsWith('.css')) return cssModule;
      return packageRequire(specifier);
    };
    new Function('require', 'module', 'exports', compiled)(localRequire, loaded, loaded.exports);
    return loaded.exports;
  };

  const entryFile = resolveFile(path.join(SRC, entry.replace(/\.tsx?$/u, '')));
  if (!entryFile) throw new Error(`${entry}를 찾지 못했습니다.`);
  return load(entryFile);
}
