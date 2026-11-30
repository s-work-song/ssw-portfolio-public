import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const BUTTON_URL = new URL('../../../../src/features/chat/ui/AskAiButton.tsx', import.meta.url);

/**
 * 실제 AskAiButton 컴포넌트 모듈을 통째로 CommonJS로 바꿔 불러온다. 채팅 컨텍스트 훅과 CSS 모듈만
 * 주어진 값으로 갈아 끼우고, 컴포넌트 코드는 그대로 실행한다. readChat은 지금 채팅 상태와 명령을 한
 * 객체로 돌려주고, 버튼이 쓰는 두 갈래 훅(요청 상태·명령)이 모두 그 객체를 읽는다.
 */
export function loadAskAiButton(readChat) {
  const compiled = ts.transpileModule(readFileSync(BUTTON_URL, 'utf8'), { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const loaded = { exports: {} };
  const chatHooks = { useChatRequestStatus: readChat, useChatActions: readChat };
  const localRequire = name => /(?:^|\/)ChatContext$/u.test(name) ? chatHooks
    : name.endsWith('.module.css') ? { default: {} } : require(name);
  new Function('require', 'module', 'exports', compiled)(localRequire, loaded, loaded.exports);
  return loaded.exports.AskAiButton;
}
