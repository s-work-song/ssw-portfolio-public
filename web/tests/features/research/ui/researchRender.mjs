import { createRequire } from 'node:module';
import { loadTsxModule } from '../../../support/tsxModule.mjs';
import { nextStubs, radixRadioElements, recordingRuntime, renderRecorded } from '../../../support/recordedRender.mjs';

const React = createRequire(import.meta.url)('react');

/** 연구 링크(ResearchLink)가 넘긴 이동 경로를 모은다. */
export const navigatedRoutes = [];
const chatStub = {
  AskAiButton: () => null,
  useChatActions: () => ({ navigateRoute: (href) => navigatedRoutes.push(href) }),
};

/** 펼침 상태(useState(false))를 처음부터 펼친 값으로 시작하게 한 React다. 펼친 뒤의 첫 화면을 그릴 때 쓴다. */
const expandedReact = { ...React, useState: (value) => React.useState(value === false ? true : value) };

/** 흐름도 그리기(MermaidDiagram)는 브라우저 스크립트라 받은 값만 남기는 빈 컴포넌트로 둔다. */
export function MermaidDiagram() {
  return null;
}

const loaded = new Map();
function load(entry, { expanded = false } = {}) {
  const key = `${entry}:${expanded}`;
  if (!loaded.has(key)) {
    loaded.set(key, loadTsxModule(entry, { stubs: {
      ...nextStubs,
      ...(expanded ? { react: expandedReact } : {}),
      'react/jsx-runtime': recordingRuntime,
      '@radix-ui/react-radio-group': radixRadioElements,
      '@/features/chat': chatStub,
      'components/diagrams/MermaidDiagram': { __esModule: true, default: MermaidDiagram },
    } }).default);
  }
  return loaded.get(key);
}

/** 실제 ResearchPanels를 주어진 탭으로 서버 렌더한다. */
export function renderResearchPanels(activeTab) {
  return renderRecorded(load('features/research/ui/ResearchPanels.tsx'), { activeTab });
}

/**
 * 연구 화면의 컴포넌트 하나(src 기준 경로)를 서버 렌더한다. expanded는 펼침 상태를 펼친 채로 시작한다.
 * effect는 돌지 않으므로 첫 렌더의 화면과 그때 연결된 핸들러만 본다.
 */
export function renderResearchPart(entry, props = {}, { expanded = false } = {}) {
  return renderRecorded(load(entry, { expanded }), props);
}

/** 기록된 요소 중 이름이 name인 컴포넌트 요소다. */
export const componentNamed = (name) => ({ type }) => typeof type === 'function' && type.name === name;
