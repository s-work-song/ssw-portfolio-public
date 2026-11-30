import assert from 'node:assert/strict';
import test from 'node:test';
import {
  connectJellyPanel,
  followShrinkingPanel,
  listenChatInputRestore,
  observeExternalGuideHeight,
  releasePinForUpwardScroll,
  scheduleOpenFocus,
  touchDragsListUp,
  trackResponseFocusRestore,
  updateBottomPinForCommit,
  updatePinAfterListScroll,
  wheelScrollsListUp,
} from '../../../../src/features/chat/ui/chatPanelDom.ts';

/**
 * ChatWidget이 패널 DOM에 붙이는 일(chatPanelDom)을 가짜 브라우저에서 실행한다.
 * 다시 열 때마다 패널 DOM 세대가 바뀌면 ChatWidget이 이전 정리를 부르고 새 DOM으로 다시 붙이므로,
 * 테스트도 같은 순서(정리 → 새 DOM으로 다시 붙이기)로 커밋을 흉내 낸다.
 */
function environment() {
  let sequence = 0;
  const frames = new Map(); const timers = new Map(); const listeners = new Map();
  return { frames, timers,
    window: { requestAnimationFrame(callback) { frames.set(++sequence, callback); return sequence; },
      cancelAnimationFrame(id) { frames.delete(id); }, setTimeout(callback) { timers.set(++sequence, callback); return sequence; },
      clearTimeout(id) { timers.delete(id); }, performance: { now: () => 0 },
      addEventListener(name, callback) { listeners.set(name, callback); },
      removeEventListener(name, callback) { if (listeners.get(name) === callback) listeners.delete(name); },
    },
    flushFrames(now = 500) { const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback(now)); },
    emit(name) { listeners.get(name)?.(); },
  };
}
const panel = () => ({ style: { removeProperty() {} }, offsetHeight: 100 });
const settle = async () => { for (let index = 0; index < 12; index++) await Promise.resolve(); };

test('batched close→reopen에서 isOpen=true가 유지돼도 jelly engine은 이전 DOM을 destroy하고 새 DOM에만 연결한다', async () => {
  const env = environment(); const engines = [];
  class Engine {
    constructor(trigger, target) { this.panel = target; this.trigger = trigger; this.destroyed = false; engines.push(this); }
    open() { this.opened = true; } destroy() { this.destroyed = true; }
  }
  const jellyRef = { current: null };
  const connect = target => connectJellyPanel({ window: env.window, panel: target, trigger: panel(), transitionedFromDock: false,
    jellyRef, load: async () => ({ default: Engine }), onSurfaceReadyChange() {}, onUnavailable() { assert.fail('새 엔진 실패 없음'); } });
  let disconnect = connect(panel()); await settle();
  const old = engines[0]; assert.equal(old.opened, true);
  const nextPanel = panel();
  disconnect(); disconnect = connect(nextPanel); await settle();
  assert.equal(engines.length, 2); assert.equal(old.destroyed, true);
  assert.equal(engines[1].panel, nextPanel); assert.equal(jellyRef.current, engines[1]);
  assert.equal(engines[1].opened, true);
  disconnect(); assert.equal(engines[1].destroyed, true); assert.equal(jellyRef.current, null);
});

test('교체 전 jelly lazy import가 늦게 완료돼도 이전 DOM 엔진을 생성하지 않는다', async () => {
  const env = environment(); const targets = []; let release;
  const oldLoad = new Promise(resolve => { release = resolve; }); let loads = 0;
  class Engine { constructor(_trigger, target) { targets.push(target); } open() {} destroy() {} }
  const connect = target => connectJellyPanel({ window: env.window, panel: target, trigger: panel(), transitionedFromDock: false,
    jellyRef: { current: null }, load: () => (++loads === 1 ? oldLoad : Promise.resolve({ default: Engine })),
    onSurfaceReadyChange() {}, onUnavailable() {} });
  let disconnect = connect(panel()); await settle();
  const nextPanel = panel();
  disconnect(); disconnect = connect(nextPanel); await settle(); release({ default: Engine }); await settle();
  assert.deepEqual(targets, [nextPanel]); disconnect();
});

test('jelly 엔진을 불러오지 못하면 평범한 패널로 되돌리고, 정리한 뒤의 실패는 알리지 않는다', async () => {
  const env = environment(); const unavailable = [];
  const quiet = console.error; console.error = () => {};
  try {
    connectJellyPanel({ window: env.window, panel: panel(), trigger: panel(), transitionedFromDock: false,
      jellyRef: { current: null }, load: () => Promise.reject(new Error('chunk')), onSurfaceReadyChange() {},
      onUnavailable: () => unavailable.push('load') });
    await settle(); assert.deepEqual(unavailable, ['load']);
    const disconnect = connectJellyPanel({ window: env.window, panel: panel(), trigger: panel(), transitionedFromDock: false,
      jellyRef: { current: null }, load: () => Promise.reject(new Error('late')), onSurfaceReadyChange() {},
      onUnavailable: () => unavailable.push('late') });
    disconnect(); await settle(); assert.deepEqual(unavailable, ['load']);
  } finally { console.error = quiet; }
});

/** ChatWidget의 바닥 고정 layout effect와 같은 ref를 들고 커밋마다 부른다. */
function bottomPinFixture() {
  const calls = [];
  const refs = { wasOpenForScrollRef: { current: true }, scrollPanelGenerationRef: { current: 1 }, isBottomPinnedRef: { current: false },
    userMessageCountRef: { current: 0 }, lastListScrollTopRef: { current: 0 }, messageListRef: { current: null } };
  return { refs, calls, commit: ({ isOpen = true, panelGeneration, userMessageCount = 0 }) => updateBottomPinForCommit({
    isOpen, panelGeneration, userMessageCount, ...refs, schedulePinnedScroll: () => calls.push(panelGeneration) }) };
}

test('새 목록 DOM은 열림 여부가 같아도 바닥 고정을 초기화하고 같은 DOM의 사용자 스크롤 의도는 유지한다', () => {
  const f = bottomPinFixture();
  f.commit({ panelGeneration: 1 }); assert.equal(f.calls.length, 0);
  f.commit({ panelGeneration: 2 });
  assert.equal(f.refs.isBottomPinnedRef.current, true); assert.deepEqual(f.calls, [2]);
  f.refs.isBottomPinnedRef.current = false;
  f.commit({ panelGeneration: 2 }); assert.equal(f.refs.isBottomPinnedRef.current, false); assert.equal(f.calls.length, 1);
  f.commit({ panelGeneration: 2, userMessageCount: 1 });
  assert.equal(f.refs.isBottomPinnedRef.current, true, '새 질문을 보내면 다시 바닥에 붙는다'); assert.equal(f.calls.length, 2);
});

test('목록을 위로 움직이면 문턱 안쪽이어도 바닥 고정을 풀고, 내용이 줄어 깎인 scrollTop은 풀지 않는다', () => {
  let cancels = 0; const list = { scrollHeight: 1000, clientHeight: 100, scrollTop: 900 };
  const refs = { messageListRef: { current: list }, lastListScrollTopRef: { current: 0 }, isBottomPinnedRef: { current: true },
    preservePinUntilRef: { current: 0 } };
  const onScroll = () => updatePinAfterListScroll({ ...refs, now: 1, cancelPinnedScroll: () => cancels++ });
  onScroll(); assert.equal(refs.isBottomPinnedRef.current, true);
  list.scrollTop = 880; onScroll(); assert.equal(refs.isBottomPinnedRef.current, false); assert.equal(cancels, 1);
  list.scrollTop = 890; onScroll(); assert.equal(refs.isBottomPinnedRef.current, true, '바닥 근처로 내려오면 다시 고정');
  list.scrollHeight = 950; list.scrollTop = 850; onScroll(); assert.equal(refs.isBottomPinnedRef.current, true);
});

test('우리가 일으킨 스크롤(보존 기간) 동안에는 위로 움직인 좌표로 바닥 고정을 풀지 않는다', () => {
  const list = { scrollHeight: 1000, clientHeight: 100, scrollTop: 900 };
  const refs = { messageListRef: { current: list }, lastListScrollTopRef: { current: 900 }, isBottomPinnedRef: { current: true },
    preservePinUntilRef: { current: 500 } };
  list.scrollTop = 700;
  updatePinAfterListScroll({ ...refs, now: 499, cancelPinnedScroll: () => assert.fail('보존 중에는 취소하지 않는다') });
  assert.equal(refs.isBottomPinnedRef.current, true);
  assert.equal(refs.lastListScrollTopRef.current, 700, '다음 판단을 위해 위치는 기록한다');
});

test('휠을 위로 굴리거나 손가락을 아래로 끌면 scroll 이벤트 전에 고정을 풀고, 맨 위에서는 풀지 않는다', () => {
  const list = { scrollTop: 0 }; let intents = 0;
  const refs = { messageListRef: { current: list }, isBottomPinnedRef: { current: true } };
  const release = () => releasePinForUpwardScroll({ ...refs, handleUserScrollIntent: () => intents++ });
  release(); assert.equal(refs.isBottomPinnedRef.current, true); assert.equal(intents, 1);
  list.scrollTop = 300; release(); assert.equal(refs.isBottomPinnedRef.current, false);

  assert.deepEqual([
    wheelScrollsListUp({ deltaY: -40, ctrlKey: false }),
    wheelScrollsListUp({ deltaY: 40, ctrlKey: false }),
    wheelScrollsListUp({ deltaY: -40, ctrlKey: true }),
  ], [true, false, false], 'Ctrl+휠은 화면 확대라 목록 스크롤이 아니다');

  assert.equal(touchDragsListUp(100, { touches: [{ clientY: 104 }] }), false, '탭의 미세한 흔들림은 무시한다');
  assert.equal(touchDragsListUp(100, { touches: [{ clientY: 60 }] }), false);
  assert.equal(touchDragsListUp(100, { touches: [{ clientY: 130 }] }), true);
  assert.equal(touchDragsListUp(100, { touches: [] }), false);
});

test('외부투어 스크롤은 이전 목록을 붙잡은 frame/timer를 취소하고 새 목록만 조정한다', () => {
  const env = environment(); const old = { scrollHeight: 600, clientHeight: 100, scrollTop: 0 };
  let stop = followShrinkingPanel({ window: env.window, list: old, durationMs: 300 });
  const oldFrame = [...env.frames.keys()][0]; const oldTimer = [...env.timers.keys()][0];
  const next = { scrollHeight: 800, clientHeight: 100, scrollTop: 0 };
  stop(); stop = followShrinkingPanel({ window: env.window, list: next, durationMs: 300 });
  assert.equal(env.frames.has(oldFrame), false); assert.equal(env.timers.has(oldTimer), false);
  env.flushFrames(); assert.equal(old.scrollTop, 0); assert.equal(next.scrollTop, 700);
  stop(); assert.equal(env.frames.size, 0); assert.equal(env.timers.size, 0);
});

test('열기 포커스 frame은 DOM 세대 교체 시 정리되고 모바일 focusInput=false 정책을 유지한다', () => {
  const env = environment(); let oldFocus = 0; let newFocus = 0;
  const state = { availability: 'online', focusInputOnOpen: false, isOpen: true, isClosing: false, isMobile: false,
    wasOpenRef: { current: true }, inputRef: { current: { focus: () => oldFocus++ } }, triggerRef: { current: { focus() {} } } };
  let stop = scheduleOpenFocus({ window: env.window, ...state });
  const oldFrame = [...env.frames.keys()][0]; state.inputRef.current = { focus: () => newFocus++ };
  stop(); stop = scheduleOpenFocus({ window: env.window, ...state });
  assert.equal(env.frames.has(oldFrame), false); assert.equal(env.frames.size, 1);
  env.flushFrames(); assert.equal(oldFocus, 0); assert.equal(newFocus, 1);
  state.isMobile = true; stop(); stop = scheduleOpenFocus({ window: env.window, ...state });
  assert.equal(env.frames.size, 0, '모바일은 요청한 경우에만 입력창을 잡는다'); stop();
});

test('닫히면 입력창 대신 플로팅 버튼으로 포커스를 돌려준다', () => {
  const env = environment(); const focused = [];
  const state = { availability: 'online', focusInputOnOpen: true, isClosing: false, isMobile: false,
    wasOpenRef: { current: true }, inputRef: { current: { focus: () => focused.push('input') } },
    triggerRef: { current: { focus: () => focused.push('trigger') } } };
  scheduleOpenFocus({ window: env.window, ...state, isOpen: false }); env.flushFrames();
  assert.deepEqual(focused, ['trigger']); assert.equal(state.wasOpenRef.current, false);
  scheduleOpenFocus({ window: env.window, ...state, isOpen: false }); env.flushFrames();
  assert.deepEqual(focused, ['trigger'], '이미 닫혀 있던 패널은 다시 돌려주지 않는다');
});

test('이전 패널의 응답완료 포커스 기록·frame은 새 패널에 전달하지 않고 새 응답의 정상 복원은 유지한다', () => {
  const env = environment(); class FakeNode {}
  let focused = 0; const active = new FakeNode(); const body = new FakeNode();
  const document = { activeElement: active, body, documentElement: new FakeNode() };
  const state = { availability: 'online', isOpen: true, isClosing: false, isLoading: false, panelGeneration: 1,
    panelRef: { current: { contains: element => element === active } }, inputRef: { current: { focus: () => focused++ } },
    wasLoadingRef: { current: true }, focusPanelGenerationRef: { current: 1 }, focusWasInsidePanelDuringLoadingRef: { current: true } };
  const window = { ...env.window, Node: FakeNode };
  let stop = trackResponseFocusRestore({ window, document, ...state });
  assert.equal(env.frames.size, 1); state.panelRef.current = { contains: element => element === active }; state.panelGeneration++;
  document.activeElement = body; stop?.(); stop = trackResponseFocusRestore({ window, document, ...state }); env.flushFrames();
  assert.equal(focused, 0); assert.equal(state.focusWasInsidePanelDuringLoadingRef.current, false);
  state.isLoading = true; document.activeElement = active; stop?.(); stop = trackResponseFocusRestore({ window, document, ...state });
  state.isLoading = false; stop?.(); stop = trackResponseFocusRestore({ window, document, ...state }); env.flushFrames();
  assert.equal(focused, 1); stop?.();
});

test('응답 중 사용자가 패널 밖으로 나갔으면 응답이 끝나도 입력창으로 끌어오지 않는다', () => {
  const env = environment(); class FakeNode {}
  let focused = 0; const inside = new FakeNode(); const outside = new FakeNode();
  const document = { activeElement: inside, body: new FakeNode(), documentElement: new FakeNode() };
  const state = { availability: 'online', isOpen: true, isClosing: false, isLoading: true, panelGeneration: 1,
    panelRef: { current: { contains: element => element === inside } }, inputRef: { current: { focus: () => focused++ } },
    wasLoadingRef: { current: false }, focusPanelGenerationRef: { current: 1 }, focusWasInsidePanelDuringLoadingRef: { current: false } };
  const window = { ...env.window, Node: FakeNode };
  trackResponseFocusRestore({ window, document, ...state });
  assert.equal(state.focusWasInsidePanelDuringLoadingRef.current, true);
  // 패널의 blur 처리가 밖으로 나간 포커스를 기록에서 지운 상태다.
  state.focusWasInsidePanelDuringLoadingRef.current = false; document.activeElement = outside;
  state.isLoading = false; trackResponseFocusRestore({ window, document, ...state }); env.flushFrames();
  assert.equal(focused, 0); assert.equal(env.frames.size, 0);
});

test('도구 복원 신호의 이전 focus frame도 DOM 교체 시 취소하고 새 신호만 새 입력창에 적용한다', () => {
  const env = environment(); let focused = 0;
  const listen = () => listenChatInputRestore({ window: env.window, eventName: 'restore-input', canRestore: true,
    inputRef: { current: { focus: () => focused++ } } });
  let stop = listen(); env.emit('restore-input');
  assert.equal(env.frames.size, 1); stop(); stop = listen(); env.flushFrames();
  assert.equal(focused, 0); env.emit('restore-input'); env.flushFrames(); assert.equal(focused, 1); stop();
  const closed = listenChatInputRestore({ window: env.window, eventName: 'restore-input', canRestore: false,
    inputRef: { current: { focus: () => focused++ } } });
  env.emit('restore-input'); env.flushFrames(); assert.equal(focused, 1, '닫혔거나 오프라인이면 잡지 않는다'); closed();
});

test('바깥 둘러보기 카드 높이는 교체되지 않는 guide DOM만 관측하고 정리하면 관측과 CSS 변수를 걷는다', () => {
  const env = environment(); const observers = []; const guide = {}; const properties = new Map();
  class Observer {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe(target) { this.target = target; } disconnect() { this.closed = true; }
  }
  const root = { style: { setProperty: (name, value) => properties.set(name, value), removeProperty: name => properties.delete(name) } };
  const stop = observeExternalGuideHeight({ window: { ...env.window, ResizeObserver: Observer }, root, guide });
  assert.equal(observers.length, 1); assert.equal(observers[0].target, guide);
  observers[0].callback([{ borderBoxSize: [{ blockSize: 120.2 }], contentRect: { height: 100 } }]);
  assert.equal(properties.get('--guided-tour-external-height'), '121px');
  stop(); assert.equal(observers[0].closed, true); assert.equal(properties.size, 0);

  const once = observeExternalGuideHeight({ window: env.window, root, guide: { getBoundingClientRect: () => ({ height: 80 }) } });
  env.flushFrames(); assert.equal(properties.get('--guided-tour-external-height'), '80px', 'ResizeObserver가 없으면 한 번만 잰다');
  once(); assert.equal(properties.size, 0); assert.equal(env.frames.size, 0);
});
