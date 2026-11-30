import { act, browserDocument, browserWindow, FakeNode, mountClient, waitInAct } from '../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadTsxModule } from '../../support/tsxModule.mjs';

const require = createRequire(import.meta.url);
const React = require('react');
const packageJson = JSON.parse(await readFile(new URL('../../../package.json', import.meta.url), 'utf8'));
const BASE_PATH = '/ssw-portfolio-public';

// ── 브라우저 틀 보강: innerHTML로 넣은 SVG를 querySelector로 돌려주고, 관찰자·글꼴·계산 스타일을 흉내 낸다. ──
const innerHtmlWrites = [];
Object.defineProperty(FakeNode.prototype, 'innerHTML', {
  configurable: true,
  get() { return this.fakeHtml ?? ''; },
  set(html) {
    this.fakeHtml = html;
    this.fakeSvg = null;
    innerHtmlWrites.push(html);
  },
});
FakeNode.prototype.querySelector = function querySelector(selector) {
  if (selector !== 'svg' || !this.fakeHtml?.includes('<svg')) return null;
  if (!this.fakeSvg) {
    const width = Number(this.fakeHtml.match(/viewBox="0 0 ([\d.]+)/u)?.[1] ?? 0);
    this.fakeSvg = Object.assign(browserDocument.createElementNS('http://www.w3.org/2000/svg', 'svg'),
      { viewBox: { baseVal: { width } }, html: this.fakeHtml });
  }
  return this.fakeSvg;
};

const observers = { intersection: [], mutation: [], resize: [] };
const observerClass = (list) => class {
  constructor(callback, options) {
    Object.assign(this, { callback, options, targets: [], disconnected: false });
    list.push(this);
  }
  observe(target, options) { this.targets.push(target); if (options) this.observeOptions = options; }
  disconnect() { this.disconnected = true; }
};
globalThis.IntersectionObserver = observerClass(observers.intersection);
globalThis.MutationObserver = observerClass(observers.mutation);
globalThis.ResizeObserver = observerClass(observers.resize);

const cssVariables = {};
globalThis.getComputedStyle = () => ({ getPropertyValue: (name) => cssVariables[name] ?? '' });
let fontsReady = Promise.resolve();
Object.defineProperty(browserDocument, 'fonts', { configurable: true, get: () => ({ ready: fontsReady }) });

/** (max-width: 760px) 조건을 바꿀 수 있는 matchMedia다. */
const compactMedia = { matches: false, queries: [], listeners: new Set() };
browserWindow.matchMedia = (query) => {
  compactMedia.queries.push(query);
  return {
    media: query,
    get matches() { return compactMedia.matches; },
    addEventListener: (type, listener) => { if (type === 'change') compactMedia.listeners.add(listener); },
    removeEventListener: (type, listener) => { if (type === 'change') compactMedia.listeners.delete(listener); },
  };
};

/** 전역 window.mermaid 대신 쓰는 엔진이다. gate를 걸면 그 렌더는 풀어 줄 때까지 끝나지 않는다. */
const engine = { configs: [], renders: [], bound: 0, gates: [] };
const fakeMermaid = {
  initialize: (config) => engine.configs.push(config),
  async render(id, source) {
    const index = engine.renders.push({ id, source }) - 1;
    const gate = engine.gates.shift();
    if (gate) await gate.promise;
    return { svg: `<svg viewBox="0 0 ${640 + index} 200" data-render="${index}"></svg>`, bindFunctions: () => { engine.bound += 1; } };
  },
};
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
};

/** next/script는 받은 값을 기록하는 틀로 둔다. onLoad·onReady·onError는 테스트가 부른다. */
const scripts = [];
function Script(props) {
  scripts.push(props);
  return null;
}
const straighten = { calls: [], result: true };

process.env.NEXT_PUBLIC_BASE_PATH = BASE_PATH;
const MermaidDiagram = loadTsxModule('components/diagrams/MermaidDiagram.tsx', { stubs: {
  'next/script': { __esModule: true, default: Script },
  'components/diagrams/straightenEdges': { straightenRenderedEdges: (svg) => { straighten.calls.push(svg); return straighten.result; } },
} }).default;
delete process.env.NEXT_PUBLIC_BASE_PATH;

const PROPS = { diagram: 'flowchart TB\n  A --> B', title: '구성도', description: '첫 줄\n\n둘째 줄', waitingText: '준비 중', failedText: '실패 안내' };

function reset() {
  for (const list of Object.values(observers)) list.length = 0;
  Object.assign(engine, { configs: [], renders: [], bound: 0, gates: [] });
  Object.assign(straighten, { calls: [], result: true });
  scripts.length = 0;
  innerHtmlWrites.length = 0;
  compactMedia.matches = false;
  compactMedia.queries.length = 0;
  fontsReady = Promise.resolve();
  for (const key of Object.keys(cssVariables)) delete cssVariables[key];
  delete browserDocument.documentElement.dataset.theme;
  browserWindow.mermaid = fakeMermaid;
}

/** 컨테이너 아래 노드를 깊이 우선으로 모두 돈다. */
function* walk(node) {
  yield node;
  for (const child of node.childNodes) yield* walk(child);
}
const findNode = (container, predicate) => [...walk(container)].find(predicate);
const svgHolder = (container) => findNode(container, (node) => node.hasAttribute?.('data-diagram-status'));
const placeholder = (container) => findNode(container, (node) => node.getAttribute?.('role') === 'status');

/** 그림을 마운트하고, 화면 근처로 들어오게 한 뒤, 스크립트 콜백(onLoad 등)을 부른다. */
async function mountDiagram(props = {}, { callback = 'onLoad', settle = 40 } = {}) {
  const view = await mountClient(React.createElement(MermaidDiagram, { ...PROPS, ...props }));
  const observer = observers.intersection.at(-1);
  await act(() => observer.callback([{ isIntersecting: true }]));
  const script = scripts.at(-1);
  if (callback) {
    await act(() => script[callback]());
    await waitInAct(settle);
  }
  return { ...view, observer, script };
}

test('Tiny browser IIFE is self-hosted with the exact pinned version and Pages base path', async () => {
  reset();
  const version = packageJson.dependencies['@mermaid-js/tiny'];
  assert.equal(version, '12.1.0');
  const { script, unmount } = await mountDiagram({}, { callback: null });
  // 외부 CDN이 아니라 배포 앞 경로 아래의 고정 버전 파일을 불러오고, 그 파일이 실제로 정적 자산에 있다.
  const assetPath = `/vendor/mermaid/mermaid.tiny-${version}.js`;
  assert.equal(script.src, `${BASE_PATH}${assetPath}`);
  assert.equal(script.strategy, 'afterInteractive');
  assert.ok(existsSync(new URL(`../../../public${assetPath}`, import.meta.url)));
  await unmount();
  // dev·build 전에 다른 정적 자산 준비(글꼴 등)와 함께 차례로 돈다.
  for (const name of ['predev', 'predev:lan', 'prebuild']) {
    const steps = packageJson.scripts[name].split('&&').map((step) => step.trim());
    assert.equal(steps[0], 'node scripts/vendor-mermaid.mjs', name);
  }
});

test('diagram loads near the viewport, waits for fonts, and renders with strict SVG labels', async () => {
  reset();
  const view = await mountClient(React.createElement(MermaidDiagram, PROPS));
  // 화면 근처에 오기 전에는 스크립트를 넣지 않는다.
  const [observer] = observers.intersection;
  assert.equal(observer.options.rootMargin, '240px');
  assert.equal(observer.targets[0].nodeName, 'FIGURE');
  await act(() => observer.callback([{ isIntersecting: false }]));
  assert.equal(scripts.length, 0);
  await act(() => observer.callback([{ isIntersecting: true }]));
  assert.equal(scripts.length > 0, true);
  assert.equal(observer.disconnected, true);
  assert.equal(engine.renders.length, 0, '스크립트가 준비되기 전에는 그리지 않는다');

  // 글꼴이 준비될 때까지 기다렸다가 그린다(글자 폭을 잘못 재지 않게).
  const fonts = deferred();
  fontsReady = fonts.promise;
  await act(() => scripts.at(-1).onLoad());
  await waitInAct(20);
  assert.equal(engine.renders.length, 0);
  await act(() => fonts.resolve());
  await waitInAct(20);
  assert.deepEqual(engine.renders.map(({ source }) => source), [PROPS.diagram]);
  const [config] = engine.configs;
  assert.equal(config.securityLevel, 'strict');
  assert.equal(config.htmlLabels, false);
  assert.equal(config.startOnLoad, false);
  // Mermaid가 돌려준 클릭 핸들러 연결(bindFunctions)은 쓰지 않는다.
  assert.equal(engine.bound, 0);
  assert.equal(svgHolder(view.container).getAttribute('data-diagram-status'), 'ready');
  assert.equal(placeholder(view.container), undefined);
  await view.unmount();
});

test('onLoad와 onReady 어느 쪽으로 알려도 그리고, 엔진이 아직 없으면 생길 때까지 기다린다', async () => {
  reset();
  const loaded = await mountDiagram({}, { callback: 'onLoad' });
  assert.equal(engine.renders.length, 1);
  await loaded.unmount();

  // 같은 스크립트를 다른 그림이 내려받는 중이면 onReady가 먼저 와도 엔진이 없다.
  reset();
  delete browserWindow.mermaid;
  const ready = await mountDiagram({}, { callback: 'onReady', settle: 80 });
  assert.equal(engine.renders.length, 0);
  assert.equal(svgHolder(ready.container).getAttribute('data-diagram-status'), 'waiting');
  browserWindow.mermaid = fakeMermaid;
  await waitInAct(120);
  assert.equal(engine.renders.length, 1);
  assert.equal(svgHolder(ready.container).getAttribute('data-diagram-status'), 'ready');
  await ready.unmount();
});

test('여러 그림의 렌더는 한 번에 하나씩 돌고, 앞의 실패가 뒤의 렌더를 막지 않는다', async () => {
  reset();
  const first = deferred();
  engine.gates.push(first);
  const a = await mountDiagram({ diagram: 'flowchart TB\n  A' }, { settle: 20 });
  const b = await mountDiagram({ diagram: 'flowchart TB\n  B' }, { settle: 40 });
  // 첫 렌더가 끝나기 전에는 두 번째 initialize·render를 시작하지 않는다(머메이드 설정은 전역이다).
  assert.deepEqual(engine.renders.map(({ source }) => source), ['flowchart TB\n  A']);
  assert.equal(engine.configs.length, 1);
  await act(() => first.reject(new Error('render failed')));
  await waitInAct(40);
  assert.equal(svgHolder(a.container).getAttribute('data-diagram-status'), 'failed');
  assert.equal(placeholder(a.container).textContent, PROPS.failedText);
  assert.deepEqual(engine.renders.map(({ source }) => source), ['flowchart TB\n  A', 'flowchart TB\n  B']);
  assert.equal(svgHolder(b.container).getAttribute('data-diagram-status'), 'ready');
  // 렌더 id는 그림마다 달라 같은 페이지에서 겹치지 않는다.
  assert.equal(new Set(engine.renders.map(({ id }) => id)).size, engine.renders.length);
  await a.unmount();
  await b.unmount();
});

test('좁은 화면은 간략 소스를 쓰고, 화면 폭·테마가 바뀌면 다시 그리며 늦게 끝난 옛 렌더는 버린다', async () => {
  reset();
  compactMedia.matches = true;
  cssVariables['--text'] = 'rgb(1, 2, 3)';
  cssVariables['--accent'] = 'not-a-color';
  browserDocument.documentElement.dataset.theme = 'dark';
  const view = await mountDiagram({ compactDiagram: 'flowchart TB\n  C' });
  assert.ok(compactMedia.queries.includes('(max-width: 760px)'));
  assert.equal(engine.renders.at(-1).source, 'flowchart TB\n  C');
  const theme = engine.configs.at(-1).themeVariables;
  assert.equal(theme.primaryTextColor, '#010203');
  assert.match(theme.primaryBorderColor, /^#[\da-f]{6}$/u, '읽을 수 없는 색은 기본 색으로 둔다');
  assert.equal(theme.darkMode, true);

  // 화면이 넓어지면 원래 소스로 다시 그린다.
  compactMedia.matches = false;
  await act(() => { for (const listener of compactMedia.listeners) listener(); });
  await waitInAct(40);
  assert.equal(engine.renders.at(-1).source, PROPS.diagram);

  // 테마(data-theme·style) 변화를 지켜보고, 앞 렌더가 끝나기 전에 바뀌면 앞 결과는 버리고 밀린 요청은 최신 하나만 그린다.
  const [themeObserver] = observers.mutation;
  assert.equal(themeObserver.targets[0], browserDocument.documentElement);
  assert.deepEqual(themeObserver.observeOptions, { attributes: true, attributeFilter: ['data-theme', 'style'] });
  const slow = deferred();
  engine.gates.push(slow);
  const before = innerHtmlWrites.length;
  const renders = engine.renders.length;
  await act(() => themeObserver.callback([]));
  await waitInAct(10);
  assert.equal(engine.renders.length, renders + 1);
  await act(() => { themeObserver.callback([]); themeObserver.callback([]); });
  await act(() => slow.resolve());
  await waitInAct(40);
  assert.equal(engine.renders.length, renders + 2, '밀린 두 요청 중 최신 것 하나만 그린다');
  assert.deepEqual(innerHtmlWrites.slice(before).map((html) => html.match(/data-render="(\d+)"/u)[1]), [String(renders + 1)],
    '늦게 끝난 옛 렌더 결과는 화면에 넣지 않는다');
  await view.unmount();
  assert.equal(themeObserver.disconnected, true);
  assert.equal(compactMedia.listeners.size, 0);
});

test('제목·설명 목록과 대기·실패 안내를 그림 영역에 연결한다', async () => {
  reset();
  let settled = 0;
  const view = await mountDiagram({ onSettled: () => { settled += 1; } }, { callback: null });
  const viewport = findNode(view.container, (node) => node.getAttribute?.('role') === 'img');
  const caption = findNode(view.container, (node) => node.nodeName === 'FIGCAPTION');
  const list = findNode(view.container, (node) => node.nodeName === 'UL');
  assert.equal(viewport.getAttribute('aria-labelledby'), caption.getAttribute('id'));
  assert.equal(viewport.getAttribute('aria-describedby'), list.getAttribute('id'));
  assert.equal(viewport.getAttribute('tabindex'), '0');
  assert.equal(caption.textContent, PROPS.title);
  // 설명은 빈 줄을 뺀 한 줄씩 목록이 된다.
  assert.deepEqual(list.childNodes.map((item) => item.textContent), ['첫 줄', '둘째 줄']);
  assert.equal(placeholder(view.container).textContent, PROPS.waitingText);
  assert.equal(settled, 0, '준비 중에는 캐러셀에 알리지 않는다');

  // 스크립트를 받지 못하면 실패 안내로 바꾸고 한 번 알린다.
  await act(() => view.script.onError());
  assert.equal(svgHolder(view.container).getAttribute('data-diagram-status'), 'failed');
  assert.equal(placeholder(view.container).textContent, PROPS.failedText);
  assert.equal(settled, 1);
  await view.unmount();
});

test('SVG는 패널 폭에 맞추고 가로 스크롤을 만들지 않으며, 완료를 한 번 알린다', async () => {
  reset();
  let settled = 0;
  const view = await mountDiagram({ onSettled: () => { settled += 1; } });
  const holder = svgHolder(view.container);
  const rendered = holder.querySelector('svg');
  assert.equal(rendered.getAttribute('aria-hidden'), 'true');
  assert.equal(rendered.getAttribute('focusable'), 'false');
  assert.equal(rendered.style.width, `${rendered.viewBox.baseVal.width}px`);
  assert.equal(rendered.style.maxWidth, '100%');
  assert.equal(rendered.style.minWidth, undefined);
  assert.equal(settled, 1);
  await waitInAct(20);
  assert.equal(settled, 1);
  await view.unmount();

  const css = await readFile(new URL('../../../src/components/diagrams/MermaidDiagram.module.css', import.meta.url), 'utf8');
  assert.match(css, /\.svg \{[^}]*min-width: 0;/u);
  assert.match(css, /\.svg :global\(svg\) \{[^}]*max-width: 100%;/u);
  assert.doesNotMatch(css, /min-width: fit-content|overflow-x: auto|!important/u);
});

test('꺾임 정리는 켠 그림만 하고, 크기를 잴 수 없으면 보이게 될 때 한 번 편다', async () => {
  reset();
  const plain = await mountDiagram();
  assert.deepEqual(straighten.calls, []);
  assert.equal(observers.resize.length, 0);
  await plain.unmount();

  reset();
  straighten.result = false;
  const folded = await mountDiagram({ straightenEdges: true });
  const rendered = svgHolder(folded.container).querySelector('svg');
  assert.deepEqual(straighten.calls, [rendered]);
  const [resize] = observers.resize;
  assert.deepEqual(resize.targets, [rendered]);
  resize.callback([]);
  assert.equal(resize.disconnected, false, '아직 접혀 있으면 계속 기다린다');
  straighten.result = true;
  resize.callback([]);
  assert.equal(resize.disconnected, true);
  assert.equal(straighten.calls.length, 3);
  await folded.unmount();

  // 펴기 전에 그림이 사라지면 기다리던 관찰도 끊는다.
  reset();
  straighten.result = false;
  const removed = await mountDiagram({ straightenEdges: true });
  await removed.unmount();
  assert.equal(observers.resize[0].disconnected, true);
});

test('generated browser asset matches the installed package and license remains in static export', async () => {
  const source = await readFile(require.resolve('@mermaid-js/tiny'));
  const generated = await readFile(new URL('../../../public/vendor/mermaid/mermaid.tiny-12.1.0.js', import.meta.url));
  assert.deepEqual(generated, source);
  assert.match(source.toString('utf8').slice(-2400), /Bundled license information/u);
  const license = await readFile(new URL('../../../public/licenses/mermaid-LICENSE.txt', import.meta.url), 'utf8');
  assert.match(license, /Knut Sveidqvist/u);
  assert.match(license, /The MIT License/u);
});
