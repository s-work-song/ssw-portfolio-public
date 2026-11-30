import { mountClient, waitInAct } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkCjkFriendly from 'remark-cjk-friendly';
import { loadTsxModule } from '../../../support/tsxModule.mjs';

const React = createRequire(import.meta.url)('react');

/** 마크다운을 파싱해 굵게 처리된 글자들과 별표가 남은 글자를 돌려준다. */
function emphasis(markdown, plugins = [remarkCjkFriendly]) {
  const processor = unified().use(remarkParse).use(plugins);
  const tree = processor.runSync(processor.parse(markdown));
  const strong = [];
  const literal = [];
  const textOf = (node) => node.value ?? (node.children ?? []).map(textOf).join('');
  const walk = (node) => {
    if (node.type === 'strong') strong.push(textOf(node));
    else if (node.type === 'text' && node.value.includes('**')) literal.push(node.value);
    for (const child of node.children ?? []) walk(child);
  };
  walk(tree);
  return { strong, literal };
}

const ANSWER = '개발자는 Google Colab 환경에서 **LoRA(Low-Rank Adaptation)**를 사용했고, **자료(문서)**에서 찾은 **SI**는 그대로입니다.';

test('닫는 별표 앞이 문장부호이고 뒤에 한글 조사가 붙어도 굵게 처리한다', () => {
  // 플러그인이 없으면 CommonMark 규칙상 앞의 두 강조가 닫히지 않는다. 고치려는 증상이 실제로 있는지 먼저 확인한다.
  const before = emphasis(ANSWER, []);
  assert.deepEqual(before.strong, ['SI']);
  assert.ok(before.literal.some((text) => text.includes('**LoRA(Low-Rank Adaptation)**')));

  assert.deepEqual(emphasis(ANSWER), {
    strong: ['LoRA(Low-Rank Adaptation)', '자료(문서)', 'SI'],
    literal: [],
  });
});

test('영문·숫자 사이의 별표와 목록 기호는 기존 규칙대로 둔다', () => {
  const { strong } = emphasis('- 2*3*4는 곱셈이고 **Plain bold** stays.\n- 항목');
  assert.deepEqual(strong, ['Plain bold']);
});

/** 실제 말풍선 모듈을 새로 불러온다(렌더러·플러그인 캐시가 모듈마다 따로라 매번 첫 로딩부터 본다). */
function loadMessageItem() {
  return loadTsxModule('features/chat/ui/MessageItem.tsx', { stubs: {
    'features/chat/streaming/StreamingText': { StreamingText: ({ text }) => text },
  } });
}
const BASE_PROPS = {
  activeQuickDestination: null, streamAnimation: 'none', includeComplement: false,
  suggestedQuestions: [], revealCompletionControls: false, slowResponse: false,
  canRetry: false, retryWaitSeconds: 0,
  onActivateAction() {}, onAskSuggestedQuestion() {}, onRetry() {},
};
const answer = (content) => ({ ...BASE_PROPS,
  message: { id: 'answer', role: 'assistant', kind: 'message', content, generationState: 'complete' } });

/** 마운트된 DOM에서 태그 이름이 같은 노드를 모두 모은다. */
function nodesNamed(root, name) {
  const found = [];
  const walk = (node) => {
    if (node.nodeName === name) found.push(node);
    node.childNodes.forEach(walk);
  };
  walk(root);
  return found;
}

test('첫 답변 말풍선도 렌더러가 도착하면 CJK 강조 규칙으로 굵게 그린다', async () => {
  const { MessageItem } = loadMessageItem();
  const mounted = await mountClient(React.createElement(MessageItem, answer(ANSWER)));
  try {
    // 렌더러를 기다리는 동안에도 내용은 보인다.
    assert.ok(mounted.container.textContent.includes('LoRA(Low-Rank Adaptation)'));
    await waitInAct(200);
    const strong = nodesNamed(mounted.container, 'STRONG').map((node) => node.textContent);
    assert.deepEqual(strong, ['LoRA(Low-Rank Adaptation)', '자료(문서)', 'SI']);
    assert.ok(!mounted.container.textContent.includes('**'), '굵게 처리되지 않은 별표가 화면에 남지 않는다');
    assert.ok(mounted.container.textContent.includes('LoRA(Low-Rank Adaptation)를 사용했고'));
  } finally {
    await mounted.unmount();
  }
});

test('렌더러가 오기 전에는 같은 내용을 평문으로 보이고, 불러온 뒤에는 서버 렌더에서도 같은 규칙을 쓴다', async () => {
  const { renderToStaticMarkup } = createRequire(import.meta.url)('react-dom/server');
  const { MessageItem, loadMarkdownRenderer } = loadMessageItem();
  const fallback = renderToStaticMarkup(React.createElement(MessageItem, answer(ANSWER)));
  assert.ok(fallback.includes('**LoRA(Low-Rank Adaptation)**를'));
  assert.doesNotMatch(fallback, /<strong>/u);

  await loadMarkdownRenderer();
  const html = renderToStaticMarkup(React.createElement(MessageItem, answer(ANSWER)));
  assert.deepEqual([...html.matchAll(/<strong>(.*?)<\/strong>/gu)].map(([, text]) => text),
    ['LoRA(Low-Rank Adaptation)', '자료(문서)', 'SI']);
  assert.ok(html.includes('</strong>를'));
});

test('답변 마크다운의 HTML·링크·이미지는 그리지 않고 글자만 남긴다', async () => {
  const { renderToStaticMarkup } = createRequire(import.meta.url)('react-dom/server');
  const { MessageItem, loadMarkdownRenderer } = loadMessageItem();
  await loadMarkdownRenderer();
  const html = renderToStaticMarkup(React.createElement(MessageItem, answer(
    '<b>원문 태그</b> [링크 글자](https://evil.example/) ![그림](https://evil.example/x.png) **굵게**')));
  assert.doesNotMatch(html, /<b>|<a\b|<img\b|evil\.example/u);
  assert.ok(html.includes('링크 글자'));
  assert.ok(html.includes('<strong>굵게</strong>'));
});

test('CJK 강조 플러그인은 검증한 버전으로 고정한다', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8'));
  // 게시 직후 버전을 피해 검증한 버전으로 고정한다.
  assert.equal(pkg.dependencies['remark-cjk-friendly'], '2.3.2');
});
