import { loadTsxModule } from '../../../support/tsxModule.mjs';
import { nextStubs, recordingRuntime, renderRecorded } from '../../../support/recordedRender.mjs';
import { RadioGroup, RadioItem, RadixRadioItem, RadixRadioRoot, radioGroupStubs, radioMembers } from '../../../components/ui/radioGroupRender.mjs';

export { RadioGroup, RadioItem, RadixRadioItem, RadixRadioRoot, radioMembers };

/** 설정을 바꾸는 함수(set*·reset*) 호출을 [이름, ...인자]로 모은다. */
export const settingCalls = [];
const recordSetters = (values) => new Proxy(values, {
  get: (target, key) => (typeof key === 'string' && /^(?:set[A-Z]|reset)/u.test(key)
    ? (...args) => settingCalls.push([key, ...args]) : target[key]),
});

const palette = loadTsxModule('features/settings/state/accentPalette.ts');
const chatConstants = loadTsxModule('features/chat/constants.ts');
const themeModule = loadTsxModule('features/settings/state/ThemeContext.tsx');
const seasonModule = loadTsxModule('features/seasonal/SeasonController.tsx');
const chatModule = loadTsxModule('features/chat/index.ts');

/** 기본 설정값(첫 방문)이다. */
export const THEME_STATE = {
  mode: palette.DEFAULT_THEME_MODE, accent: palette.DEFAULT_ACCENT, motion: palette.DEFAULT_MOTION,
  pageTransition: palette.DEFAULT_PAGE_TRANSITION, fabMode: palette.DEFAULT_FAB_MODE, fabAnim: palette.DEFAULT_FAB_ANIM,
  chatLayout: palette.DEFAULT_CHAT_LAYOUT, chatFont: palette.DEFAULT_CHAT_FONT, chatFontSize: palette.DEFAULT_CHAT_FONT_SIZE,
  chatDockWidth: palette.CHAT_DOCK_DEFAULT_WIDTH, glow: palette.DEFAULT_GLOW,
};
export const CHAT_STATE = {
  streamingEnabled: true, chatAnimation: chatConstants.DEFAULT_CHAT_ANIMATION,
  streamAnimation: chatConstants.DEFAULT_CHAT_STREAM_ANIMATION, effectiveStreamAnimation: chatConstants.DEFAULT_CHAT_STREAM_ANIMATION,
};

const page = loadTsxModule('app/settings/page.tsx', { stubs: {
  ...nextStubs,
  'react/jsx-runtime': recordingRuntime,
  ...radioGroupStubs,
  'features/settings/state/ThemeContext': { ...themeModule, useTheme: () => recordSetters({ ...THEME_STATE }),
    useChatDockWidth: () => recordSetters({ ...THEME_STATE }) },
  'features/seasonal/SeasonController': recordSetters({ ...seasonModule }),
  'features/chat/index': { ...chatModule, useChatSettings: () => ({ ...CHAT_STATE }), useChatActions: () => recordSetters({}) },
} }).default;

/** 실제 설정 화면을 기본 설정값으로 서버 렌더한다. */
export function renderSettingsPage() {
  settingCalls.length = 0;
  radioMembers.length = 0;
  return renderRecorded(page);
}
