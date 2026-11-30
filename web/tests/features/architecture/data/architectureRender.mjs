import { createRequire } from 'node:module';
import { loadSiteModule, renderRecorded } from '../../../support/recordedRender.mjs';

const require = createRequire(import.meta.url);
const React = require('react');

/** 받은 값만 남기는 이름 붙은 틀 컴포넌트다(하위 그림은 각 테스트가 따로 본다). */
export const named = (name) => Object.defineProperty(() => null, 'name', { value: name });
export const stubModule = (name) => ({ __esModule: true, default: named(name) });
/** 기록된 요소 중 이름이 같은 컴포넌트를 고른다. */
export const componentNamed = (name) => ({ type }) => typeof type === 'function' && type.name === name;

/**
 * 훅을 부르면 바로 실패하는 React다. 정적 HTML로만 그려야 하는 화면(클라이언트 상태·effect 없음)을
 * 이 React로 불러 그리면, 상태나 effect를 쓰기 시작한 순간 렌더가 깨진다.
 */
const staticReact = new Proxy(React, {
  get(target, key) {
    if (typeof key === 'string' && /^use[A-Z]/u.test(key)) {
      return () => { throw new Error(`정적 화면이 ${key}를 불렀습니다.`); };
    }
    return target[key];
  },
});

/**
 * 정적 화면 모듈을 훅 금지 React로 불러 서버 렌더하고, 렌더 중 fetch 호출과 innerHTML 주입이
 * 없었는지 함께 돌려준다.
 */
export function renderStatic(entry, { stubs = {}, props = {} } = {}) {
  const Component = loadSiteModule(entry, { react: staticReact, stubs }).default;
  const fetches = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (...args) => { fetches.push(args); return Promise.reject(new Error('fetch 금지')); };
  try {
    const view = renderRecorded(Component, props);
    const injected = view.filter(({ props: elementProps }) => elementProps && 'dangerouslySetInnerHTML' in elementProps);
    return { ...view, fetches, injected };
  } finally {
    globalThis.fetch = previousFetch;
  }
}

/** 요소의 자식 요소 목록(배열·단일·조각을 평평하게)이다. */
export function childElements(element) {
  const out = [];
  const visit = (node) => {
    if (Array.isArray(node)) node.forEach(visit);
    else if (node && typeof node === 'object' && 'props' in node) out.push(node);
  };
  visit(element?.props?.children);
  return out;
}

/** 렌더된 HTML에서 id 속성 값 목록이다. aria-labelledby 등이 실제 요소를 가리키는지 확인할 때 쓴다. */
export const htmlIds = (html) => new Set([...html.matchAll(/\sid="([^"]+)"/gu)].map(([, id]) => id));

const DIAGRAM_STUBS = {
  'components/diagrams/MermaidDiagram': stubModule('MermaidDiagram'),
  'features/architecture/diagrams/PortfolioDeploymentDiagram': stubModule('PortfolioDeploymentDiagram'),
  'features/architecture/diagrams/ECommerceDeploymentDiagram': stubModule('ECommerceDeploymentDiagram'),
  'features/architecture/diagrams/SharedInfrastructureDeploymentDiagram': stubModule('SharedInfrastructureDeploymentDiagram'),
};
const DIAGRAM_NAMES = Object.values(DIAGRAM_STUBS).map(({ default: component }) => component.name);
let Carousel;

/**
 * 배포 캐러셀이 주어진 배포 그림을 첫 슬라이드로 받았을 때 그리는 그림 부품(이름과 받은 값)을 돌려준다.
 * 캐러셀은 처음에 첫 슬라이드만 그리므로 그림 하나만 나온다.
 */
export function carouselDiagramFor(diagram) {
  Carousel ??= loadSiteModule('features/architecture/ui/DeploymentDiagramCarousel.tsx', { stubs: DIAGRAM_STUBS }).default;
  const rendered = renderRecorded(Carousel, { diagrams: [diagram] })
    .filter(({ type }) => typeof type === 'function' && DIAGRAM_NAMES.includes(type.name));
  if (rendered.length !== 1) throw new Error(`그림이 ${rendered.length}개 그려졌습니다.`);
  return { name: rendered[0].type.name, props: rendered[0].props };
}
