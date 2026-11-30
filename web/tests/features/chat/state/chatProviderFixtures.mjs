import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as sse from '../../../../src/features/chat/transport/sse.ts';
import {
  createChatTurnLifecycle,
  initialMessages,
  observeChatNavigationArrival,
} from '../../../../src/features/chat/state/chatTurnLifecycle.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const API_URL = new URL('../../../../src/features/chat/transport/api.ts', import.meta.url);
const ENV_URL = new URL('../../../../src/lib/env.ts', import.meta.url);

export const abortError = () => new DOMException('The operation was aborted.', 'AbortError');

/** TS 모듈 하나를 CommonJS로 바꿔 주어진 require·fetch·process로 실행한다. */
function runCommonJs(url, require, fetch, process) {
  const compiled = ts.transpileModule(readFileSync(url, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const loaded = { exports: {} };
  new Function('require', 'module', 'exports', 'fetch', 'process', compiled)(require, loaded, loaded.exports, fetch, process);
  return loaded.exports;
}

/**
 * 실제 `transport/api.ts`를 CommonJS로 바꿔 불러온다. fetch와 공개 API 주소만 주입하고
 * SSE 계약 검사(`./sse`)는 테스트가 import한 같은 모듈을 쓴다. 주소는 실제 `lib/env.ts`가 주입한 env에서 읽는다.
 */
export function loadChatApi(fetch, env = { NEXT_PUBLIC_RAG_API_BASE_URL: 'https://fixture.invalid' }) {
  const localRequire = createRequire(API_URL);
  const envModule = runCommonJs(ENV_URL, localRequire, fetch, { env });
  const require = name => name === './sse' ? sse : name.endsWith('/lib/env') ? envModule : localRequire(name);
  return runCommonJs(API_URL, require, fetch, { env });
}

/**
 * 서버 대역이다. 구간(턴 시작·tool-results)마다 outcomes에서 결말을 하나씩 꺼낸다.
 * outcome: { wait, delta, events, error, calls, answer }. wait는 finish() 또는 중단 신호로 풀린다.
 */
function mockChatApi(state, outcomes) {
  let turnSequence = 0;
  const respond = async (request, signal, onEvent) => {
    state.requests.push(request);
    const outcome = outcomes.shift() ?? {};
    if (outcome.wait) {
      await new Promise(resolve => {
        state.finish = resolve;
        signal.addEventListener('abort', resolve, { once: true });
      });
    }
    if (signal.aborted) throw abortError();
    for (const event of outcome.events ?? []) onEvent(event);
    if (outcome.delta) onEvent({ type: 'delta', text: outcome.delta });
    if (outcome.error) throw typeof outcome.error === 'function' ? outcome.error() : outcome.error;
    const turnId = request.body.turnId ?? `turn-${++turnSequence}`;
    if (outcome.calls) return { type: 'tool_request', turnId, calls: outcome.calls };
    return { type: 'done', turnId, answer: outcome.answer ?? `완료한 답변 ${state.requests.length}` };
  };
  return {
    async createChatSession(signal) {
      if (signal.aborted) throw abortError();
      const index = state.sessions.length + 1;
      const session = { sessionId: index.toString(16).padStart(32, '0'), token: `token-${index}` };
      state.sessions.push(session);
      return session;
    },
    streamChatTurn: (session, body, signal, onEvent) => respond(
      { kind: 'turn', session, message: body.message, body: structuredClone(body) }, signal, onEvent),
    streamChatToolResults: (session, body, signal, onEvent) => respond(
      { kind: 'tool-results', session, body: structuredClone(body) }, signal, onEvent),
    closeChatSession: session => { state.closed.push(session); },
  };
}

const SETTING_KEYS = {
  set_portfolio_theme: ['theme', 'theme'],
  set_portfolio_accent: ['accent', 'accent'],
  set_portfolio_chat_layout: ['layout', 'chatLayout'],
  set_portfolio_chat_font: ['font', 'chatFont'],
  set_portfolio_chat_font_size: ['size', 'chatFontSize'],
  set_portfolio_stream_animation: ['animation', 'streamAnimation'],
};

/**
 * Provider가 쓰는 질문 수명 모듈(chatTurnLifecycle)을 실제로 만들어 질문 수명주기
 * (performTurn·sendMessage·retry·stop·reset·재시도 대기)를 실행한다. React effect·렌더는 없으므로
 * 상태 setter와 ref를 직접 연결하고, 서버 HTTP·DOM·시간만 대체한다. 턴 진행(runChatTurn)과
 * 도구 실행(runBrowserToolCalls)은 모듈이 부르는 실제 구현이다.
 */
export function chatProviderFixture(t, options = {}) {
  const state = {
    messages: options.messages ? [...options.messages] : [], requests: [], sessions: [], closed: [],
    effects: [], viewReads: [], availability: [], diagnostics: [], loadingChanges: [], audience: null,
    loading: false, retryWaitSeconds: 0, finish: null,
    uiSettings: { theme: 'light', accent: 'royalblue', chatLayout: 'floating', chatFont: 'pretendard',
      chatFontSize: 'medium', streamAnimation: 'none' },
    viewState: { page: 'overview', anchor: null, researchTab: null, researchYear: null, researchDetails: null },
    get turns() { return state.requests.filter(request => request.kind === 'turn'); },
  };
  const api = options.api ?? mockChatApi(state, [...(options.outcomes ?? [])]);
  let clock = Date.parse('2026-10-28T00:00:00Z');
  // 도구 runner의 최소 관측 대기를 건너뛰도록 단조 시계는 읽을 때마다 크게 흐른다.
  let monotonicClock = 0;
  const intervals = new Map();
  let intervalId = 0;
  const window = {
    location: { pathname: options.pathname ?? '/about-me' },
    setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
  };
  const refs = {
    inFlightRef: { current: false }, stopRequestedRef: { current: false }, abortRef: { current: null },
    mountedRef: { current: true }, renderQueueRef: { current: null }, retryRef: { current: null },
    retryWaitDeadlineRef: { current: 0 }, requestCooldownDeadlineRef: { current: 0 }, retryWaitTimerRef: { current: null },
    sessionRef: { current: options.session ?? null }, sessionClosedOnPageHideRef: { current: options.sessionClosedOnPageHide === true },
    pendingChatNavigationFocusRef: { current: false },
    toolResultWatchersRef: { current: new Set() }, pendingOpenAfterCloseRef: { current: null },
    isOpenRef: { current: options.isOpen !== false }, isClosingRef: { current: false },
    messagesRef: { get current() { return state.messages; } },
    uiSettingsRef: { get current() { return state.uiSettings; } },
  };
  let sequence = 0;
  const env = {
    api: { createSession: api.createChatSession, streamTurn: api.streamChatTurn, streamToolResults: api.streamChatToolResults },
    closeChatSession: api.closeChatSession,
    createRenderQueue: append => new FixtureRenderQueue(append),
    currentPathname: () => window.location.pathname,
    readPortfolioViewState: pathname => { state.viewReads.push(pathname); return structuredClone(state.viewState); },
    async executePortfolioUiTool(command) {
      if (command.signal?.aborted) throw abortError();
      state.effects.push([command.name, structuredClone(command.input)]);
      if (options.executeUiTool) return options.executeUiTool(command, state);
      const setting = SETTING_KEYS[command.name];
      if (setting) {
        state.uiSettings = { ...state.uiSettings, [setting[1]]: command.input[setting[0]] };
        return { ok: true };
      }
      if (command.name === 'control_portfolio_view') {
        return { ok: true, route: '/about-me/research#research-year-2025', label: '연구 여정 2025년' };
      }
      return { ok: true, status: 'applied' };
    },
    // 도착 판정기만 대역으로 바꾸고, 감시자 등록·해제와 관측 시간 상한은 실제 모듈이 정한다.
    observeNavigationArrival: (route, startedAt, signal) => observeChatNavigationArrival(route, startedAt, signal, {
      window, document: { getElementById: () => null, querySelector: () => null }, basePath: '',
      watchers: refs.toolResultWatchersRef.current, resolveTarget: () => null, isTargetReady: () => true,
      now: () => (monotonicClock += 1_000),
      observe: options.observeToolNavigation ?? (() => ({ completion: Promise.resolve('arrived'), cancel() {} })),
    }),
    chatDockFitsViewport: () => true,
    reportAvailability: value => state.availability.push(value),
    logChatFailureLocally: (stage, error) => state.diagnostics.push([stage, error?.code ?? null]),
    nextId: prefix => `${prefix}-${++sequence}`,
    now: () => clock,
    monotonicNow: () => (monotonicClock += 1_000),
    setInterval(callback) { intervals.set(++intervalId, callback); return intervalId; },
    clearInterval(id) { intervals.delete(id); },
  };
  const lifecycle = createChatTurnLifecycle({
    refs,
    state: {
      setMessages: update => { state.messages = typeof update === 'function' ? update(state.messages) : update; },
      setIsLoading: value => { state.loading = value; state.loadingChanges.push(value); },
      setRetryWaitSeconds: value => { state.retryWaitSeconds = value; },
      setAudience: value => { state.audience = value; options.onAudience?.(value); },
    },
    env,
  });
  // Provider가 렌더마다 넘기는 값(연결 상태·스트리밍 사용 여부)이다.
  let snapshot = { availability: options.availability ?? 'online', streamingEnabled: options.streaming !== false };
  t.after(() => { refs.abortRef.current?.abort(); state.finish?.(); });
  return {
    state, refs, window, api, env, lifecycle,
    initialMessages,
    send: (content, responseMode = 'default') => lifecycle.sendMessage(content, responseMode, snapshot),
    retry: () => lifecycle.retry(snapshot),
    stop: () => lifecycle.stopGenerating(),
    choose: (setting, value) => lifecycle.chooseSetting(setting, value),
    reset: () => lifecycle.resetConversation(),
    closeSession: () => lifecycle.closeSession(),
    /** React가 새 상태로 다시 렌더한 뒤의 콜백처럼, 같은 ref 위에서 그 렌더의 값만 바꾼다. */
    rerender(overrides) { snapshot = { ...snapshot, ...overrides }; },
    advanceTime(ms) {
      clock += ms;
      for (const callback of [...intervals.values()]) callback();
    },
    now: () => clock,
    async untilRequest(count = 1) {
      for (let index = 0; index < 200; index++) {
        if (state.requests.length >= count) return;
        await Promise.resolve();
      }
      assert.fail(`서버 요청 ${count}개까지 도달하지 못했다`);
    },
  };
}

/** 렌더 속도 조절 없이 받은 글을 바로 붙이는 렌더 큐 대역이다. */
class FixtureRenderQueue {
  constructor(append) { this.append = append; this.cancelled = false; }
  enqueue(text) { if (!this.cancelled) this.append(text); }
  cancel() { this.cancelled = true; }
  async drain() {}
}
