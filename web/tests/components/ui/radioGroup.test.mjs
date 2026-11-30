import assert from 'node:assert/strict';
import test from 'node:test';
import { RadioKeyboardSelection } from '../../../src/components/ui/radioKeyboardPolicy.ts';
import { RadioGroup, RadixRadioRoot } from './radioGroupRender.mjs';
import { renderRecorded } from '../../support/recordedRender.mjs';

/*
 * 공용 라디오 그룹(components/ui/RadioGroup)의 키보드 계약이다.
 * 포커스 이동은 Radix 로빙 포커스가 맡고, 래퍼는 빠른 keyup 때문에 빠진 방향키 선택 클릭만 보완한다.
 */
const arrow = (key = 'ArrowRight', modifiers = {}) => ({ key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...modifiers });

test('정상 Radix 클릭이 먼저 발생하면 방향키 보완 클릭은 실행하지 않는다', () => {
  const bridge = new RadioKeyboardSelection();
  bridge.begin(arrow(), 'old');
  bridge.cancel(); // Root click capture는 내부 onFocus.click을 먼저 관찰한다.
  assert.equal(bridge.consumeFocus('next'), false);
});

test('keyup 경합으로 클릭이 빠지면 새 포커스에 보완 클릭을 한 번만 허용한다', () => {
  const bridge = new RadioKeyboardSelection();
  bridge.begin(arrow(), 'old');
  assert.equal(bridge.consumeFocus('old'), false);
  assert.equal(bridge.consumeFocus('next'), true);
  assert.equal(bridge.consumeFocus('next'), false);
});

test('Home·End·Space·Enter·Tab 및 수정 키에는 방향키 선택 요청을 만들지 않는다', () => {
  for (const key of ['Home', 'End', ' ', 'Enter', 'Tab', 'a']) {
    const bridge = new RadioKeyboardSelection();
    assert.equal(bridge.begin(arrow(key), 'old'), null);
    assert.equal(bridge.consumeFocus('next'), false);
  }
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
    const bridge = new RadioKeyboardSelection();
    assert.equal(bridge.begin(arrow('ArrowRight', { [modifier]: true }), 'old'), null);
  }
});

test('네 방향키를 허용하고 오래된 cleanup이 새 요청을 지우지 않는다', () => {
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
    const bridge = new RadioKeyboardSelection();
    const first = bridge.begin(arrow(key), 'old');
    const latest = bridge.begin(arrow(key), 'new');
    bridge.expire(first);
    assert.equal(bridge.consumeFocus('next'), true);
    bridge.expire(latest);
    assert.equal(bridge.consumeFocus('next'), false);
  }
});

test('포인터·그룹 밖 포커스·비방향키·같은 요청의 cleanup은 오래된 선택을 취소한다', () => {
  const bridge = new RadioKeyboardSelection();
  const token = bridge.begin(arrow(), 'old');
  bridge.expire(token);
  assert.equal(bridge.consumeFocus('next'), false);
  bridge.begin(arrow(), 'old');
  bridge.cancel();
  assert.equal(bridge.consumeFocus('next'), false);
  bridge.begin(arrow(), 'old');
  bridge.begin(arrow('Home'), 'old');
  assert.equal(bridge.consumeFocus('next'), false);
});

test('그룹 연결은 Radix 포커스·기존 클릭을 유지하며 전역 리스너를 추가하지 않는다', (t) => {
  // 래퍼는 DOM을 더 두르지 않고 Radix Root 하나만 그리며, 받은 값과 처리기는 그대로 넘긴다.
  const forwarded = [];
  const props = { value: 'a', 'aria-label': '묶음' };
  for (const name of ['onKeyDown', 'onFocus', 'onClickCapture', 'onPointerDownCapture', 'onBlur']) props[name] = () => forwarded.push(name);
  const wrapped = renderRecorded(RadioGroup, props);
  const roots = wrapped.filter(({ type }) => type === RadixRadioRoot);
  assert.equal(roots.length, 1);
  assert.equal(wrapped.elements.filter(({ type }) => typeof type === 'string').length, 0);
  const root = roots[0].props;
  assert.equal(root.value, 'a');
  assert.equal(root.onValueChange, undefined);

  const oldWindow = globalThis.window;
  const oldButton = globalThis.HTMLButtonElement;
  const oldNode = globalThis.Node;
  t.after(() => { globalThis.window = oldWindow; globalThis.HTMLButtonElement = oldButton; globalThis.Node = oldNode; });
  const timers = [];
  globalThis.window = { setTimeout: (callback) => timers.push(callback), clearTimeout() {} };
  globalThis.Node = class {};
  globalThis.HTMLButtonElement = class extends globalThis.Node {};
  const group = { contains: (node) => radiosInGroup.includes(node) };
  const radio = (name) => Object.assign(new globalThis.HTMLButtonElement(), {
    name, disabled: false, clicks: 0, click() { this.clicks += 1; },
    getAttribute: (attribute) => (attribute === 'role' ? 'radio' : null), closest: () => group,
  });
  const [first, second] = [radio('first'), radio('second')];
  const radiosInGroup = [first, second];
  const keyDown = (target) => root.onKeyDown({ ...arrow(), target, currentTarget: group, defaultPrevented: true });
  const focus = (target) => root.onFocus({ target, currentTarget: group, defaultPrevented: false });

  // 방향키 뒤 Radix가 클릭을 빠뜨리면, 새로 포커스를 받은 라디오를 한 번만 눌러 준다.
  keyDown(first);
  focus(first);
  focus(second);
  focus(second);
  assert.equal(second.clicks, 1);
  assert.equal(first.clicks, 0);
  // 정상 클릭(click capture)·포인터 입력이 먼저 오면 보완하지 않는다.
  for (const cancel of ['onClickCapture', 'onPointerDownCapture']) {
    keyDown(first);
    root[cancel]({ target: first, currentTarget: group });
    focus(second);
    assert.equal(second.clicks, 1, cancel);
  }
  // 그룹 밖으로 포커스가 나가면 요청을 지우고, 그룹 안 이동은 요청을 남긴다.
  keyDown(first);
  root.onBlur({ relatedTarget: new globalThis.Node(), currentTarget: group });
  focus(second);
  assert.equal(second.clicks, 1);
  keyDown(first);
  root.onBlur({ relatedTarget: second, currentTarget: group });
  focus(second);
  assert.equal(second.clicks, 2);
  // 같은 입력의 포커스 타이머가 지나면 요청이 끝난다.
  keyDown(first);
  timers.at(-1)();
  focus(second);
  assert.equal(second.clicks, 2);
  assert.deepEqual([...new Set(forwarded)].sort(), ['onBlur', 'onClickCapture', 'onFocus', 'onKeyDown', 'onPointerDownCapture']);
});

