import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadTsxModule } from '../../support/tsxModule.mjs';
import { recordingRuntime, renderRecorded } from '../../support/recordedRender.mjs';
import { RadixRadioItem, RadixRadioRoot, radioGroupStubs, radioMembers } from './radioGroupRender.mjs';

/*
 * 경력 연표의 배치 선택, 배경음악의 판 선택, 스타일 가이드의 사이트 시즌 단추는 공용 RadioGroup으로 그린다.
 * 그래서 방향키 이동(Radix 로빙 포커스)과 빠진 선택 클릭 보완을 설정 화면과 똑같이 받는다.
 * 여기서는 그 연결(그룹 값 = 바깥 상태, 항목 값·선택 표시, 항목 누름 = 바깥 상태 바꾸기)을 렌더로 확인한다.
 */
const React = createRequire(import.meta.url)('react');
const calls = [];
const record = (name) => (...args) => calls.push([name, ...args]);

function radioGroupOf(view, label) {
  const roots = view.filter(({ type, props }) => type === RadixRadioRoot && props['aria-label'] === label);
  assert.equal(roots.length, 1, label);
  const root = roots[0].props;
  const items = radioMembers.filter((member) => member.root === root).map(({ item }) => item);
  assert.ok(items.length > 1, label);
  assert.equal(view.filter(({ type }) => type === RadixRadioItem).length >= items.length, true);
  return { root, items };
}

function assertControlled({ root, items }, expectedValues, setter) {
  assert.equal(root.onValueChange, undefined, '선택은 항목 onClick이 한 번만 처리한다');
  assert.deepEqual(items.map((item) => item.value), expectedValues);
  assert.deepEqual(items.filter((item) => item['aria-checked']).map((item) => item.value), [root.value]);
  for (const item of items) {
    calls.length = 0;
    item.onClick();
    assert.deepEqual(calls, [[setter, item.value]], item.value);
  }
}

test('경력 연표의 배치 선택은 공용 라디오 그룹이고 고른 배치를 값으로 받는다', () => {
  const { researchTimelineItems } = loadTsxModule('features/research/data/research.ts');
  // 배치 상태(useState)의 setter만 기록용으로 바꾼다. 첫 렌더 값은 그대로다.
  const layoutReact = { ...React, useState: (value) => {
    const [state, setState] = React.useState(value);
    return [state, value === 'center_period' ? record('setLayoutMode') : setState];
  } };
  const CareerTimeline = loadTsxModule('features/profile/ui/CareerTimeline.tsx', { stubs: {
    ...radioGroupStubs,
    react: layoutReact,
    'react/jsx-runtime': recordingRuntime,
    '@/features/chat': { AskAiButton: () => null },
  } }).default;
  radioMembers.length = 0;
  const view = renderRecorded(CareerTimeline, { items: researchTimelineItems });
  const group = radioGroupOf(view, '타임라인 배치');
  assert.equal(group.root.value, 'center_period');
  assertControlled(group, ['right', 'alternate', 'center_period', 'center_item'], 'setLayoutMode');

  // 배치는 루트의 data-layout 하나로 CSS에 넘기고, 휴대폰 배치는 JS가 아니라 CSS가 정한다.
  assert.match(view.html, /^<div class="timeline" data-layout="center_period">/u);
  // 연도 앵커는 연도마다 한 번만 그린다(배치를 바꿔도 같은 배지 하나가 도착점이다).
  const anchors = [...view.html.matchAll(/id="(research-year-\d{4})"/gu)].map(([, id]) => id);
  assert.ok(anchors.length > 0);
  assert.equal(new Set(anchors).size, anchors.length);
  // 항목 색은 --period-color 하나로만 넘기고, 옅은 색은 CSS가 color-mix로 섞는다(HEX 뒤에 알파를 붙이지 않는다).
  const inlineStyles = view.filter(({ props }) => props?.style).map(({ props }) => props.style);
  assert.ok(inlineStyles.length > 0);
  for (const style of inlineStyles) assert.deepEqual(Object.keys(style), ['--period-color']);
  // 마우스를 올렸을 때의 색 바꾸기는 CSS :hover가 맡는다.
  assert.ok(!view.elements.some(({ props }) => props?.onMouseEnter || props?.onMouseLeave));
});

test('배경음악 판 선택은 공용 라디오 그룹이고 지금 판을 값으로 받는다', () => {
  const playlist = loadTsxModule('features/bgm/bgmPlaylist.ts');
  const state = { status: 'idle', trackId: null, volume: 0.5, version: playlist.DEFAULT_BGM_VERSION, season: 'christmas' };
  assert.ok(playlist.bgmVersionsFor('christmas').length > 1);
  const noop = () => {};
  const player = {
    BGM_SERVER_STATE: state, getBgmSnapshot: () => state, subscribeBgm: () => noop,
    next: noop, play: noop, setVolume: noop, togglePlay: noop, setVersion: record('setVersion'),
  };
  // 패널 열림 상태(useState(false))를 연 채로 시작해 판 선택까지 그린다.
  const openedReact = { ...React, useState: (value) => React.useState(value === false ? true : value) };
  const BgmControl = loadTsxModule('features/bgm/ui/BgmControl.tsx', { stubs: {
    ...radioGroupStubs,
    react: openedReact,
    'react/jsx-runtime': recordingRuntime,
    'features/bgm/bgmPlayer': player,
  } }).default;
  radioMembers.length = 0;
  const view = renderRecorded(BgmControl);
  const group = radioGroupOf(view, '판 선택');
  assert.equal(group.root.value, state.version);
  assertControlled(group, [...playlist.bgmVersionsFor('christmas')], 'setVersion');
});

test('스타일 가이드의 사이트 시즌 단추는 공용 라디오 그룹이고 저장된 선택을 값으로 받는다', () => {
  const season = loadTsxModule('features/seasonal/SeasonController.tsx');
  const policy = loadTsxModule('features/seasonal/seasonPolicy.ts');
  const SiteSeasonControls = loadTsxModule('app/settings/style-guide/SiteSeasonControls.tsx', { stubs: {
    ...radioGroupStubs,
    'react/jsx-runtime': recordingRuntime,
    'features/seasonal/SeasonController': { ...season, setSeasonThemePreference: record('setSeasonThemePreference'), setSeasonSnow: record('setSeasonSnow') },
  } }).default;
  radioMembers.length = 0;
  const view = renderRecorded(SiteSeasonControls);
  const group = radioGroupOf(view, '사이트 시즌 테마');
  assert.equal(group.root.value, policy.DEFAULT_SEASON_THEME_PREFERENCE);
  assertControlled(group, ['auto', 'off', ...policy.SEASON_THEMES.map(({ id }) => id)], 'setSeasonThemePreference');
});
