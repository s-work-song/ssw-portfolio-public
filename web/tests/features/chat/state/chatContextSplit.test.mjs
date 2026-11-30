import { act, mountClient, waitInAct } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadTsxModule } from '../../../support/tsxModule.mjs';

const React = createRequire(import.meta.url)('react');

/**
 * 실제 ChatProvider를 클라이언트 렌더로 마운트하고, 답변이 스트리밍되는 동안 각 갈래 훅을 읽는
 * 화면이 언제 다시 그려지는지 본다. 서버·라우터·테마·시즌·위젯만 틀로 바꾸고, 질문 수명·렌더 큐·
 * 둘러보기는 실제 모듈을 쓴다.
 */
const noop = () => {};
const THEME = Object.freeze({
  mode: 'light', accent: 'blue', motion: 'on', pageTransition: 'none', chatLayout: 'floating',
  chatFont: 'pretendard', chatFontSize: 'medium',
  setMode: noop, setAccent: noop, setChatLayout: noop, setChatFont: noop, setChatFontSize: noop, resetTheme: noop,
});
const ROUTER = Object.freeze({ push: noop, replace: noop, prefetch: noop, back: noop });
const AVAILABILITY = Object.freeze({ availability: 'online', refreshAvailability: async () => {}, reportAvailability: noop });

/** 서버 대역이다. 턴을 열어 두고 테스트가 delta를 하나씩 흘린 뒤 끝낸다. */
const server = { emit: null, finish: null };
const chatApi = {
  createChatSession: async () => ({ sessionId: '0'.repeat(32), token: 'token' }),
  streamChatTurn: (session, body, signal, onEvent) => new Promise((resolve) => {
    server.emit = (text) => onEvent({ type: 'delta', text });
    server.finish = () => resolve({ type: 'done', turnId: 'turn-1', answer: '끝난 답변' });
  }),
  streamChatToolResults: async () => ({ type: 'done', turnId: 'turn-1', answer: '' }),
  closeChatSession: noop,
};

const chatContext = loadTsxModule('features/chat/state/ChatContext.tsx');
const sharedStubs = {
  'features/chat/state/ChatContext': chatContext,
  '@/features/chat': chatContext,
  'next/link': { __esModule: true, default: ({ href, children, ...rest }) => React.createElement('a', { href, ...rest }, children) },
};
const { ChatProvider } = loadTsxModule('features/chat/state/ChatProvider.tsx', { stubs: {
  ...sharedStubs,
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
} });
const { AskAiButton } = loadTsxModule('features/chat/ui/AskAiButton.tsx', { stubs: sharedStubs });
const { default: ResearchLink } = loadTsxModule('features/research/ui/ResearchLink.tsx', { stubs: sharedStubs });

/** 각 갈래 훅이 렌더마다 돌려준 값을 모은다. */
const seen = { actions: [], conversation: [], requestStatus: [], settings: [], panel: [] };
const probe = (name, useValue) => function Probe() {
  seen[name].push(useValue());
  return null;
};
const ActionsProbe = probe('actions', chatContext.useChatActions);
const ConversationProbe = probe('conversation', chatContext.useChatConversation);
const RequestStatusProbe = probe('requestStatus', chatContext.useChatRequestStatus);
const SettingsProbe = probe('settings', chatContext.useChatSettings);
const PanelProbe = probe('panel', chatContext.useChatPanel);

/** Profiler로 감싼 화면이 커밋된(다시 그려진) 때를 이름별로 모은다. */
const commits = [];
const profiled = (id, element) => React.createElement(React.Profiler, { id, onRender: () => commits.push(id) }, element);
const commitsOf = (id) => commits.filter((name) => name === id);
const last = (name) => seen[name].at(-1);

test('답변이 스트리밍되는 동안 명령·질문 버튼·연구 링크는 대화 갱신으로 다시 그려지지 않는다', async () => {
  const view = await mountClient(React.createElement(ChatProvider, null,
    React.createElement(ActionsProbe),
    React.createElement(ConversationProbe),
    React.createElement(RequestStatusProbe),
    React.createElement(SettingsProbe),
    React.createElement(PanelProbe),
    profiled('ask', React.createElement(AskAiButton, { question: '연구를 설명해 줘' })),
    profiled('link', React.createElement(ResearchLink, { href: '/about-me/research' }, '연구')),
  ));
  const actions = last('actions');
  const functions = Object.entries(actions);
  const settings = last('settings');

  // 질문을 보내면 턴이 시작돼 요청 상태(답변 대기)가 한 번 바뀐다.
  let sending;
  await act(() => { sending = actions.sendMessage('연구를 설명해 줘'); });
  assert.equal(last('requestStatus').isLoading, true);

  // 여기부터는 delta만 온다. 대화는 여러 번 바뀌지만 명령·요청 상태·설정·패널은 그대로다.
  const conversationsBefore = seen.conversation.length;
  const requestStatus = last('requestStatus');
  const panel = last('panel');
  commits.length = 0;
  for (const text of ['첫 문장을 이어서 ', '조금 더 길게 쓰는 ', '스트리밍 글자입니다.']) {
    await act(() => server.emit(text));
    await waitInAct(200);
  }
  const streamed = seen.conversation.slice(conversationsBefore);
  assert.ok(streamed.length >= 2, '스트리밍 중 대화가 여러 번 갱신된다');
  assert.match(last('conversation').messages.at(-1).content, /스트리밍 글자/u);

  assert.ok(seen.actions.every((value) => value === actions), '명령 묶음의 참조는 대화 갱신 뒤에도 같다');
  for (const [name, fn] of functions) assert.equal(last('actions')[name], fn, `${name}의 참조가 같다`);
  assert.equal(last('requestStatus'), requestStatus, '요청 상태는 delta로 바뀌지 않는다');
  assert.equal(last('settings'), settings, '채팅 설정은 대화 갱신으로 바뀌지 않는다');
  assert.equal(last('panel'), panel, '패널 상태는 대화 갱신으로 바뀌지 않는다');
  assert.deepEqual(commitsOf('ask'), [], '질문 버튼은 delta마다 다시 그려지지 않는다');
  assert.deepEqual(commitsOf('link'), [], '명령만 쓰는 연구 링크는 다시 그려지지 않는다');

  // 턴이 끝나면 요청 상태가 풀리고 질문 버튼만 다시 그려진다. 명령은 여전히 같다.
  await act(async () => { server.finish(); await sending; });
  assert.equal(last('requestStatus').isLoading, false);
  assert.ok(commitsOf('ask').length > 0, '답변 대기가 풀리면 질문 버튼이 다시 그려진다');
  assert.deepEqual(commitsOf('link'), []);
  assert.ok(seen.actions.every((value) => value === actions));

  await view.unmount();
});

test('처음 렌더에서 받은 명령도 불릴 때는 가장 최근 상태로 동작한다', async () => {
  const view = await mountClient(React.createElement(ChatProvider, null,
    React.createElement(ActionsProbe),
    React.createElement(ConversationProbe),
    React.createElement(SettingsProbe),
  ));
  const actions = last('actions');
  // 스트리밍을 끈 뒤, 끄기 전에 받아 둔 sendMessage로 보낸다. 명령이 그 렌더의 설정을 붙잡고
  // 있었다면 delta를 그렸겠지만, 지금 설정(스트리밍 끔)을 따라 답변이 끝날 때까지 비워 둔다.
  await act(() => actions.setStreamingEnabled(false));
  assert.equal(last('settings').streamingEnabled, false);
  let sending;
  await act(() => { sending = actions.sendMessage('스트리밍 없이 답해 줘'); });
  await act(() => server.emit('보이면 안 되는 글자'));
  await waitInAct(200);
  assert.equal(last('conversation').messages.at(-1).content, '', '스트리밍을 끈 지금 설정을 따른다');
  await act(async () => { server.finish(); await sending; });
  assert.equal(last('conversation').messages.at(-1).content, '끝난 답변');
  assert.equal(last('actions'), actions);
  await view.unmount();
});
