import { act, browserWindow, mountClient, waitInAct } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadTsxModule } from '../../../support/tsxModule.mjs';

const React = createRequire(import.meta.url)('react');

/**
 * 위젯 셸은 대화창(ChatPanelDialog)을 첫 번들 밖에서 불러온다. 언제 대화창을 마운트하는지(유휴·
 * 버튼 가리키기·열기), 한 번 마운트하면 닫아도 남는지, 불러오기 모듈이 같은 약속을 다시 쓰고 실패하면
 * 다시 시도하는지를 본다. next/dynamic 자리에는 마운트를 기록하는 대역을 둔다.
 */
const noop = () => {};
const THEME = { fabMode: 'default', fabAnim: 'none', chatLayout: 'floating', motion: 'off', mode: 'light', setMode: noop };
let panel = {};
const PANEL = {
  isOpen: false, isClosing: false, closeAnimationEpoch: 0, panelGeneration: 0, focusInputOnOpen: true,
  guidedTour: { status: 'idle' }, guidedTourStep: null, guidedTourInviteVisible: false, guidedTourNavigating: false,
};
const dialogMounts = [];
function DialogProbe(props) {
  const [mountedProps] = React.useState(props);
  React.useEffect(() => { dialogMounts.push(mountedProps); }, [mountedProps]);
  return null;
}
const actions = new Proxy({}, { get: () => noop });
const { ChatWidget } = loadTsxModule('features/chat/ui/ChatWidget.tsx', { stubs: {
  'next/navigation': { usePathname: () => '/about-me' },
  'next/link': { __esModule: true, default: ({ children }) => children },
  'next/dynamic': { __esModule: true, default: () => DialogProbe },
  'features/settings/state/ThemeContext': { useTheme: () => THEME },
  'features/chat/state/ChatContext': {
    useChatPanel: () => ({ ...PANEL, ...panel }),
    useChatRequestStatus: () => ({ isLoading: false, availability: 'online', retryWaitSeconds: 0 }),
    useChatActions: () => actions,
  },
} });

/** 위젯을 마운트한다. 패널 상태를 바꿔 다시 그릴 수 있다. */
async function mountWidget() {
  const handle = {};
  function Host() {
    const [, setTick] = React.useState(0);
    React.useEffect(() => { handle.rerender = () => setTick((tick) => tick + 1); }, []);
    return React.createElement(ChatWidget);
  }
  const view = await mountClient(React.createElement(Host));
  return { ...view, update: (next) => act(() => { panel = { ...panel, ...next }; handle.rerender(); }) };
}

function findTrigger(node) {
  if (node.tagName === 'BUTTON' && String(node.getAttribute('aria-label') ?? '').startsWith('질문하기')) return node;
  for (const child of node.childNodes ?? []) {
    const found = findTrigger(child);
    if (found) return found;
  }
  return null;
}

test('대화창은 페이지 load 뒤 유휴 시간에 미리 마운트하고, 그 전에는 받지 않는다', async () => {
  dialogMounts.length = 0; panel = {};
  browserWindow.requestIdleCallback = (callback) => setTimeout(callback, 0);
  browserWindow.cancelIdleCallback = (handle) => clearTimeout(handle);
  const view = await mountWidget();
  await waitInAct(20);
  assert.equal(dialogMounts.length, 0, 'load 전에는 대화창 코드를 받지 않는다');
  await act(() => browserWindow.dispatchEvent({ type: 'load' }));
  await waitInAct(20);
  assert.equal(dialogMounts.length, 1, 'load 뒤 유휴 시간에 미리 마운트한다');
  await view.unmount();
  delete browserWindow.requestIdleCallback;
  delete browserWindow.cancelIdleCallback;
});

test('유휴 전이라도 플로팅 버튼을 가리키거나 패널이 열리면 대화창을 마운트하고, 닫아도 내리지 않는다', async () => {
  dialogMounts.length = 0; panel = {};
  const hovered = await mountWidget();
  const trigger = findTrigger(hovered.container);
  assert.ok(trigger, '플로팅 버튼이 첫 화면에 있다');
  assert.equal(dialogMounts.length, 0);
  // React는 pointerenter를 루트에서 듣지 않으므로, 버튼에 연결된 처리기를 직접 부른다.
  const reactProps = Object.entries(trigger).find(([key]) => key.startsWith('__reactProps'))?.[1];
  await act(() => reactProps.onPointerEnter({}));
  assert.equal(dialogMounts.length, 1, '가리키는 순간 미리 마운트한다');
  await hovered.unmount();

  dialogMounts.length = 0; panel = {};
  const opened = await mountWidget();
  await opened.update({ isOpen: true, panelGeneration: 1 });
  assert.equal(dialogMounts.length, 1, '열리면 마운트한다');
  assert.equal(dialogMounts[0].isDocked, false);
  await opened.update({ isOpen: false, isClosing: true });
  await opened.update({ isClosing: false });
  await opened.update({ isOpen: true, panelGeneration: 2 });
  assert.equal(dialogMounts.length, 1, '닫았다 다시 열어도 같은 대화창을 쓴다');
  await opened.unmount();
  panel = {};
});

test('대화창 불러오기는 같은 약속을 다시 쓰고, 실패하면 다음 호출에서 다시 시도하며, 마크다운 렌더러도 함께 받는다', async () => {
  let attempts = 0;
  const dialogModule = { ChatPanelDialog: noop, loadMarkdownRenderer: async () => 'markdown' };
  const loader = loadTsxModule('features/chat/ui/chatPanelLoader.ts', { stubs: {
    get 'features/chat/ui/ChatPanelDialog'() {
      attempts += 1;
      if (attempts === 1) throw new Error('청크를 받지 못함');
      return dialogModule;
    },
  } });
  await assert.rejects(loader.loadChatPanelModule(), /청크를 받지 못함/u);
  const first = loader.loadChatPanelModule();
  assert.equal(loader.loadChatPanelModule(), first, '불러오는 동안은 같은 약속을 돌려준다');
  assert.equal((await first).ChatPanelDialog, noop);
  assert.equal(await loader.preloadChatPanelAndMarkdown(), 'markdown');
  assert.equal(attempts, 2, '성공한 뒤에는 다시 받지 않는다');
});
