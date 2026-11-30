import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { loadTsxModule } from '../../../support/tsxModule.mjs';
import { renderSettingsPage } from './settingsPageRender.mjs';

/*
 * 설정 화면의 "선택됨" 표시 계약이다.
 * app/settings/page.module.css의 `:root[data-*]` 선택자 목록은 SETTINGS_DATASET을 손으로 펼친 것이라,
 * 표에 값이 늘거나 이름이 바뀌면 조용히 어긋난다(그 값은 첫 페인트에 선택 표시가 사라진다).
 * 선택자를 만들어 내는 대신 표와 CSS가 서로를 빠짐없이 덮는지 여기서 확인한다.
 */
const { SETTINGS_DATASET_ENTRIES } = loadTsxModule('features/settings/state/settingsDataset.ts');
const css = await readFile(new URL('../../../../src/app/settings/page.module.css', import.meta.url), 'utf8');

const SELECTOR = /:global\(:root\[(data-[a-z-]+)="([^"]+)"\]\)\s*\.optOn\[data-option="([a-z-]+)"\]\[data-value="([^"]+)"\]/gu;
const selectors = [...css.matchAll(SELECTOR)].map(([, rootAttribute, rootValue, option, value]) => ({ rootAttribute, rootValue, option, value }));
const covered = new Set(selectors.map(({ option, value }) => `${option}=${value}`));
const optionOf = (entry) => entry.attribute.replace(/^data-/u, '');
const isSwitch = (entry) => entry.values.length === 2 && entry.values.includes('true') && entry.values.includes('false');

test('선택자마다 <html> 속성과 옵션 요소의 이름·값이 같은 짝을 가리킨다', () => {
  assert.ok(selectors.length > 0);
  for (const { rootAttribute, rootValue, option, value } of selectors) {
    assert.equal(rootAttribute, `data-${option}`, `${option}=${value}`);
    assert.equal(rootValue, value, `${option}=${value}`);
  }
  assert.equal(covered.size, selectors.length, '같은 선택자를 두 번 적지 않는다');
});

test('SETTINGS_DATASET의 모든 값(켬·끔 설정은 켬)이 선택자 목록에 있다', () => {
  for (const entry of SETTINGS_DATASET_ENTRIES) {
    const required = isSwitch(entry) ? ['true'] : entry.values;
    for (const value of required) assert.ok(covered.has(`${optionOf(entry)}=${value}`), `${entry.attribute}="${value}"`);
  }
});

test('선택자 목록에는 SETTINGS_DATASET 밖의 이름이나 값이 없다', () => {
  const allowed = new Map(SETTINGS_DATASET_ENTRIES.map((entry) => [optionOf(entry), entry.values]));
  for (const { option, value } of selectors) {
    assert.ok(allowed.has(option), `알 수 없는 설정 ${option}`);
    assert.ok(allowed.get(option).includes(value), `${option}에 없는 값 ${value}`);
  }
});

test('설정 화면이 그리는 선택 표시 요소는 모두 선택자 목록에 있다', () => {
  const view = renderSettingsPage();
  const marked = view.filter(({ props }) => typeof props?.className === 'string'
    && props.className.split(' ').includes('optOn'));
  assert.ok(marked.length > 0);
  for (const { props } of marked) {
    assert.ok(props['data-option'] && props['data-value'], props.className);
    assert.ok(covered.has(`${props['data-option']}=${props['data-value']}`), `${props['data-option']}=${props['data-value']}`);
  }
});
