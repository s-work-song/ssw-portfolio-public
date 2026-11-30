import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTsxModule } from '../../support/tsxModule.mjs';
import { bgmTracksFor, DEFAULT_BGM_VERSION, normalizeBgmVolume } from '../../../src/features/bgm/bgmPlaylist.ts';

/**
 * 사이트 BGM 재생기(덱 두 개·Web Audio 크로스페이드·덕킹·저장소 상태)를 가짜 Audio·AudioContext로 돌려 본다.
 * 재생기는 모듈 하나가 상태를 쥐는 싱글턴이라 테스트마다 모듈을 새로 불러온다.
 */
const SEASON_CHANGE_EVENT = 'ssw:season-change';
const SEASON = 'christmas';

class FakeEventTarget {
  listeners = [];
  addEventListener(type, listener, options) {
    this.listeners.push({ type, listener, once: typeof options === 'object' && options?.once });
  }
  removeEventListener(type, listener) {
    this.listeners = this.listeners.filter((item) => item.type !== type || item.listener !== listener);
  }
  emit(type, target = this) {
    for (const item of [...this.listeners]) {
      if (item.type !== type) continue;
      if (item.once) this.removeEventListener(type, item.listener);
      item.listener({ type, target });
    }
  }
}

class FakeMedia extends FakeEventTarget {
  paused = true;
  ended = false;
  muted = false;
  volume = 1;
  currentTime = 0;
  duration = NaN;
  playCalls = 0;
  #src = '';
  get src() { return this.#src; }
  /** 새 주소를 실으면 실제 미디어처럼 길이를 모르는 상태로 돌아간다. */
  set src(value) { this.#src = value; this.duration = NaN; this.currentTime = 0; }
  play() { this.playCalls += 1; this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
}

/** Web Audio 값 하나다. 마지막으로 향한 목표값을 남긴다. */
class FakeParam {
  constructor(value) { this.value = value; this.target = value; }
  cancelScheduledValues() {}
  setValueAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.target = value; }
  setTargetAtTime(value) { this.target = value; }
}

function install({ webAudio = true, storage = {} } = {}) {
  const timers = [];
  const values = new Map(Object.entries(storage));
  const audios = [];
  const gains = [];
  const otherMedia = [];
  const html = { dataset: { season: SEASON } };
  const document = Object.assign(new FakeEventTarget(), {
    documentElement: html,
    querySelectorAll: () => otherMedia,
  });
  const schedule = (callback, ms, repeat) => {
    const timer = { callback, ms, repeat, done: false };
    timers.push(timer);
    return timers.length;
  };
  const clear = (id) => { if (timers[id - 1]) timers[id - 1].done = true; };
  class AudioContext {
    currentTime = 0;
    destination = {};
    createGain() { const gain = { gain: new FakeParam(1), connect: (next) => next }; gains.push(gain); return gain; }
    createMediaElementSource() { return { connect: (next) => next }; }
    resume() { return Promise.resolve(); }
  }
  const window = Object.assign(new FakeEventTarget(), {
    localStorage: {
      getItem: (key) => (values.has(key) ? values.get(key) : null),
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    },
    setTimeout: (callback, ms) => schedule(callback, ms, false),
    clearTimeout: clear,
    setInterval: (callback, ms) => schedule(callback, ms, true),
    clearInterval: clear,
    ...(webAudio ? { AudioContext } : {}),
  });
  Object.assign(globalThis, {
    window,
    document,
    HTMLMediaElement: FakeMedia,
    Audio: class extends FakeMedia { constructor() { super(); audios.push(this); } },
  });
  const player = loadTsxModule('features/bgm/bgmPlayer.ts', {
    stubs: { 'features/seasonal/SeasonController': { SEASON_CHANGE_EVENT } },
  });
  return {
    player,
    values,
    audios,
    gains,
    html,
    document,
    window,
    otherMedia,
    /** 걸린 setTimeout(페이드 뒤 멈춤·덕킹 복귀)을 모두 실행한다. 반복 타이머는 한 번씩 돈다. */
    runTimers() {
      for (const timer of [...timers]) {
        if (timer.done) continue;
        if (!timer.repeat) timer.done = true;
        timer.callback();
      }
    },
  };
}

function cleanup(t) {
  t.after(() => {
    for (const key of ['window', 'document', 'HTMLMediaElement', 'Audio']) delete globalThis[key];
  });
}

const tracks = (version = DEFAULT_BGM_VERSION) => bgmTracksFor(SEASON, version);
/** 두 덱 중 지금 소리를 내는(마지막으로 1로 키운) 덱의 오디오다. */
const audible = (env) => env.audios.find((_, index) => env.gains[index + 1]?.gain.target === 1);

test('처음 구독하면 저장한 음량·판과 지금 시즌을 읽고, 재생 여부는 저장하지 않아 멈춘 채로 시작한다', (t) => {
  cleanup(t);
  const env = install({ storage: { 'ssw-bgm-volume': '0.3', 'ssw-bgm-version': 'musicbox' } });
  const states = [];
  env.player.subscribeBgm(() => states.push(env.player.getBgmSnapshot()));
  assert.deepEqual(env.player.getBgmSnapshot(), { status: 'idle', trackId: null, volume: 0.3, version: 'musicbox', season: SEASON });
  assert.equal(env.audios.length, 0, '첫 누름 전에는 오디오를 만들지 않는다');
  // 깨진 저장값은 기본값으로 접는다.
  const broken = install({ storage: { 'ssw-bgm-volume': 'loud', 'ssw-bgm-version': 'all' } });
  assert.equal(broken.player.getBgmSnapshot().volume, normalizeBgmVolume(null));
  assert.equal(broken.player.getBgmSnapshot().version, DEFAULT_BGM_VERSION);
  assert.deepEqual(states, []);
});

test('재생하면 첫 곡을 한 덱에 싣고 페이드 인하며, 다음 곡은 다른 덱으로 크로스페이드하고 끝에서 처음으로 돈다', (t) => {
  cleanup(t);
  const env = install({ storage: { 'ssw-bgm-volume': '0.4' } });
  const { player } = env;
  player.play();
  const [first, second] = env.audios;
  const [master] = env.gains;
  assert.equal(player.getBgmSnapshot().status, 'playing');
  assert.equal(player.getBgmSnapshot().trackId, tracks()[0].id);
  assert.equal(master.gain.value, 0.4, '전체 음량은 주 이득 노드 하나에 건다');
  assert.equal(first.crossOrigin, 'anonymous');
  assert.equal(first.src, tracks()[0].src, '다른 출처 전체 주소는 앞 경로를 붙이지 않는다');
  assert.equal(first.paused, false);
  assert.equal(audible(env), first);

  player.next();
  assert.equal(player.getBgmSnapshot().trackId, tracks()[1].id);
  assert.equal(second.src, tracks()[1].src);
  assert.equal(second.paused, false);
  assert.equal(env.gains[1].gain.target, 0, '앞 곡은 줄이고');
  assert.equal(env.gains[2].gain.target, 1, '다음 곡은 키운다');
  env.runTimers();
  assert.equal(first.paused, true, '페이드가 끝나면 앞 덱을 멈춘다');

  for (let index = 2; index < tracks().length; index += 1) player.next();
  player.next();
  assert.equal(player.getBgmSnapshot().trackId, tracks()[0].id, '마지막 곡 다음은 첫 곡이다');
});

test('곡 끝 3초 전이 되면 한 번만 다음 곡을 겹치고, 멈춘 동안의 다음 곡은 고르기만 한다', (t) => {
  cleanup(t);
  const env = install();
  const { player } = env;
  player.play();
  const [first] = env.audios;
  first.duration = 100;
  first.currentTime = 50;
  first.emit('timeupdate');
  assert.equal(player.getBgmSnapshot().trackId, tracks()[0].id);
  first.currentTime = 97.5;
  first.emit('timeupdate');
  assert.equal(player.getBgmSnapshot().trackId, tracks()[1].id);
  first.emit('timeupdate');
  assert.equal(player.getBgmSnapshot().trackId, tracks()[1].id, '지난 덱의 시간 갱신으로 또 넘기지 않는다');

  player.pause();
  assert.equal(player.getBgmSnapshot().status, 'paused');
  const playsBefore = env.audios.map((audio) => audio.playCalls);
  player.next();
  assert.equal(player.getBgmSnapshot().trackId, tracks()[2].id);
  assert.deepEqual(env.audios.map((audio) => audio.playCalls), playsBefore, '멈춘 동안에는 소리를 내지 않는다');
  player.togglePlay();
  assert.equal(player.getBgmSnapshot().status, 'playing');
  assert.equal(audible(env).src, tracks()[2].src);
});

test('판을 바꾸면 재생 중엔 같은 비율 자리에서 짧게 겹치고, 멈춘 동안엔 다음 재생 때 그 자리에서 이어 간다', (t) => {
  cleanup(t);
  const env = install();
  const { player } = env;
  player.play();
  const [first, second] = env.audios;
  first.duration = 200;
  first.currentTime = 50;
  player.setVersion('musicbox');
  assert.equal(env.values.get('ssw-bgm-version'), 'musicbox');
  assert.equal(player.getBgmSnapshot().trackId, tracks('musicbox')[0].id);
  assert.equal(second.src, tracks('musicbox')[0].src);
  // 길이를 알게 되면 같은 비율(25%) 자리로 옮긴다.
  second.duration = 180;
  second.emit('loadedmetadata');
  assert.equal(second.currentTime, 45);

  second.currentTime = 90;
  player.pause();
  player.setVersion('instrument');
  assert.equal(player.getBgmSnapshot().status, 'paused');
  assert.equal(player.getBgmSnapshot().trackId, tracks()[0].id);
  player.play();
  const resumed = audible(env);
  assert.equal(resumed.src, tracks()[0].src);
  resumed.duration = 200;
  resumed.emit('loadedmetadata');
  assert.equal(resumed.currentTime, 100, '멈춘 자리(50%)에서 이어 간다');
  player.setVersion('instrument');
  assert.equal(player.getBgmSnapshot().trackId, tracks()[0].id, '같은 판을 다시 고르면 아무것도 하지 않는다');
});

test('음량은 0~1로 접어 저장하고, Web Audio가 없으면 덱마다 audio.volume으로 대신한다', (t) => {
  cleanup(t);
  const env = install();
  env.player.play();
  env.player.setVolume(1.7);
  assert.equal(env.values.get('ssw-bgm-volume'), '1');
  assert.equal(env.gains[0].gain.target, 1);
  assert.equal(env.player.getBgmSnapshot().volume, 1);

  const fallback = install({ webAudio: false, storage: { 'ssw-bgm-volume': '0.8' } });
  fallback.player.play();
  const [deck] = fallback.audios;
  assert.equal(fallback.gains.length, 0);
  for (let step = 0; step < 40; step += 1) fallback.runTimers();
  fallback.player.setVolume(0.5);
  assert.equal(fallback.values.get('ssw-bgm-volume'), '0.5');
  assert.ok(deck.volume > 0 && deck.volume <= 0.5, `줄인 음량이 바로 덱에 반영된다: ${deck.volume}`);
});

test('다른 소리가 나면 줄였다 멈추고, 그 소리가 모두 멈춘 뒤 다시 올린다', (t) => {
  cleanup(t);
  const env = install();
  const { player, document } = env;
  player.play();
  const [deck] = env.audios;
  const preview = new FakeMedia();
  preview.paused = false;
  env.otherMedia.push(preview);
  document.emit('play', preview);
  assert.equal(player.getBgmSnapshot().status, 'ducked');
  assert.equal(env.gains[1].gain.target, 0);
  env.runTimers();
  assert.equal(deck.paused, true);

  // 음소거된 미디어나 아직 소리 나는 다른 미디어가 있으면 돌아오지 않는다.
  const video = new FakeMedia();
  video.paused = false;
  env.otherMedia.push(video);
  preview.pause();
  document.emit('pause', preview);
  env.runTimers();
  assert.equal(player.getBgmSnapshot().status, 'ducked');

  video.pause();
  document.emit('pause', video);
  env.runTimers();
  assert.equal(player.getBgmSnapshot().status, 'playing');
  assert.equal(deck.paused, false);
  assert.equal(env.gains[1].gain.target, 1);

  // 재생기 바깥 이벤트라도 음소거된 미디어는 덕킹하지 않는다.
  const muted = new FakeMedia();
  muted.paused = false;
  muted.muted = true;
  document.emit('play', muted);
  assert.equal(player.getBgmSnapshot().status, 'playing');
});

test('줄어 있는 동안 판을 바꾸면 돌아올 때 새 판을 같은 자리에서 튼다', (t) => {
  cleanup(t);
  const env = install();
  const { player, document } = env;
  player.play();
  const [deck] = env.audios;
  deck.duration = 100;
  deck.currentTime = 40;
  const preview = new FakeMedia();
  preview.paused = false;
  document.emit('play', preview);
  player.setVersion('musicbox');
  assert.equal(player.getBgmSnapshot().status, 'ducked');
  preview.pause();
  document.emit('pause', preview);
  env.runTimers();
  assert.equal(player.getBgmSnapshot().status, 'playing');
  assert.equal(deck.src, tracks('musicbox')[0].src);
  deck.duration = 120;
  deck.emit('loadedmetadata');
  assert.equal(deck.currentTime, 48);
});

test('곡이 없는 시즌으로 바뀌면 조용히 멈추고, 설정 초기화는 저장한 음량·판만 지운다', (t) => {
  cleanup(t);
  const env = install({ storage: { 'ssw-bgm-volume': '0.2', 'ssw-bgm-version': 'musicbox' } });
  const { player, html, window } = env;
  player.play();
  html.dataset.season = 'none';
  window.emit(SEASON_CHANGE_EVENT);
  assert.deepEqual([player.getBgmSnapshot().status, player.getBgmSnapshot().trackId], ['idle', null]);
  assert.equal(player.getBgmSnapshot().season, 'none');
  player.play();
  assert.equal(player.getBgmSnapshot().status, 'idle', '곡이 없으면 눌러도 틀지 않는다');

  player.resetBgmPreferences();
  assert.equal(env.values.has('ssw-bgm-volume'), false);
  assert.equal(env.values.has('ssw-bgm-version'), false);
  assert.equal(player.getBgmSnapshot().volume, normalizeBgmVolume(null));
  assert.equal(player.getBgmSnapshot().version, DEFAULT_BGM_VERSION);
});
