import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTsxModule } from '../../support/tsxModule.mjs';

/**
 * 계절 입자 공통 프레임 루프의 동작을 가짜 캔버스·RAF로 확인한다.
 * 그리는 픽셀이 아니라 캔버스 활성화, 프레임 예약·중단, 정리 계약만 본다.
 */
function installBrowser() {
  const listeners = new Map();
  const frames = new Map();
  let nextFrame = 1;
  const observers = [];
  globalThis.window = {
    innerWidth: 800, innerHeight: 600, devicePixelRatio: 1, scrollY: 0,
    addEventListener(type, listener) { listeners.set(type, [...(listeners.get(type) ?? []), listener]); },
    removeEventListener(type, listener) { listeners.set(type, (listeners.get(type) ?? []).filter((item) => item !== listener)); },
  };
  globalThis.requestAnimationFrame = (callback) => { const id = nextFrame++; frames.set(id, callback); return id; };
  globalThis.cancelAnimationFrame = (id) => { frames.delete(id); };
  globalThis.document = { documentElement: {} };
  globalThis.MutationObserver = class {
    constructor(callback) { this.callback = callback; this.connected = false; observers.push(this); }
    observe() { this.connected = true; }
    disconnect() { this.connected = false; }
  };
  let now = 0;
  return {
    listeners,
    observers,
    pendingFrames: () => frames.size,
    /** 예약된 프레임을 하나씩 돌린다(한 프레임 = 50ms). */
    run(count) {
      for (let i = 0; i < count; i += 1) {
        const [id, callback] = frames.entries().next().value ?? [];
        if (!callback) return;
        frames.delete(id);
        now += 50;
        callback(now);
      }
    },
  };
}

function fakeCanvas() {
  const attributes = new Set();
  const draws = [];
  return {
    width: 0, height: 0, draws,
    toggleAttribute(name, on) { if (on) attributes.add(name); else attributes.delete(name); },
    hasAttribute: (name) => attributes.has(name),
    getContext: () => ({
      setTransform() {}, clearRect() {},
      drawImage(...args) { draws.push(this.globalAlpha); void args; },
      globalAlpha: 1,
    }),
  };
}

const particle = (plane) => ({ x: 10, y: 0, size: 0, speed: 100, sway: 0, phase: 0, angle: 0, spin: 0, alpha: 1, visibility: 1, plane, frontShare: 0, moved: 0 });
const TIMING = { startupRampSeconds: () => 0.05, increaseSeconds: 0.05, fadeOutSeconds: 0.1 };

function setup(overrides = {}) {
  const browser = installBrowser();
  const { createParticleFrameLoop, observeWindowSize } = loadTsxModule('features/seasonal/particles/particleFrameLoop');
  const front = fakeCanvas();
  const back = fakeCanvas();
  let count = 0;
  const loop = createParticleFrameLoop(front, back, {
    timing: TIMING,
    measure: () => ({ width: window.innerWidth, height: window.innerHeight }),
    observeSize: observeWindowSize,
    targetCount: (_width, _height, behind) => count * (behind ? 2 : 1),
    spawn: (_width, plane) => particle(plane),
    radius: () => 5,
    buildSprites: () => [{ width: 10, height: 10 }],
    move: (item) => { item.moved += 1; },
    followPageScroll: true,
    ...overrides,
  });
  return { browser, loop, front, back, setCount: (value) => { count = value; } };
}

test('목표 수가 0이면 프레임을 예약하지 않고, 늘리면 앞 캔버스에만 그린다', () => {
  const { browser, loop, front, back, setCount } = setup();
  assert.equal(browser.pendingFrames(), 0);
  setCount(4);
  loop.update(false);
  assert.equal(browser.pendingFrames(), 1);
  browser.run(5);
  assert.equal(front.hasAttribute('data-active'), true);
  assert.equal(back.hasAttribute('data-active'), false);
  assert.equal(front.width, 800);
  assert.ok(front.draws.length > 0);
  assert.equal(back.draws.length, 0);
});

test('카드 뒤로 보내면 앞 입자가 페이드하는 동안 두 캔버스를 같이 쓰고 끝나면 뒤 캔버스만 남는다', () => {
  const { browser, loop, front, back, setCount } = setup();
  setCount(3);
  loop.update(false);
  browser.run(5);
  loop.update(true);
  browser.run(1);
  assert.equal(front.hasAttribute('data-active'), true);
  assert.equal(back.hasAttribute('data-active'), true);
  browser.run(12);
  assert.equal(front.hasAttribute('data-active'), false);
  assert.equal(front.width, 0);
  assert.equal(back.hasAttribute('data-active'), true);
});

test('효과 움직임을 프레임마다 부르고, 목표가 0이 되면 페이드 뒤 프레임을 멈추고 캔버스를 비운다', () => {
  const { browser, loop, front, setCount } = setup({ move: (item) => { item.moved += 1; item.speed = 0; } });
  setCount(2);
  loop.update(false);
  browser.run(4);
  setCount(0);
  loop.update(false);
  browser.run(10);
  assert.equal(browser.pendingFrames(), 0);
  assert.equal(front.hasAttribute('data-active'), false);
  assert.equal(front.width, 0);
});

test('정리하면 남은 프레임·스크롤·창 크기·테마 구독을 모두 해제하고 캔버스를 비운다', () => {
  const { browser, loop, front, setCount } = setup();
  setCount(2);
  loop.update(false);
  browser.run(2);
  assert.equal(browser.listeners.get('scroll').length, 1);
  assert.equal(browser.listeners.get('resize').length, 1);
  loop.destroy();
  assert.equal(browser.pendingFrames(), 0);
  assert.equal(browser.listeners.get('scroll').length, 0);
  assert.equal(browser.listeners.get('resize').length, 0);
  assert.equal(browser.observers.every((observer) => !observer.connected), true);
  assert.equal(front.width, 0);
});

test('견본 범위는 페이지 스크롤을 구독하지 않고, 캔버스가 없으면 루프를 만들지 않는다', () => {
  const { browser } = setup({ followPageScroll: false });
  assert.equal(browser.listeners.get('scroll'), undefined);
  const { createParticleFrameLoop } = loadTsxModule('features/seasonal/particles/particleFrameLoop');
  assert.equal(createParticleFrameLoop(null, fakeCanvas(), {}), null);
});
