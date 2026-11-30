import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { SettingsRadioKeyboardSelection } from '../../../../src/features/settings/ui/settingsRadioKeyboardPolicy.ts';

import {
  CHAT_STATE, RadixRadioItem, RadixRadioRoot, SettingsRadioGroup, THEME_STATE, radioMembers, renderSettingsPage, settingCalls,
} from './settingsPageRender.mjs';
import { renderRecorded } from '../../../support/recordedRender.mjs';

const view = renderSettingsPage();
const groups = view.filter(({ type }) => type === SettingsRadioGroup);
const radios = view.filter(({ type }) => type === RadixRadioItem);
const members = [...radioMembers];
/** 그룹(Radix Root에 넘어간 값)마다 그 안에 실제로 그려진 라디오 항목이다. */
const itemsOf = (rootProps) => members.filter(({ root }) => root === rootProps).map(({ item }) => item);
const state = { ...THEME_STATE, ...CHAT_STATE };
const rootValues = {
  'theme-mode': 'mode', motion: 'motion', 'page-transition': 'pageTransition', accent: 'accent',
  'fab-mode': 'fabMode', 'quick-menu-animation': 'fabAnim', 'chat-layout': 'chatLayout',
  'chat-font': 'chatFont', 'chat-font-size': 'chatFontSize', 'chat-text-animation': 'streamAnimation',
  'chat-panel-animation': 'chatAnimation', 'season-theme': 'seasonTheme', 'season-snow-amount': 'seasonSnowAmount',
};
const setters = {
  'theme-mode': 'setMode', motion: 'setMotion', 'page-transition': 'setPageTransition', accent: 'setAccent',
  'fab-mode': 'setFabMode', 'quick-menu-animation': 'setFabAnim', 'chat-layout': 'setChatLayout',
  'chat-font': 'setChatFont', 'chat-font-size': 'setChatFontSize', 'chat-text-animation': 'setStreamAnimation',
  'chat-panel-animation': 'setChatAnimation', 'season-theme': 'setSeasonThemePreference', 'season-snow-amount': 'setSeasonSnowAmount',
};
const arrow = (key = 'ArrowRight', modifiers = {}) => ({ key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...modifiers });

test('정상 Radix 클릭이 먼저 발생하면 방향키 보완 클릭은 실행하지 않는다', () => {
  const bridge = new SettingsRadioKeyboardSelection();
  bridge.begin(arrow(), 'old');
  bridge.cancel(); // Root click capture는 내부 onFocus.click을 먼저 관찰한다.
  assert.equal(bridge.consumeFocus('next'), false);
});

test('keyup 경합으로 클릭이 빠지면 새 포커스에 보완 클릭을 한 번만 허용한다', () => {
  const bridge = new SettingsRadioKeyboardSelection();
  bridge.begin(arrow(), 'old');
  assert.equal(bridge.consumeFocus('old'), false);
  assert.equal(bridge.consumeFocus('next'), true);
  assert.equal(bridge.consumeFocus('next'), false);
});

test('Home·End·Space·Enter·Tab 및 수정 키에는 방향키 선택 요청을 만들지 않는다', () => {
  for (const key of ['Home', 'End', ' ', 'Enter', 'Tab', 'a']) {
    const bridge = new SettingsRadioKeyboardSelection();
    assert.equal(bridge.begin(arrow(key), 'old'), null);
    assert.equal(bridge.consumeFocus('next'), false);
  }
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
    const bridge = new SettingsRadioKeyboardSelection();
    assert.equal(bridge.begin(arrow('ArrowRight', { [modifier]: true }), 'old'), null);
  }
});

test('네 방향키를 허용하고 오래된 cleanup이 새 요청을 지우지 않는다', () => {
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
    const bridge = new SettingsRadioKeyboardSelection();
    const first = bridge.begin(arrow(key), 'old');
    const latest = bridge.begin(arrow(key), 'new');
    bridge.expire(first);
    assert.equal(bridge.consumeFocus('next'), true);
    bridge.expire(latest);
    assert.equal(bridge.consumeFocus('next'), false);
  }
});

test('포인터·그룹 밖 포커스·비방향키·같은 요청의 cleanup은 오래된 선택을 취소한다', () => {
  const bridge = new SettingsRadioKeyboardSelection();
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
  const wrapped = renderRecorded(SettingsRadioGroup, props);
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

test('설정의 14개 단일 선택 그룹은 기존 외부 상태를 controlled Radix 값으로 받는다', () => {
  assert.equal(groups.length, 14);
  const roots = view.filter(({ type }) => type === RadixRadioRoot);
  assert.equal(roots.length, 14);
  // 모든 라디오 항목은 어느 한 그룹 안에 그려진다.
  assert.equal(members.length, radios.length);
  for (const { props: group } of roots) {
    const items = itemsOf(group);
    assert.ok(items.length > 1, group['aria-label'] ?? group['aria-labelledby']);
    assert.ok(group['aria-label'] || group['aria-labelledby']);
    assert.ok(group.className, '그룹 배치는 모듈 CSS 클래스로 받는다');
    assert.equal(group.defaultValue, undefined);
    assert.equal(group.onValueChange, undefined);
    // 그룹 값은 바깥 상태이고, 그 값의 항목만 선택 표시된다.
    assert.deepEqual(items.filter((props) => props['aria-checked']).map((props) => props.value), [group.value]);
    const option = items[0]['data-option'];
    if (option && rootValues[option] in state) assert.equal(group.value, state[rootValues[option]], option);
    if (!option) assert.equal(group['aria-label'], '미리보기 재생 속도');
  }
});

test('라디오 Item은 기존 setter·선택 상태·스타일·제어 data 표식을 유지한다', () => {
  assert.ok(radios.length >= 18);
  for (const radio of radios) {
    const { props } = radio;
    assert.equal(typeof props.onClick, 'function');
    assert.equal(typeof props['aria-checked'], 'boolean');
    assert.ok(props.className, '항목 모양은 모듈 CSS 클래스로 받는다');
    const option = props['data-option'];
    settingCalls.length = 0;
    props.onClick();
    if (option) {
      assert.ok(props.className, option);
      assert.equal(props.value, props['data-value']);
      assert.deepEqual(settingCalls.map(([name, value]) => [name, String(value)]), [[setters[option], props.value]], option);
    } else {
      // 미리보기 속도는 화면 안 상태라 바깥 설정을 바꾸지 않는다.
      assert.deepEqual(settingCalls, []);
    }
  }
});

test('미리보기 속도는 숫자 상태를 유지하고 스위치·초기화·슬라이더는 이번 범위에서 제외한다', () => {
  const switches = view.filter(({ props }) => props?.role === 'switch');
  assert.ok(switches.length >= 3);
  for (const element of switches) assert.equal(element.type, 'button');
  // 초기화 단추 하나만 모든 설정을 처음으로 돌리고, 같은 모양의 미리보기 다시 재생 단추는 설정을 건드리지 않는다.
  const resets = view.filter(({ type, props }) => type === 'button' && props.className?.split(' ').includes('hover-reset-btn')).map(({ props }) => {
    settingCalls.length = 0;
    props.onClick();
    return settingCalls.map(([name]) => name);
  });
  assert.ok(resets.length >= 2);
  assert.deepEqual(resets.filter((calls) => calls.length > 0), [['resetAllSettings']]);
  assert.ok(view.find(({ props }) => props.id === 'chat-dock-width'));
  const speed = groups.find(({ props }) => props['aria-label'] === '미리보기 재생 속도');
  assert.equal(speed.props.value, '1');
  // 설정 화면은 키 입력을 직접 가로채지 않는다(키보드 보완은 라디오 그룹 래퍼만 맡는다).
  assert.ok(!view.elements.some(({ type, props }) => type !== RadixRadioRoot && props?.onKeyDown));
});

test('Radix 컨트롤 버전·공개 라이선스와 기존 설정 CSS 계약을 함께 유지한다', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../../../package.json', import.meta.url), 'utf8'));
  const lock = JSON.parse(await readFile(new URL('../../../../../package-lock.json', import.meta.url), 'utf8'));
  for (const [name, version] of [['@radix-ui/react-tabs', '1.1.21'], ['@radix-ui/react-radio-group', '1.4.7']]) {
    assert.equal(manifest.dependencies[name], version);
    assert.equal(lock.packages.web.dependencies[name], version);
    assert.equal(lock.packages[`node_modules/${name}`].version, version);
  }
  const notice = await readFile(new URL('../../../../public/licenses/radix-controls-LICENSES.txt', import.meta.url), 'utf8');
  assert.match(notice, /@radix-ui\/react-tabs@1\.1\.21/);
  assert.match(notice, /@radix-ui\/react-radio-group@1\.4\.7/);
  assert.match(notice, /MIT License/);
  assert.match(notice, /Copyright \(c\) 2022 WorkOS/);
  const css = await readFile(new URL('../../../../src/app/settings/page.module.css', import.meta.url), 'utf8');
  for (const option of Object.keys(rootValues)) assert.ok(css.includes(`[data-option="${option}"]`), option);
});
