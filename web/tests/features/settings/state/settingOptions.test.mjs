import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHAT_FONTS, CHAT_FONT_SIZES, CHAT_LAYOUTS, SEASON_EFFECT_LAYERS, THEME_MODES,
} from '../../../../src/features/portfolio-tools/settings.ts';
import { FAB_ANIMS, PAGE_TRANSITIONS } from '../../../../src/features/settings/state/accentPalette.ts';
import {
  CHAT_FONT_OPTIONS, CHAT_FONT_SIZE_OPTIONS, CHAT_LAYOUT_OPTIONS, FAB_ANIMATION_OPTIONS,
  PAGE_TRANSITION_OPTIONS, SEASON_EFFECT_LAYER_OPTIONS, THEME_MODE_OPTIONS,
} from '../../../../src/features/settings/state/settingOptions.ts';
import { settingChoiceOptions, settingToolResultLabel } from '../../../../src/features/chat/constants.ts';

const sorted = (values) => [...values].sort();

test('설정 선택지 표는 허용값마다 정확히 하나씩 선택지를 둔다', () => {
  for (const [allowed, options] of [
    [THEME_MODES, THEME_MODE_OPTIONS], [CHAT_LAYOUTS, CHAT_LAYOUT_OPTIONS], [CHAT_FONTS, CHAT_FONT_OPTIONS],
    [CHAT_FONT_SIZES, CHAT_FONT_SIZE_OPTIONS], [FAB_ANIMS, FAB_ANIMATION_OPTIONS],
    [PAGE_TRANSITIONS, PAGE_TRANSITION_OPTIONS], [SEASON_EFFECT_LAYERS, SEASON_EFFECT_LAYER_OPTIONS],
  ]) {
    assert.deepEqual(sorted(options.map(({ value }) => value)), sorted(allowed));
  }
});

test('챗봇의 선택지 버튼과 도구 결과 문구는 설정 화면과 같은 이름을 쓴다', () => {
  for (const [setting, options] of [
    ['theme', THEME_MODE_OPTIONS], ['chat_layout', CHAT_LAYOUT_OPTIONS],
    ['chat_font', CHAT_FONT_OPTIONS], ['chat_font_size', CHAT_FONT_SIZE_OPTIONS],
  ]) {
    for (const choice of settingChoiceOptions(setting).options) {
      assert.equal(choice.label, options.find(({ value }) => value === choice.value)?.label, `${setting}.${choice.value}`);
    }
  }
  for (const { value, label } of SEASON_EFFECT_LAYER_OPTIONS) {
    assert.ok(settingToolResultLabel('set_portfolio_season_effect_layer', { layer: value }).endsWith(label), value);
  }
});
