import { createRequire } from 'node:module';
import { loadTsxModule } from '../../support/tsxModule.mjs';
import { recordingRuntime } from '../../support/recordedRender.mjs';

const React = createRequire(import.meta.url)('react');

/**
 * Radix 라디오 부품은 위 단계 node_modules의 다른 React 사본을 써서, 받은 값을 남기고 자기 태그로만 그리는 틀로 둔다.
 * 실제 Radix의 키보드 이동은 Radix가 맡고, 여기서는 화면이 Radix에 넘기는 값과 연결만 본다.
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

/** 실제 공용 라디오 그룹(components/ui/RadioGroup)이다. Radix 부분만 위 틀로 바꿨다. */
export const RadioModule = loadTsxModule('components/ui/RadioGroup.tsx', { stubs: {
  'react/jsx-runtime': recordingRuntime, '@radix-ui/react-radio-group': radixRadioStub,
} });
export const { RadioGroup, RadioItem } = RadioModule;

/** 다른 화면 모듈을 불러올 때 stubs에 펼쳐 넣으면 그 화면의 라디오 그룹이 위 틀을 쓴다. */
export const radioGroupStubs = { 'components/ui/RadioGroup': RadioModule };
