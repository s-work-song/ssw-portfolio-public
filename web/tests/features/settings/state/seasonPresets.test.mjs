import assert from 'node:assert/strict';
import test from 'node:test';
import { ACCENTS } from '../../../../src/features/portfolio-tools/settings.ts';
import { SEASON_NONE, SEASON_THEMES, SEASON_THEME_STORAGE_KEY } from '../../../../src/features/seasonal/seasonPolicy.ts';
import {
  SEASON_PRESETS,
  SEASON_PRESET_STORAGE_KEY,
  decideSeasonPreset,
  seasonPresetBootSnippet,
  seasonPresetFor,
} from '../../../../src/features/settings/state/seasonPresets.ts';

const THEME_IDS = [...SEASON_THEMES.map((theme) => theme.id), SEASON_NONE];

/** 묶음 색이 서로 다른 테마 두 개다. 순서 판정을 색 변화로 확인하는 데 쓴다. */
function twoThemesWithDifferentAccents() {
  for (const first of THEME_IDS) {
    for (const second of THEME_IDS) {
      if (SEASON_PRESETS[first].accent !== SEASON_PRESETS[second].accent) return [first, second];
    }
  }
  throw new Error('묶음 색이 다른 테마가 둘 이상 있어야 한다');
}

/**
 * ThemeContext의 판정 흐름을 저장소 한 칸과 포인트 색 하나로 흉내 낸다.
 * 복원 때 저장된 색이 있었는지(hadStoredAccent)는 처음 한 번만 정해진다.
 */
function visitor({ record = null, accent = null } = {}) {
  const state = { record, accent, hadStoredAccent: accent !== null };
  return {
    state,
    sync(activeTheme, overridden = false) {
      const decision = decideSeasonPreset(activeTheme, state.record, state.hadStoredAccent, overridden);
      if (decision.preset?.accent) state.accent = decision.preset.accent;
      if (decision.record) state.record = decision.record;
    },
  };
}

test('모든 테마와 테마 없음에 허용 목록 안의 포인트 색 묶음이 있다', () => {
  assert.deepEqual(Object.keys(SEASON_PRESETS).sort(), [...THEME_IDS].sort());
  for (const id of THEME_IDS) assert.ok(ACCENTS.includes(seasonPresetFor(id).accent), id);
  assert.equal(seasonPresetFor('halloween'), null);
  assert.equal(seasonPresetFor('__proto__'), null);
});

test('첫 방문은 지금 테마의 묶음을 적용하고, 같은 테마에서는 다시 적용하지 않는다', () => {
  const [theme] = twoThemesWithDifferentAccents();
  const v = visitor();
  v.sync(theme);
  assert.deepEqual(v.state, { record: theme, accent: SEASON_PRESETS[theme].accent, hadStoredAccent: false });
  v.sync(theme);
  assert.equal(v.state.accent, SEASON_PRESETS[theme].accent);
});

test('사용자가 바꾼 포인트 색은 테마가 그대로인 동안 유지되고, 테마가 바뀌는 순간에만 묶음으로 바뀐다', () => {
  const [first, second] = twoThemesWithDifferentAccents();
  const custom = ACCENTS.find((accent) => accent !== SEASON_PRESETS[first].accent && accent !== SEASON_PRESETS[second].accent);
  const v = visitor();
  v.sync(first);
  v.state.accent = custom;
  v.sync(first);
  v.sync(first);
  assert.equal(v.state.accent, custom);
  v.sync(second);
  assert.equal(v.state.accent, SEASON_PRESETS[second].accent);
  assert.equal(v.state.record, second);
  v.state.accent = custom;
  v.sync(second);
  assert.equal(v.state.accent, custom);
});

test('기록이 없고 저장된 색이 있는 기존 방문자는 덮어쓰지 않고 지금 테마를 적용함으로 기록만 한다', () => {
  const [first, second] = twoThemesWithDifferentAccents();
  const custom = ACCENTS.find((accent) => accent !== SEASON_PRESETS[first].accent);
  const v = visitor({ accent: custom });
  v.sync(first);
  assert.deepEqual(v.state, { record: first, accent: custom, hadStoredAccent: true });
  // 그 뒤 테마가 바뀌면 기존 방문자도 같은 규칙으로 묶음을 받는다.
  v.sync(second);
  assert.equal(v.state.accent, SEASON_PRESETS[second].accent);
});

test('표 밖의 기록은 없는 것으로, 표 밖의 지금 테마는 판정 전으로 본다', () => {
  const [theme] = twoThemesWithDifferentAccents();
  assert.deepEqual(decideSeasonPreset(theme, 'halloween', true), { preset: null, record: theme });
  assert.deepEqual(decideSeasonPreset(theme, '__proto__', false), { preset: SEASON_PRESETS[theme], record: theme });
  assert.deepEqual(decideSeasonPreset(undefined, null, false), { preset: null, record: null });
  assert.deepEqual(decideSeasonPreset('halloween', null, false), { preset: null, record: null });
});

test('주소 쿼리로 테마를 덮어쓴 동안에는 적용도 기록도 하지 않아, 돌아오면 사용자가 고른 색이 그대로다', () => {
  const [first, second] = twoThemesWithDifferentAccents();
  const custom = ACCENTS.find((accent) => accent !== SEASON_PRESETS[first].accent && accent !== SEASON_PRESETS[second].accent);
  const v = visitor();
  v.sync(first);
  v.state.accent = custom;
  v.sync(second, true);
  v.sync(second, true);
  assert.deepEqual(v.state, { record: first, accent: custom, hadStoredAccent: false });
  v.sync(first);
  assert.equal(v.state.accent, custom);
  // 덮어쓰기 중에 들어온 첫 방문도 기록을 남기지 않는다.
  const fresh = visitor();
  fresh.sync(second, true);
  assert.deepEqual(fresh.state, { record: null, accent: null, hadStoredAccent: false });
});

/** 부트 조각을 가짜 localStorage·sessionStorage 읽기로 실행해 첫 페인트에 칠할 색을 본다. */
function runBoot(activeTheme, record, storedAccent, overridden = false) {
  const get = (key) => (key === SEASON_PRESET_STORAGE_KEY ? record : null);
  const sessionStorage = { getItem: (key) => (overridden && key === SEASON_THEME_STORAGE_KEY ? 'christmas' : null) };
  const ok = typeof storedAccent === 'string' && ACCENTS.includes(storedAccent);
  return new Function('get', 'sessionStorage', 't', 'a', 'ok', `${seasonPresetBootSnippet()};return spa(t,a,ok);`)(
    get, sessionStorage, activeTheme, storedAccent, ok);
}

test('부트 스크립트 조각은 decideSeasonPreset과 같은 판정으로 첫 페인트의 색을 고른다', () => {
  const themes = [...THEME_IDS, undefined, 'halloween'];
  const records = [null, ...THEME_IDS, 'halloween', '__proto__'];
  const stored = [null, ...ACCENTS, 'chartreuse'];
  for (const activeTheme of themes) {
    for (const record of records) {
      for (const accent of stored) {
        for (const overridden of [false, true]) {
          const hasStoredAccent = typeof accent === 'string' && ACCENTS.includes(accent);
          const decision = decideSeasonPreset(activeTheme, record, hasStoredAccent, overridden);
          const expected = decision.preset?.accent ?? accent;
          assert.equal(runBoot(activeTheme, record, accent, overridden), expected, `${activeTheme} / ${record} / ${accent} / ${overridden}`);
        }
      }
    }
  }
});
