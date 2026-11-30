import { createRequire } from 'node:module';

/**
 * 실제 React DOM 클라이언트 렌더(createRoot)를 Node에서 돌리는 최소 브라우저 틀이다.
 *
 * 서버 렌더(recordedRender)는 첫 화면만 그리고 effect·상태 갱신을 돌리지 않는다. 컨텍스트 값의
 * 참조가 상태 갱신 뒤에도 유지되는지처럼 커밋을 거듭해야 보이는 계약은 이 틀로 확인한다.
 * DOM은 React가 마운트에 쓰는 만큼(노드 트리·속성·스타일·저장소·타이머)만 흉내 내고, 레이아웃과
 * 이벤트 전파는 없다. 이 모듈을 불러오는 순간 전역 window·document를 깔므로, 이 틀을 쓰는 테스트
 * 파일은 다른 모듈보다 먼저 불러온다(node --test는 파일마다 프로세스가 따로라 다른 파일에 번지지 않는다).
 */
const HTML_NS = 'http://www.w3.org/1999/xhtml';
const noop = () => {};

class FakeEventTarget {
  #listeners = new Map();
  addEventListener(type, listener) {
    if (!this.#listeners.has(type)) this.#listeners.set(type, new Set());
    this.#listeners.get(type).add(listener);
  }
  removeEventListener(type, listener) {
    this.#listeners.get(type)?.delete(listener);
  }
  dispatchEvent(event) {
    for (const listener of [...(this.#listeners.get(event.type) ?? [])]) listener(event);
    return true;
  }
}

/** style.setProperty로 넣은 사용자 정의 속성(--*)도 같은 객체의 키로 남는다. */
function createStyle() {
  return {
    setProperty(name, value) { this[name] = String(value); },
    removeProperty(name) { delete this[name]; },
    getPropertyValue(name) { return this[name] ?? ''; },
  };
}

export class FakeNode extends FakeEventTarget {
  constructor(ownerDocument, nodeType, nodeName) {
    super();
    this.ownerDocument = ownerDocument;
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.tagName = nodeName;
    this.namespaceURI = HTML_NS;
    this.childNodes = [];
    this.parentNode = null;
    this.attributes = new Map();
    this.style = createStyle();
    this.dataset = {};
    this.nodeValue = null;
  }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get nextSibling() {
    const siblings = this.parentNode?.childNodes ?? [];
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }
  get textContent() {
    return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((child) => child.textContent).join('');
  }
  set textContent(text) {
    for (const child of this.childNodes) child.parentNode = null;
    this.childNodes = text ? [this.ownerDocument.createTextNode(text)] : [];
    for (const child of this.childNodes) child.parentNode = this;
  }
  appendChild(child) {
    child.parentNode?.removeChild(child);
    this.childNodes.push(child);
    child.parentNode = this;
    return child;
  }
  insertBefore(child, before) {
    if (!before) return this.appendChild(child);
    child.parentNode?.removeChild(child);
    this.childNodes.splice(this.childNodes.indexOf(before), 0, child);
    child.parentNode = this;
    return child;
  }
  removeChild(child) {
    this.childNodes = this.childNodes.filter((node) => node !== child);
    child.parentNode = null;
    return child;
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  hasAttribute(name) { return this.attributes.has(name); }
  removeAttribute(name) { this.attributes.delete(name); }
  focus() {}
  blur() {}
}

/** 이 틀이 까는 전역 window·document다. 테스트가 저장소·CSS 변수·data 속성을 확인할 때 읽는다. */
export const { window: browserWindow, document: browserDocument } = installBrowserGlobals();

function createStorage() {
  const values = new Map();
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => { values.set(key, String(value)); },
    removeItem: (key) => { values.delete(key); },
    clear: () => values.clear(),
  };
}

function installBrowserGlobals() {
  const document = new FakeEventTarget();
  Object.assign(document, {
    nodeType: 9,
    nodeName: '#document',
    activeElement: null,
    createElement: (type) => new FakeNode(document, 1, String(type).toUpperCase()),
    createElementNS: (namespace, type) => Object.assign(new FakeNode(document, 1, type), { namespaceURI: namespace }),
    createTextNode: (text) => Object.assign(new FakeNode(document, 3, '#text'), { nodeValue: String(text) }),
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
  });
  document.documentElement = new FakeNode(document, 1, 'HTML');
  document.head = document.documentElement.appendChild(new FakeNode(document, 1, 'HEAD'));
  document.body = document.documentElement.appendChild(new FakeNode(document, 1, 'BODY'));

  const window = new FakeEventTarget();
  Object.assign(window, {
    document,
    event: undefined,
    innerWidth: 1280,
    innerHeight: 800,
    location: { pathname: '/', hash: '', search: '', href: 'http://localhost/' },
    history: { state: null, pushState: noop, replaceState: noop, back: noop },
    localStorage: createStorage(),
    sessionStorage: createStorage(),
    matchMedia: (query) => ({ matches: false, media: query, addEventListener: noop, removeEventListener: noop }),
    requestAnimationFrame: (callback) => setTimeout(() => callback(performance.now()), 16),
    cancelAnimationFrame: (id) => clearTimeout(id),
    setTimeout, clearTimeout, setInterval, clearInterval,
    performance,
    HTMLElement: FakeNode,
    HTMLIFrameElement: class HTMLIFrameElement {},
  });
  document.defaultView = window;

  Object.assign(globalThis, {
    window,
    document,
    localStorage: window.localStorage,
    sessionStorage: window.sessionStorage,
    matchMedia: window.matchMedia,
    requestAnimationFrame: window.requestAnimationFrame,
    cancelAnimationFrame: window.cancelAnimationFrame,
    HTMLElement: FakeNode,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  return { window, document };
}

const require = createRequire(import.meta.url);
const React = require('react');
const { createRoot } = require('react-dom/client');

/** 이 안의 상태 갱신·effect·타이머가 끝날 때까지 기다린다. 콜백은 동기·비동기 모두 받는다. */
export function act(callback) {
  return React.act(async () => { await callback(); });
}

/** 정해진 시간 동안 타이머(스트리밍 렌더 큐 등)를 실제로 흘려보낸다. */
export function waitInAct(ms) {
  return act(() => new Promise((resolve) => setTimeout(resolve, ms)));
}

/** 요소를 실제 클라이언트 렌더로 마운트한다. 돌려준 unmount로 정리한다. */
export async function mountClient(element) {
  const container = browserDocument.body.appendChild(browserDocument.createElement('div'));
  const root = createRoot(container);
  await act(() => root.render(element));
  return {
    container,
    unmount: () => act(() => root.unmount()),
  };
}
