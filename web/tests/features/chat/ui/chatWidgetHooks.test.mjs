import { act, browserDocument, mountClient, waitInAct } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadTsxModule } from '../../../support/tsxModule.mjs';

const React = createRequire(import.meta.url)('react');

/**
 * 위젯에서 떼어 낸 훅(빠른 메뉴·바닥 고정 스크롤·고정 패널 너비 조절·젤리 수명)을 실제 클라이언트
 * 렌더로 돌린다. 가짜 DOM에는 레이아웃이 없으므로 목록의 높이·스크롤 위치는 테스트가 정한다.
 */
const dock = { chatDockWidth: 420, setChatDockWidth(width) { dock.chatDockWidth = width; dock.calls.push(width); }, calls: [] };
const themeStub = {
  useChatDockWidth: () => ({ chatDockWidth: dock.chatDockWidth, setChatDockWidth: dock.setChatDockWidth }),
  CHAT_DOCK_DEFAULT_WIDTH: 420, CHAT_DOCK_MIN_WIDTH: 320, CHAT_DOCK_MAX_WIDTH: 720,
};
const { useQuickMenu } = loadTsxModule('features/chat/ui/useQuickMenu.ts');
const { useBottomPinnedScroll } = loadTsxModule('features/chat/ui/useBottomPinnedScroll.ts');
const { useDockResize } = loadTsxModule('features/chat/ui/useDockResize.ts', {
  stubs: { 'features/settings/state/ThemeContext': themeStub },
});
const jellyEngines = [];
let jellyFails = false;
const { useJellyPanel } = loadTsxModule('features/chat/ui/useJellyPanel.ts', {
  stubs: { '../../../lib/ElasticJellyPanel': { __esModule: true, default: class Engine {
    constructor(trigger, panel) {
      if (jellyFails) throw new Error('엔진 초기화 실패');
      this.panel = panel; this.closed = []; jellyEngines.push(this);
    }
    open() {}
    close(target) { this.closed.push(target); }
    destroy() { this.destroyed = true; }
  } } },
});

/** 훅을 부르는 작은 컴포넌트를 마운트하고, props를 바꿔 다시 그릴 수 있게 한다. */
async function mountHook(useHook, initialProps, render = () => null) {
  const results = [];
  let setProps;
  function Host() {
    const [props, update] = React.useState(initialProps);
    setProps = update;
    const result = useHook(props);
    results.push(result);
    return render(result, props);
  }
  const view = await mountClient(React.createElement(Host));
  return {
    ...view,
    latest: () => results.at(-1),
    rerender: (next) => act(() => setProps((current) => ({ ...current, ...next }))),
  };
}

test('빠른 메뉴는 접히는 연출 동안 DOM을 남기고, 모션이 없으면 바로 지우며, Escape로 닫고 버튼에 포커스를 돌린다', async () => {
  let focused = 0;
  const rootRef = { current: { contains: () => true } };
  const triggerRef = { current: { focus: () => { focused += 1; } } };
  const view = await mountHook(useQuickMenu, {
    enabled: true, canCoexistWithChat: true, fabAnim: 'pop', motion: 'on', rootRef, triggerRef,
  });
  assert.equal(view.latest().controlsTrigger, true);
  await act(() => view.latest().open());
  assert.equal(view.latest().expanded, true);
  await act(() => view.latest().close());
  assert.equal(view.latest().expanded, false);
  assert.equal(view.latest().rendered, true, '접히는 동안은 남는다');
  assert.equal(view.latest().closing, true);
  await waitInAct(560);
  assert.equal(view.latest().rendered, false);

  // 패널과 함께 보일 수 없으면(플로팅 패널이 열림) 메뉴를 펼치지 않고 버튼도 채팅을 다룬다.
  await act(() => view.latest().open());
  await view.rerender({ canCoexistWithChat: false });
  assert.equal(view.latest().expanded, false);
  assert.equal(view.latest().controlsTrigger, false);
  await view.rerender({ canCoexistWithChat: true, fabAnim: 'none' });
  assert.equal(view.latest().expanded, true);
  await act(() => browserDocument.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {} }));
  assert.equal(view.latest().expanded, false);
  assert.equal(view.latest().rendered, false, '연출이 없으면 바로 지운다');
  await waitInAct(40);
  assert.equal(focused, 1, 'Escape로 닫으면 버튼에 포커스를 돌린다');

  // 바깥을 누르면 닫는다.
  await act(() => view.latest().open());
  rootRef.current.contains = () => false;
  await act(() => browserDocument.dispatchEvent({ type: 'pointerdown', target: {} }));
  assert.equal(view.latest().expanded, false);
  await view.unmount();
});

test('바닥 고정: 열면 바닥에 붙고, 위로 굴리면 풀리며, 새 질문을 보내면 다시 붙는다', async () => {
  let list = null;
  const render = (result) => React.createElement('div', {
    ref: (node) => {
      if (node && !list) Object.assign(node, { scrollHeight: 1000, clientHeight: 300, scrollTop: 0 });
      list = node ?? list;
      result.messageListRef.current = node;
    },
  });
  const view = await mountHook(useBottomPinnedScroll, {
    isOpen: true, isClosing: false, isMobile: false, isDocked: false, motion: 'off', panelGeneration: 1,
    guidedTourInternal: false, guidedTourExternal: false, isLoading: false,
    userMessageCount: 0, messageCount: 1, lastMessageLength: 10,
  }, render);
  assert.equal(list.scrollTop, 1000, '열면 바닥에 붙는다');

  // 답변이 자라면 따라 내려간다.
  list.scrollHeight = 1100;
  await view.rerender({ lastMessageLength: 40 });
  assert.equal(list.scrollTop, 1100);

  // 사용자가 휠을 위로 굴려 읽기 시작하면 답변이 자라도 끌어내리지 않는다.
  list.scrollTop = 500;
  view.latest().listHandlers.onWheel({ deltaY: -60, ctrlKey: false });
  list.scrollHeight = 1300;
  await view.rerender({ lastMessageLength: 80 });
  await waitInAct(260);
  assert.equal(list.scrollTop, 500, '위로 올려 둔 자리를 지킨다');

  // 새 질문을 보내면 보낸 질문이 보이도록 다시 바닥에 붙인다.
  await view.rerender({ userMessageCount: 1, messageCount: 3 });
  assert.equal(list.scrollTop, 1300);
  await view.unmount();
});

test('고정 패널 너비 손잡이는 화살표·Shift·Home·End·두 번 누르기로 너비를 정하고 접근성 값을 싣는다', async () => {
  dock.calls.length = 0;
  const view = await mountHook(() => useDockResize(), {});
  const handle = view.latest();
  assert.equal(handle.role, 'separator');
  assert.equal(handle['aria-valuenow'], 420);
  const key = (name, shiftKey = false) => handle.onKeyDown({ key: name, shiftKey, preventDefault() {} });
  key('ArrowLeft'); key('ArrowRight', true); key('Home'); key('End'); key('a');
  handle.onDoubleClick();
  assert.deepEqual(dock.calls, [432, 420 - 40, 320, 720, 420]);
  await view.unmount();
});

test('젤리 엔진을 시작하지 못하면 평범한 패널로 되돌리고, 닫기가 시작되면 수축 목표로 플로팅 버튼을 넘긴다', async () => {
  const trigger = { style: {} };
  const panel = () => ({ style: { removeProperty() {} }, offsetHeight: 100 });
  const props = {
    wanted: true, isOpen: true, isClosing: false, isDocked: false, panelGeneration: 1,
    panelRef: { current: panel() }, triggerRef: { current: trigger }, externalTourChatButtonRef: { current: null },
    guidedTourExternal: false,
  };
  jellyFails = true;
  const failing = await mountHook(useJellyPanel, props);
  await waitInAct(10);
  assert.equal(failing.latest().isJelly, false, '엔진이 실패하면 젤리 표현을 포기한다');
  await failing.unmount();

  jellyFails = false;
  const view = await mountHook(useJellyPanel, { ...props, panelRef: { current: panel() } });
  await waitInAct(10);
  assert.equal(view.latest().isJelly, true);
  assert.equal(jellyEngines.length, 1);
  await view.rerender({ isClosing: true });
  assert.deepEqual(jellyEngines[0].closed, [trigger]);
  assert.equal(jellyEngines[0].panel.style.pointerEvents, 'none', '수축 중에는 조작을 받지 않는다');
  await view.unmount();
  assert.equal(jellyEngines[0].destroyed, true);
});
