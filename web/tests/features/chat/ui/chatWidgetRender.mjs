import { createRequire } from 'node:module';
import { loadTsxModule } from '../../../support/tsxModule.mjs';

const require = createRequire(import.meta.url);
const React = require('react');
const runtime = require('react/jsx-runtime');
const { renderToStaticMarkup } = require('react-dom/server');

/** 렌더 중 만들어진 요소(type·props·key)를 모은다. 이벤트 핸들러와 key를 실제 값으로 확인할 수 있다. */
let recorded = null;
const record = (create) => (type, props, key) => {
  recorded?.push({ type, props, key });
  return create(type, props, key);
};
const recordingRuntime = { ...runtime, jsx: record(runtime.jsx), jsxs: record(runtime.jsxs) };

const THEME = { fabMode: 'default', fabAnim: 'none', chatLayout: 'floating', chatDockWidth: 420, motion: 'off', mode: 'light',
  setMode() {}, setChatDockWidth() {} };
const CHAT = {
  isOpen: true, isClosing: false, panelGeneration: 1, isLoading: false, availability: 'online', retryWaitSeconds: 0,
  messages: [{ id: 'chat-greeting', role: 'assistant', content: '안녕하세요', kind: 'greeting' }],
  audience: null, streamingEnabled: true, effectiveChatAnimation: 'none', effectiveStreamAnimation: 'none',
  guidedTour: { status: 'idle' }, guidedTourStep: null, guidedTourInviteVisible: false, guidedTourNavigating: false,
  focusInputOnOpen: true, uiSettings: {},
};

let context = { chat: CHAT, theme: THEME };
const stubs = {
  'react/jsx-runtime': recordingRuntime,
  'next/navigation': { usePathname: () => '/about-me' },
  'features/settings/state/ThemeContext': {
    useTheme: () => context.theme, useChatDockWidth: () => context.theme, CHAT_DOCK_DEFAULT_WIDTH: 420, CHAT_DOCK_MAX_WIDTH: 720, CHAT_DOCK_MIN_WIDTH: 320,
  },
  // 위젯이 읽는 갈래 훅(명령·대화·요청 상태·설정·패널)은 모두 같은 채팅 값을 읽는다.
  // 테스트가 넘기지 않은 콜백은 아무 일도 하지 않는 함수로 둔다.
  'features/chat/state/ChatContext': Object.fromEntries(
    ['useChatActions', 'useChatConversation', 'useChatRequestStatus', 'useChatSettings', 'useChatPanel'].map((hook) => [hook,
      () => new Proxy(context.chat, { get: (target, key) => (key in target ? target[key] : () => undefined) })]),
  ),
};
// 위젯 셸은 대화창을 지연 로딩한다(next/dynamic). 서버 렌더 한 번으로 대화창까지 보도록 같은 틀로
// 불러 둔 실제 ChatPanelDialog를 그 자리에 바로 넘긴다.
const { ChatPanelDialog } = loadTsxModule('features/chat/ui/ChatPanelDialog.tsx', { stubs });
const { ChatWidget } = loadTsxModule('features/chat/ui/ChatWidget.tsx', { stubs: {
  ...stubs,
  'next/dynamic': { __esModule: true, default: () => ChatPanelDialog },
} });

/**
 * 실제 ChatWidget을 서버 렌더로 한 번 그린다. 채팅 컨텍스트·테마·경로만 주어진 값으로 바꾼다.
 * effect는 돌지 않으므로 첫 렌더의 화면과 그때 연결된 핸들러만 본다.
 */
export function renderChatWidget(chat = {}, theme = {}) {
  context = { chat: { ...CHAT, ...chat }, theme: { ...THEME, ...theme } };
  recorded = [];
  try {
    const html = renderToStaticMarkup(React.createElement(ChatWidget));
    const elements = recorded;
    return {
      html,
      elements,
      /** 조건에 맞는 첫 요소(type·props·key)다. */
      find: (predicate) => elements.find(predicate),
    };
  } finally {
    recorded = null;
  }
}
