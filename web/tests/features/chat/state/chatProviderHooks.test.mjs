import { act, browserDocument, browserWindow, mountClient, waitInAct } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadTsxModule } from '../../../support/tsxModule.mjs';

const React = createRequire(import.meta.url)('react');

/**
 * Provider를 이루는 훅들(저장 설정·패널 수명·질문 수명)을 실제 클라이언트 렌더로 돌린다.
 * 서버·라우터·테마·시즌·위젯만 틀로 바꾸고, 수명 모듈과 저장소 처리는 실제 코드를 쓴다.
 */
const noop = () => {};
const THEME = Object.freeze({
  mode: 'light', accent: 'blue', motion: 'on', pageTransition: 'none', chatLayout: 'floating',
  chatFont: 'pretendard', chatFontSize: 'medium',
  setMode: noop, setAccent: noop, setChatLayout: noop, setChatFont: noop, setChatFontSize: noop, resetTheme: noop,
});
const ROUTER = Object.freeze({ push: noop, replace: noop, prefetch: noop, back: noop });
const AVAILABILITY = Object.freeze({ availability: 'online', refreshAvailability: async () => {}, reportAvailability: noop });

const server = { signals: [], sessions: [], closed: [] };
const chatApi = {
  createChatSession: async () => {
    const session = { sessionId: String(server.sessions.length + 1).padStart(32, '0'), token: 'token' };
    server.sessions.push(session);
    return session;
  },
  // 턴을 열어 둔 채 중단 신호만 기록한다. 중단되면 실제 fetch처럼 AbortError로 끝난다.
  streamChatTurn: (session, body, signal) => new Promise((_, reject) => {
    server.signals.push(signal);
    signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
  }),
  streamChatToolResults: async () => ({ type: 'done', turnId: 'turn-1', answer: '' }),
  closeChatSession: (session) => { server.closed.push(session); },
};

const stubs = {
  'next/navigation': { usePathname: () => '/', useRouter: () => ROUTER },
  'features/settings/state/ThemeContext': { useTheme: () => THEME, useIsomorphicLayoutEffect: React.useLayoutEffect },
  'features/seasonal/SeasonController': new Proxy({}, { get: () => noop }),
  'features/seasonal/useSeasonSettings': {
    useActiveSeason: () => 'none', useSeasonThemePreference: () => 'auto', useSeasonSnow: () => false,
    useSeasonWeather: () => false, useSeasonSnowAmount: () => 'normal', useSeasonSnowBehindCards: () => false,
  },
  'features/bgm/bgmPlayer': { resetBgmPreferences: noop },
  'features/chat/transport/api': chatApi,
  'features/chat/transport/useChatAvailability': { useChatAvailability: () => AVAILABILITY },
  'features/chat/ui/ChatWidget': { ChatWidget: () => null },
  'features/chat/ui/chatPanelLoader': { preloadChatPanelAndMarkdown: () => Promise.resolve() },
};
const chatContext = loadTsxModule('features/chat/state/ChatContext.tsx');
const { ChatProvider } = loadTsxModule('features/chat/state/ChatProvider.tsx', {
  stubs: { ...stubs, 'features/chat/state/ChatContext': chatContext },
});
const { usePersistedChoice } = loadTsxModule('features/chat/state/usePersistedChoice.ts', { stubs });

const seen = [];
function Probe() {
  seen.push({
    actions: chatContext.useChatActions(), settings: chatContext.useChatSettings(),
    panel: chatContext.useChatPanel(), status: chatContext.useChatRequestStatus(),
  });
  return null;
}
const latest = () => seen.at(-1);

test('usePersistedChoice는 허용된 저장값만 복원하고, 깨진 값은 기본값으로 덮어쓰며, 허용 밖 값은 받지 않는다', async () => {
  const storage = browserWindow.localStorage;
  const values = [];
  const setters = [];
  const allowed = ['a', 'b'];
  function Choice() {
    const [value, choose] = usePersistedChoice('fixture-choice', allowed, 'a');
    values.push(value);
    setters.push(choose);
    return null;
  }

  storage.setItem('fixture-choice', 'b');
  let view = await mountClient(React.createElement(Choice));
  assert.equal(values.at(-1), 'b', '허용된 저장값을 복원한다');
  await view.unmount();

  storage.setItem('fixture-choice', 'zzz');
  values.length = 0; setters.length = 0;
  view = await mountClient(React.createElement(Choice));
  assert.equal(values.at(-1), 'a');
  assert.equal(storage.getItem('fixture-choice'), 'a', '허용 밖 저장값은 기본값으로 덮어쓴다');

  await act(() => setters.at(-1)('zzz'));
  assert.equal(values.at(-1), 'a', '허용 밖 값은 무시한다');
  await act(() => setters.at(-1)('b'));
  assert.equal(values.at(-1), 'b');
  assert.equal(storage.getItem('fixture-choice'), 'b');
  assert.ok(setters.every((setter) => setter === setters[0]), 'setter 참조는 렌더 사이에 같다');
  await view.unmount();
  storage.clear();
});

test('Provider는 저장된 채팅 설정을 복원해 설정 컨텍스트와 문서 루트 data 속성에 싣는다', async () => {
  const storage = browserWindow.localStorage;
  storage.setItem('portfolio-chat-streaming', 'false');
  storage.setItem('portfolio-chat-animation', 'slide');
  storage.setItem('portfolio-chat-stream-animation', 'nonsense');
  seen.length = 0;
  const view = await mountClient(React.createElement(ChatProvider, null, React.createElement(Probe)));
  const { settings } = latest();
  assert.equal(settings.streamingEnabled, false);
  assert.equal(settings.chatAnimation, 'slide');
  assert.equal(settings.effectiveChatAnimation, 'slide');
  assert.equal(storage.getItem('portfolio-chat-stream-animation'), 'word-fade', '깨진 값은 기본값으로 고친다');
  const dataset = browserDocument.documentElement.dataset;
  assert.equal(Object.values(dataset).includes('slide'), true, '패널 연출을 data 속성으로 내보낸다');

  // 설정 초기화는 세 채팅 설정을 모두 기본값으로 되돌리고 저장소에도 남긴다.
  await act(() => latest().actions.resetAllSettings());
  assert.equal(latest().settings.streamingEnabled, true);
  assert.equal(latest().settings.chatAnimation, 'jelly');
  assert.equal(storage.getItem('portfolio-chat-streaming'), 'true');
  await view.unmount();
  storage.clear();
});

test('Provider 패널 수명: 닫히는 중 명시 열기는 닫힘이 끝난 뒤 새 패널 세대로 한 번 다시 연다', async () => {
  browserWindow.localStorage.setItem('portfolio-chat-animation', 'slide');
  seen.length = 0;
  const view = await mountClient(React.createElement(ChatProvider, null, React.createElement(Probe)));
  const { actions } = latest();
  await act(() => actions.open());
  const opened = latest().panel;
  assert.equal(opened.isOpen, true);

  await act(() => actions.close());
  assert.equal(latest().panel.isClosing, true);
  const closingEpoch = latest().panel.closeAnimationEpoch;
  await act(() => actions.open({ reopenAfterClose: true }));
  assert.equal(latest().panel.isClosing, true, '닫힘 연출 중에는 바로 열지 않는다');

  // 이전 닫힘 세대의 늦은 마무리는 아무 일도 하지 않는다.
  await act(() => actions.completeCloseAnimation(closingEpoch - 1));
  assert.equal(latest().panel.isClosing, true);
  await waitInAct(300);
  assert.equal(latest().panel.isOpen, true);
  assert.equal(latest().panel.isClosing, false);
  assert.equal(latest().panel.panelGeneration, opened.panelGeneration + 1, '다시 열면 패널 DOM 세대가 바뀐다');
  await view.unmount();
  browserWindow.localStorage.clear();
});

test('Provider가 내려가면 진행 중인 요청을 멈추고 서버 채팅을 닫는다', async () => {
  seen.length = 0;
  const view = await mountClient(React.createElement(ChatProvider, null, React.createElement(Probe)));
  await act(() => { void latest().actions.sendMessage('질문'); });
  await waitInAct(20);
  assert.equal(latest().status.isLoading, true);
  const signal = server.signals.at(-1);
  assert.equal(signal.aborted, false);
  await view.unmount();
  assert.equal(signal.aborted, true, '언마운트 때 요청을 중단한다');
  assert.deepEqual(server.closed, [server.sessions.at(-1)], '언마운트 때 서버 채팅을 닫는다');
});
