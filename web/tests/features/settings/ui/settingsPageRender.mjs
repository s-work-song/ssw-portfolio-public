import { createRequire } from 'node:module';
import { loadTsxModule } from '../../../support/tsxModule.mjs';
import { nextStubs, recordingRuntime, renderRecorded } from '../../../support/recordedRender.mjs';

const React = createRequire(import.meta.url)('react');

/**
 * Radix 라디오 부품은 위 단계 node_modules의 다른 React 사본을 써서, 받은 값을 남기고 자기 태그로만 그리는 틀로 둔다.
 * 실제 Radix의 키보드 이동은 Radix가 맡고, 여기서는 설정 화면이 Radix에 넘기는 값과 연결만 본다.
 */
const withoutAsChild = (props) => Object.fromEntries(Object.entries(props).filter(([name]) => name !== 'asChild' && name !== 'children'));
/** 라디오 항목이 어느 그룹(Root) 안에 그려졌는지다. 항목을 부품으로 감싸도 실제 트리 기준으로 짝을 짓는다. */
export const radioMembers = [];
const RadioRootContext = React.createContext(null);
export function RadixRadioRoot(props) {
  return React.createElement(RadioRootContext.Provider, { value: props },
    React.createElement('div', withoutAsChild(props), props.children));
}
export function RadixRadioItem(props) {
  radioMembers.push({ root: React.useContext(RadioRootContext), item: props });
  return React.createElement('button', withoutAsChild(props), props.children);
}
export const radixRadioStub = { Root: RadixRadioRoot, Item: RadixRadioItem };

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

const SettingsRadio = loadTsxModule('features/settings/ui/SettingsRadioGroup.tsx', { stubs: {
  'react/jsx-runtime': recordingRuntime, '@radix-ui/react-radio-group': radixRadioStub,
} });
/** 설정 화면이 쓰는 실제 라디오 그룹 래퍼(SettingsRadioGroup)다. Radix 부분만 위 틀로 바꿨다. */
export const { SettingsRadioGroup, SettingsRadioItem } = SettingsRadio;

const page = loadTsxModule('app/settings/page.tsx', { stubs: {
  ...nextStubs,
  'react/jsx-runtime': recordingRuntime,
  'features/settings/ui/SettingsRadioGroup': SettingsRadio,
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
