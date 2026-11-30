import { act, browserDocument, browserWindow, mountClient, waitInAct } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadTsxModule } from '../../../support/tsxModule.mjs';
import * as listReturnModule from '../../../../src/features/logs/navigation/logListReturn.ts';
import { rememberLogListReturn, readLogListReturn, captureLogDetailReturn, logListReturnHref,
  requestLogListReturn, takeLogListReturn, findLogListReturnTarget, restoreLogListTarget } from '../../../../src/features/logs/navigation/logListReturn.ts';
import { detailFor, fail, findNodes, historyBacks, links, mountDetail, resetDetail, respond, scrolls, setLocation }
  from '../detail/logDetailClientHarness.mjs';

const React = createRequire(import.meta.url)('react');

function browser(url = 'https://example.test/ssw-portfolio-public/about-me/log/?q=AI&tag=설계&view=recommended') {
  const location = new URL(url);
  const calls = [];
  const history = {
    state: { __NA: true, tree: { preserved: true } },
    replaceState(state, unused, nextUrl) { this.state = state; calls.push(nextUrl); },
  };
  return { location, history, calls };
}

function navigate(view, path) {
  view.location = new URL(path, view.location);
  view.history.state = { __NA: true, tree: { preserved: true } };
}

function openFromList(view, slug = 'chosen-post') {
  rememberLogListReturn(view, slug);
  const entry = readLogListReturn(view);
  navigate(view, `/ssw-portfolio-public/about-me/log/view/?slug=${slug}`);
  assert.deepEqual(captureLogDetailReturn(view, slug), entry);
  return entry;
}

test('상세에 출발 목록을 전달하고 새로고침이나 effect 재실행에도 보존한다', () => {
  const view = browser();
  const entry = openFromList(view);
  assert.deepEqual(captureLogDetailReturn(view, 'chosen-post'), entry);
  const reloaded = browser(view.location.href);
  reloaded.history.state = structuredClone(view.history.state);
  assert.deepEqual(captureLogDetailReturn(reloaded, 'chosen-post'), entry);
  assert.equal(reloaded.history.state.__NA, true);
  assert.deepEqual(reloaded.history.state.tree, { preserved: true });
});

test('목록 버튼은 검색 조건과 원래 카드로 복귀하며 basePath를 중복하지 않는다', () => {
  const view = browser();
  const entry = openFromList(view);
  assert.equal(logListReturnHref(entry), '/about-me/log/?q=AI&tag=%EC%84%A4%EA%B3%84&view=recommended');
  requestLogListReturn(view, entry);
  navigate(view, entry.url);
  assert.deepEqual(takeLogListReturn(view), entry);
  assert.deepEqual(readLogListReturn(view), entry);
  assert.deepEqual(takeLogListReturn(view), entry);
  assert.equal(view.history.state.__NA, true);
});

test('관련 글을 연속으로 읽은 뒤에도 최초 목록과 최초 선택 기록으로 복귀한다', () => {
  const view = browser();
  const original = openFromList(view);
  for (const slug of ['second-post', 'third-post']) {
    const before = structuredClone(view.history.state);
    rememberLogListReturn(view, slug);
    assert.deepEqual(view.history.state, before);
    navigate(view, `/ssw-portfolio-public/about-me/log/view/?slug=${slug}`);
    assert.deepEqual(captureLogDetailReturn(view, slug), original);
  }
  requestLogListReturn(view, captureLogDetailReturn(view, 'third-post'));
  navigate(view, original.url);
  assert.deepEqual(takeLogListReturn(view), original);
});

test('관계도 선택 상태도 목록 버튼 경로에 그대로 전달한다', () => {
  const view = browser('https://example.test/ssw-portfolio-public/about-me/log/?layout=map&mapMode=tags&mapTag=tag:ai&mapPost=one');
  const entry = openFromList(view, 'one');
  assert.equal(logListReturnHref(entry), '/about-me/log/?layout=map&mapMode=tags&mapTag=tag:ai&mapPost=one');
  requestLogListReturn(view, entry);
  navigate(view, entry.url);
  assert.deepEqual(takeLogListReturn(view), entry);
});

test('직접 연 상세는 일반 목록으로 이동하며 다른 글의 저장 상태를 사용하지 않는다', () => {
  const view = browser('https://example.test/about-me/log/view/?slug=direct');
  assert.equal(captureLogDetailReturn(view, 'direct'), null);
  assert.equal(logListReturnHref(null), '/about-me/log');
  view.history.state.portfolioLogDetailReturn = { slug: 'different', entry: { url: '/about-me/log/', slug: 'one' } };
  assert.equal(captureLogDetailReturn(view, 'direct'), null);
  requestLogListReturn(view, null);
  navigate(view, '/about-me/log/');
  assert.equal(takeLogListReturn(view), null);
});

test('목록 복귀 전달값은 다른 URL이나 별도 창으로 새지 않고 한 번만 소비한다', () => {
  const view = browser();
  const entry = openFromList(view);
  requestLogListReturn(view, entry);
  const otherWindow = browser(`https://example.test${entry.url}`);
  assert.equal(takeLogListReturn(otherWindow), null);
  navigate(view, '/about-me/log/?q=different');
  assert.equal(takeLogListReturn(view), null);
  navigate(view, entry.url);
  assert.equal(takeLogListReturn(view), null);
});

test('잘못되거나 외부로 향하는 복귀 주소는 기본 목록으로 제한한다', () => {
  for (const url of ['https://evil.test/about-me/log/', '//evil.test/about-me/log/',
    'javascript:alert(1)', '/about-me/log/view/?slug=one', '/x/../about-me/log/', 'about-me/log/']) {
    const view = browser();
    const entry = { url, slug: 'one' };
    assert.equal(logListReturnHref(entry), '/about-me/log');
    requestLogListReturn(view, entry);
    assert.equal(takeLogListReturn(view), null);
  }
});

/** 목록에서 글을 열고(읽기 링크가 남기는 값) 그 글의 상세 주소로 옮긴다. */
function openDetailFromList(slug) {
  resetDetail();
  setLocation('/about-me/log/?q=AI&view=recommended');
  rememberLogListReturn(browserWindow, slug);
  const entry = readLogListReturn(browserWindow);
  setLocation(`/about-me/log/${slug}/`);
  return entry;
}

/** 목록 링크를 눌러 목록에 도착했을 때 원래 목록과 선택 기록을 넘겨받는지 확인한다. */
function assertReturnsTo(link, entry) {
  assert.equal(typeof link.onNavigate, 'function');
  assert.equal(link.onClick, undefined, '클릭을 가로채지 않고 일반 링크 이동에 맡긴다');
  link.onNavigate();
  const detailPath = browserWindow.location.pathname;
  setLocation(link.href);
  assert.deepEqual(takeLogListReturn(browserWindow), entry);
  setLocation(detailPath);
}

test('오류 화면과 상하단 목록 링크 모두 같은 복귀 처리를 사용한다', async () => {
  // 본문 화면: 머리말·관련 글·맨 아래의 목록 링크가 모두 출발 목록으로 돌아간다.
  const entry = openDetailFromList('current');
  const detail = await mountDetail('current');
  try {
    await respond('current', detailFor('current', ['related-one']));
    const listLinks = links.filter(({ href }) => !href.startsWith('/about-me/log/related-one'));
    assert.equal(listLinks.length, 3);
    for (const link of listLinks) {
      assert.equal(link.href, logListReturnHref(entry), '고정된 목록 주소 대신 출발 목록으로 돌아간다');
      assertReturnsTo(link, entry);
    }
  } finally {
    await detail.unmount();
  }

  // 오류 화면도 같은 복귀 대상을 쓴다.
  const failedEntry = openDetailFromList('broken');
  const failed = await mountDetail('broken');
  try {
    await fail('broken');
    assert.equal(findNodes(failed.container, (node) => node.getAttribute?.('role') === 'alert').length, 1);
    assert.equal(links.length, 1);
    assert.equal(links[0].href, logListReturnHref(failedEntry));
    assertReturnsTo(links[0], failedEntry);
  } finally {
    await failed.unmount();
  }
  // 이전 페이지로 한 칸 돌아가는 방식은 쓰지 않는다.
  assert.deepEqual(historyBacks, []);
});

test('출발한 방문 기록에 slug를 저장하고 Next 상태·검색·태그·추천 순서 URL을 보존한다', () => {
  const view = browser();
  rememberLogListReturn(view, 'chosen-post');
  assert.deepEqual(readLogListReturn(view), {
    slug: 'chosen-post', url: '/ssw-portfolio-public/about-me/log/?q=AI&tag=%EC%84%A4%EA%B3%84&view=recommended',
  });
  assert.equal(view.history.state.__NA, true);
  assert.deepEqual(view.history.state.tree, { preserved: true });
  assert.equal(view.calls.length, 1);
  assert.equal(view.calls[0], `${view.location.pathname}${view.location.search}`);
});

test('상세의 관련 글과 다른 페이지는 목록 복귀 대상을 덮어쓰지 않는다', () => {
  for (const path of ['/about-me/log/view/?slug=one', '/about-me/log-extra/', '/about-me/']) {
    const view = browser(`https://example.test${path}`);
    rememberLogListReturn(view, 'two');
    assert.deepEqual(view.calls, []);
    assert.equal(readLogListReturn(view), null);
  }
});

test('관계도와 선택 태그·기록, 기존 hash도 변경하지 않고 저장한다', () => {
  const view = browser('https://example.test/about-me/log/?layout=map&mapMode=tags&mapTag=tag:ai&mapPost=one#existing');
  rememberLogListReturn(view, 'one');
  assert.equal(readLogListReturn(view).url, `${view.location.pathname}${view.location.search}#existing`);
});

test('다른 검색 조건의 방문 기록이나 잘못된 상태는 복원하지 않는다', () => {
  const view = browser();
  rememberLogListReturn(view, 'one');
  view.location.search = '?q=changed';
  assert.equal(readLogListReturn(view), null);
  for (const marker of [null, 'one', {}, { url: '/about-me/log/', slug: 1 }, { url: '/about-me/log/', slug: '' }]) {
    view.history.state = { portfolioLogListReturn: marker };
    assert.equal(readLogListReturn(view), null);
  }
});

test('별개의 방문 기록은 각자 선택한 기록을 유지한다', () => {
  const first = browser();
  const second = browser();
  rememberLogListReturn(first, 'first');
  rememberLogListReturn(second, 'second');
  assert.equal(readLogListReturn(first).slug, 'first');
  assert.equal(readLogListReturn(second).slug, 'second');
});

test('방문 기록 저장이 제한된 환경에서도 글 열기를 막지 않는다', () => {
  const view = browser();
  view.history.replaceState = () => { throw new Error('blocked'); };
  assert.doesNotThrow(() => rememberLogListReturn(view, 'one'));
  assert.equal(readLogListReturn(view), null);
});

test('목록은 카드 ID로, 관계도는 선택한 기록의 설명 패널로 복귀한다', () => {
  const card = {};
  const panel = { dataset: { logReturnSlug: 'one' } };
  const root = {
    ownerDocument: { getElementById: (id) => id === 'log-card-one' ? card : null },
    querySelectorAll: () => [panel],
    contains: (node) => node === card || node === panel,
  };
  assert.equal(findLogListReturnTarget(root, 'one', 'list', true), card);
  assert.equal(findLogListReturnTarget(root, 'one', 'map', true), panel);
  assert.equal(findLogListReturnTarget(root, 'gone', 'list', false), root);
  assert.equal(findLogListReturnTarget(root, 'loading', 'map', true), null);
});

test('카드 현재 좌표까지 부드럽게 이동하며 초점은 애니메이션을 가로채지 않는다', () => {
  const calls = [];
  let frame;
  const view = { scrollY: 600, scrollTo: (options) => calls.push(['scroll', options]),
    innerHeight: 900, document: { documentElement: { dataset: {}, scrollHeight: 4000 } },
    matchMedia: () => ({ matches: false }), requestAnimationFrame(callback) { frame = callback; return 1; } };
  const target = { isConnected: true, getBoundingClientRect: () => ({ top: 500 }), focus: (options) => calls.push(['focus', options]) };
  restoreLogListTarget(view, target);
  assert.deepEqual(calls, [['focus', { preventScroll: true }]]);
  frame(0);
  frame(225);
  frame(450);
  assert.deepEqual(calls.slice(1).map((call) => call[1].top), [600, 1016.5, 1076]);
});

test('사이트 애니메이션 설정과 기기의 동작 줄이기 설정을 존중한다', () => {
  for (const [motion, osReduced, animated] of [
    ['off', false, false], [undefined, true, false], ['on', true, true],
  ]) {
    const calls = [];
    let scheduled = false;
    const view = { scrollY: 0, scrollTo: (options) => calls.push(options),
      innerHeight: 900, document: { documentElement: { dataset: { motion }, scrollHeight: 4000 } },
      matchMedia: () => ({ matches: osReduced }), requestAnimationFrame() { scheduled = true; return 1; } };
    restoreLogListTarget(view, { getBoundingClientRect: () => ({ top: 300 }), focus() {} });
    assert.equal(scheduled, animated);
    if (!animated) assert.equal(calls[0].behavior, 'instant');
  }
});

test('복귀 애니메이션은 취소·화면 이탈 시 멈추고 페이지 끝을 넘어가지 않는다', () => {
  const positions = [];
  let frame;
  let cancelled = false;
  const view = { scrollY: 0, innerHeight: 900,
    document: { documentElement: { dataset: {}, scrollHeight: 1000 } },
    matchMedia: () => ({ matches: false }), scrollTo: ({ top }) => positions.push(top),
    requestAnimationFrame(callback) { frame = callback; return 1; }, cancelAnimationFrame() { cancelled = true; } };
  const target = { isConnected: true, getBoundingClientRect: () => ({ top: 800 }), focus() {} };
  const stop = restoreLogListTarget(view, target);
  frame(0);
  frame(450);
  assert.deepEqual(positions, [0, 100]);
  stop();
  frame(600);
  assert.equal(cancelled, true);
  assert.equal(positions.length, 2);
  restoreLogListTarget(view, target);
  target.isConnected = false;
  frame(1000);
  assert.equal(positions.length, 2);
});

// 목록이 조건 복원·조회·카드 배치를 마친 뒤에 ready를 넘기는지는 tests/features/logs/list/logEntries.test.mjs가 실제 렌더로 확인한다.
// 아래는 useLogListReturn 훅을 실제 클라이언트 렌더로 돌려, 넘겨받은 복귀 대상을 언제 복원하고 언제 포기하는지 본다.
const { useLogListReturn } = loadTsxModule('features/logs/navigation/useLogListReturn.ts', { stubs: {
  'features/logs/navigation/logListReturn': listReturnModule,
} });

/** 훅이 만든 MutationObserver를 남긴다(가짜 DOM에는 변경 감시가 없다). */
const observers = [];
globalThis.MutationObserver = class {
  constructor(callback) { this.callback = callback; this.connected = false; observers.push(this); }
  observe() { this.connected = true; }
  disconnect() { this.connected = false; }
};

/** 창에 붙고 떼는 이벤트 처리기를 남긴다. */
const listenerLog = [];
for (const method of ['addEventListener', 'removeEventListener']) {
  const original = browserWindow[method].bind(browserWindow);
  browserWindow[method] = (type, listener, options) => {
    listenerLog.push({ method, type, listener });
    return original(type, listener, options);
  };
}

const findNothing = browserDocument.getElementById;
/** 목록 영역(#log-entries)과 카드 하나가 있는 가짜 목록 화면이다. 카드는 화면 위에서 500px 아래에 있다. */
function listPage(t, { animations = [] } = {}) {
  const target = { isConnected: true, parentElement: null, focused: [],
    getBoundingClientRect: () => ({ top: 500, height: 120 }), getAnimations: () => animations,
    focus(options) { this.focused.push(options); } };
  const root = { ownerDocument: { getElementById: (id) => (id === 'log-card-chosen' ? target : null) },
    querySelectorAll: () => [], contains: (node) => node === target };
  browserDocument.getElementById = (id) => (id === 'log-entries' ? root : null);
  // 사이트 모션 설정이 '끔'이면 한 번에 이동하므로 도착 위치만 본다.
  browserDocument.documentElement.dataset.motion = 'off';
  browserDocument.documentElement.scrollHeight = 4000;
  browserWindow.scrollY = 0;
  t.after(() => {
    browserDocument.getElementById = findNothing;
    delete browserDocument.documentElement.dataset.motion;
  });
  return { root, target };
}

/** 상세의 목록 링크를 눌러 출발 목록 주소에 도착한 상태다. */
function arriveFromDetail() {
  resetDetail();
  observers.length = 0;
  listenerLog.length = 0;
  setLocation('/about-me/log/?q=AI');
  const entry = { url: '/about-me/log/?q=AI', slug: 'chosen' };
  requestLogListReturn(browserWindow, entry);
  return entry;
}

const SLUGS = ['chosen', 'other'];
/** ready 값을 바꿀 수 있게 훅을 마운트한다. */
async function mountListReturn(ready) {
  const control = {};
  function Probe() {
    const [isReady, setReady] = React.useState(ready);
    control.setReady = setReady;
    useLogListReturn(isReady, 'list', SLUGS);
    return null;
  }
  const mounted = await mountClient(React.createElement(Probe));
  return { ...mounted, setReady: (value) => act(() => control.setReady(value)) };
}
/** 상태 커밋 뒤 두 프레임을 기다리는 복원 예약까지 흘려보낸다. */
async function settleFrames() {
  await waitInAct(20);
  await waitInAct(60);
}
const CARD_TOP = { top: 476, left: 0, behavior: 'instant' };
const userEvent = (type, extra = {}) => Object.assign(new Event(type), extra);

test('목록 버튼으로 돌아오면 넘겨받은 대상을 방문 기록에 남기고, 준비가 끝난 뒤 그 카드로 한 번만 복원한다', async (t) => {
  const entry = arriveFromDetail();
  const { target } = listPage(t);
  const hook = await mountListReturn(false);
  try {
    await settleFrames();
    // 마운트하며 전달값을 받아 방문 기록에 설치한다(새로고침·뒤로가기에도 같은 대상).
    assert.deepEqual(readLogListReturn(browserWindow), entry);
    assert.deepEqual(scrolls, [], '목록이 준비되기 전에는 복원하지 않는다');

    await hook.setReady(true);
    await settleFrames();
    assert.deepEqual(scrolls, [CARD_TOP]);
    assert.deepEqual(target.focused, [{ preventScroll: true }]);
    assert.equal(observers.at(-1).connected, false, '복원이 끝나면 목록 변경 감시를 멈춘다');

    // 복원 뒤의 목록 변경은 다시 끌어오지 않는다.
    observers.at(-1).callback();
    await settleFrames();
    assert.equal(scrolls.length, 1);
  } finally {
    await hook.unmount();
  }
  assert.deepEqual(historyBacks, []);
  assert.equal(browserWindow.location.hash, '');
  assert.equal(browserWindow.history.scrollRestoration, undefined);
});

test('사용자 조작과 화면 이탈은 복원 대기를 취소한다', async (t) => {
  for (const input of [userEvent('wheel'), userEvent('touchstart'), userEvent('pointerdown'), userEvent('keydown', { key: 'ArrowDown' })]) {
    arriveFromDetail();
    listPage(t);
    const hook = await mountListReturn(false);
    browserWindow.dispatchEvent(input);
    await hook.setReady(true);
    await settleFrames();
    assert.deepEqual(scrolls, [], `${input.type} 뒤에는 복원하지 않는다`);
    await hook.unmount();
    // 붙인 처리기는 화면을 떠나며 모두 뗀다.
    const added = listenerLog.filter(({ method }) => method === 'addEventListener');
    assert.deepEqual(added.map(({ type }) => type).sort(), ['keydown', 'pointerdown', 'touchstart', 'wheel']);
    for (const { type, listener } of added) {
      assert.ok(listenerLog.some((call) => call.method === 'removeEventListener' && call.type === type && call.listener === listener), type);
    }
  }

  // 스크롤과 관계없는 키는 복원을 막지 않는다.
  arriveFromDetail();
  listPage(t);
  const typing = await mountListReturn(false);
  browserWindow.dispatchEvent(userEvent('keydown', { key: 'a' }));
  await typing.setReady(true);
  await settleFrames();
  assert.deepEqual(scrolls, [CARD_TOP]);
  await typing.unmount();

  // 복원 예약 중에 화면을 떠나면 예약과 목록 감시를 함께 멈춘다.
  arriveFromDetail();
  listPage(t);
  const leaving = await mountListReturn(true);
  await leaving.unmount();
  await settleFrames();
  assert.deepEqual(scrolls, []);
  assert.ok(observers.length > 0 && observers.every(({ connected }) => !connected));
  assert.deepEqual(historyBacks, []);
});

test('진입 연출이 좌표를 바꾸는 동안 기다렸다가, 끝난 뒤에도 사용자가 조작하지 않았을 때만 복원한다', async (t) => {
  for (const interrupted of [false, true]) {
    arriveFromDetail();
    let finish;
    const running = { playState: 'running', effect: { getTiming: () => ({ iterations: 1 }) },
      finished: new Promise((resolve) => { finish = resolve; }) };
    // 끝없이 반복하는 장식 연출은 기다리지 않는다.
    const looping = { playState: 'running', effect: { getTiming: () => ({ iterations: Infinity }) }, finished: new Promise(() => {}) };
    listPage(t, { animations: [running, looping] });
    const hook = await mountListReturn(true);
    try {
      await settleFrames();
      assert.deepEqual(scrolls, []);
      if (interrupted) browserWindow.dispatchEvent(userEvent('wheel'));
      await act(() => finish());
      await settleFrames();
      assert.deepEqual(scrolls, interrupted ? [] : [CARD_TOP]);
    } finally {
      await hook.unmount();
    }
  }
});
