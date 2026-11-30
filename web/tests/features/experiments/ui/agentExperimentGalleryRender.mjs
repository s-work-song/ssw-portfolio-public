import { createRequire } from 'node:module';
import { loadTsxModule } from '../../../support/tsxModule.mjs';
import { nextStubs, recordingRuntime, renderRecorded } from '../../../support/recordedRender.mjs';
import { agentExperiments } from '../../../../src/features/experiments/data/agentExperiments.ts';

const React = createRequire(import.meta.url)('react');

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

const loaded = new Map();
function galleryModule(experiments) {
  if (!loaded.has(experiments)) {
    loaded.set(experiments, loadTsxModule('features/experiments/ui/AgentExperimentGallery.tsx', { stubs: {
      ...nextStubs,
      react: reactWithSelection,
      'react/jsx-runtime': recordingRuntime,
      // 이미지 넘기기(Swiper)는 CSS를 패키지 경로로 불러와 노드에서 읽지 못한다. 넘기기 자체는 따로 검사한다.
      'features/projects/ui/ProjectMediaCarousel': { __esModule: true, default: () => null },
      ...(experiments ? { 'features/experiments/data/agentExperiments': experiments } : {}),
    } }).default);
  }
  return loaded.get(experiments);
}

/**
 * 실제 AgentExperimentGallery를 서버 렌더로 그린다. experimentId를 주면 그 실험을 고른 첫 화면이다.
 * experiments는 데이터 모듈(agentExperiments.ts) 대신 쓸 내보내기 객체다(자리표시자처럼 실제 목록에 없는 경우).
 * effect는 돌지 않으므로 첫 렌더의 화면과 그때 연결된 핸들러만 본다.
 */
export function renderAgentExperimentGallery(experimentId, { experiments } = {}) {
  const Gallery = galleryModule(experiments);
  selection = null;
  const first = renderRecorded(Gallery);
  initial = {
    id: first.html.match(/data-active-experiment-id="([^"]*)"/u)?.[1],
    category: first.html.match(/data-active-experiment-category="([^"]*)"/u)?.[1],
  };
  if (!experimentId || experimentId === initial.id) return first;
  const target = (experiments?.agentExperiments ?? agentExperiments).find((item) => item.id === experimentId);
  if (!target) throw new Error(`${experimentId} 실험이 없습니다.`);
  selection = { id: target.id, category: target.category };
  try {
    return renderRecorded(Gallery);
  } finally {
    selection = null;
  }
}
