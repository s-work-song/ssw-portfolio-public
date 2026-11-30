import { createRequire } from 'node:module';
import { loadTsxModule } from '../../../support/tsxModule.mjs';
import { agentExperiments } from '../../../../src/features/experiments/data/agentExperiments.ts';

const require = createRequire(import.meta.url);
const React = require('react');
const runtime = require('react/jsx-runtime');
const { renderToStaticMarkup } = require('react-dom/server');

/** 렌더 중 만들어진 요소(type·props)를 모은다. 핸들러와 속성을 실제 값으로 확인할 수 있다. */
let recorded = null;
const record = (create) => (type, props, key) => {
  recorded?.push({ type, props, key });
  return create(type, props, key);
};
const recordingRuntime = { ...runtime, jsx: record(runtime.jsx), jsxs: record(runtime.jsxs) };

/**
 * 첫 렌더가 고를 실험만 바꾼다. 갤러리는 처음 실험의 id·분류로 상태를 시작하므로, 그 두 초깃값을
 * 고를 실험의 값으로 바꿔 끼운다. 다른 상태의 초깃값은 그대로 둔다.
 */
let initial = null;
let selection = null;
const reactWithSelection = {
  ...React,
  useState: (value) => React.useState(selection && initial && value === initial.id ? selection.id
    : selection && initial && value === initial.category ? selection.category : value),
};

// next/link는 위 단계 node_modules의 다른 React 사본을 써서 여기서는 a 하나로 그린다. 이동 옵션은 속성으로 내보내지 않는다.
const LINK_OPTIONS = new Set(['prefetch', 'scroll', 'replace']);
const Link = ({ href, children, ...rest }) => React.createElement('a',
  { href: String(href), ...Object.fromEntries(Object.entries(rest).filter(([name]) => !LINK_OPTIONS.has(name))) }, children);

const loaded = new Map();
function galleryModule(experiments) {
  if (!loaded.has(experiments)) {
    loaded.set(experiments, loadTsxModule('features/experiments/ui/AgentExperimentGallery.tsx', { stubs: {
      react: reactWithSelection,
      'react/jsx-runtime': recordingRuntime,
      'next/link': { __esModule: true, default: Link },
      // 이미지 넘기기(Swiper)는 CSS를 패키지 경로로 불러와 노드에서 읽지 못한다. 넘기기 자체는 따로 검사한다.
      'features/projects/ui/ProjectMediaCarousel': { __esModule: true, default: () => null },
      ...(experiments ? { 'features/experiments/data/agentExperiments': experiments } : {}),
    } }).default);
  }
  return loaded.get(experiments);
}

function draw(Gallery) {
  recorded = [];
  try {
    const html = renderToStaticMarkup(React.createElement(Gallery));
    const elements = recorded;
    return { html, elements, find: (predicate) => elements.find(predicate), filter: (predicate) => elements.filter(predicate) };
  } finally {
    recorded = null;
  }
}

/**
 * 실제 AgentExperimentGallery를 서버 렌더로 그린다. experimentId를 주면 그 실험을 고른 첫 화면이다.
 * experiments는 데이터 모듈(agentExperiments.ts) 대신 쓸 내보내기 객체다(자리표시자처럼 실제 목록에 없는 경우).
 * effect는 돌지 않으므로 첫 렌더의 화면과 그때 연결된 핸들러만 본다.
 */
export function renderAgentExperimentGallery(experimentId, { experiments } = {}) {
  const Gallery = galleryModule(experiments);
  selection = null;
  const first = draw(Gallery);
  initial = {
    id: first.html.match(/data-active-experiment-id="([^"]*)"/u)?.[1],
    category: first.html.match(/data-active-experiment-category="([^"]*)"/u)?.[1],
  };
  if (!experimentId || experimentId === initial.id) return first;
  const list = experiments?.agentExperiments ?? agentExperiments;
  const target = list.find((item) => item.id === experimentId);
  if (!target) throw new Error(`${experimentId} 실험이 없습니다.`);
  selection = { id: target.id, category: target.category };
  try {
    return draw(Gallery);
  } finally {
    selection = null;
  }
}
