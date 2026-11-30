import { createRequire } from 'node:module';
import { loadTsxModule } from './tsxModule.mjs';

const require = createRequire(import.meta.url);
const React = require('react');
const runtime = require('react/jsx-runtime');
const { renderToStaticMarkup } = require('react-dom/server');

/** 렌더 중 만들어진 요소(type·props·key)를 모은다. 핸들러·속성·key를 실제 값으로 확인할 수 있다. */
let recorded = null;
const record = (create) => (type, props, key) => {
  recorded?.push({ type, props, key });
  return create(type, props, key);
};
/** loadTsxModule의 stubs['react/jsx-runtime']에 넣으면 그 모듈이 만드는 요소가 기록된다. */
export const recordingRuntime = { ...runtime, jsx: record(runtime.jsx), jsxs: record(runtime.jsxs) };

// next/link·next/image는 위 단계 node_modules의 다른 React 사본을 써서 여기서는 기본 태그로 그린다.
// 이동·최적화 옵션은 HTML 속성으로 내보내지 않는다.
const withoutOptions = (props, names) => Object.fromEntries(Object.entries(props).filter(([name]) => !names.has(name)));
const LINK_OPTIONS = new Set(['prefetch', 'scroll', 'replace']);
const IMAGE_OPTIONS = new Set(['fill', 'priority', 'quality', 'placeholder', 'blurDataURL', 'unoptimized', 'loader']);
/** 실제 next 모듈 대신 쓸 stubs다. */
export const nextStubs = {
  'next/link': { __esModule: true, default: ({ href, children, ...rest }) =>
    React.createElement('a', { href: String(href), ...withoutOptions(rest, LINK_OPTIONS) }, children) },
  'next/image': { __esModule: true, default: ({ src, ...rest }) =>
    React.createElement('img', { src: typeof src === 'string' ? src : src.src, ...withoutOptions(rest, IMAGE_OPTIONS) }) },
};

/**
 * 컴포넌트를 서버 렌더로 한 번 그리고, 그 HTML과 기록된 요소를 돌려준다.
 * effect는 돌지 않으므로 첫 렌더의 화면과 그때 연결된 핸들러만 본다.
 */
export function renderRecorded(Component, props = {}) {
  recorded = [];
  try {
    const html = renderToStaticMarkup(React.createElement(Component, props));
    const elements = recorded;
    return {
      html,
      elements,
      /** 조건에 맞는 첫 요소(type·props·key)다. */
      find: (predicate) => elements.find(predicate),
      filter: (predicate) => elements.filter(predicate),
    };
  } finally {
    recorded = null;
  }
}

/** Swiper 컴포넌트는 위 단계 node_modules의 다른 React 사본을 써서, 받은 값만 남기고 자식을 그대로 그리는 틀로 둔다. */
export function Swiper({ children }) {
  return React.createElement('div', null, children);
}
export function SwiperSlide({ children }) {
  return React.createElement('div', null, children);
}
export const swiperStubs = {
  'swiper/react': { Swiper, SwiperSlide },
  'swiper/modules': new Proxy({}, { get: (_, name) => (typeof name === 'string' ? { name } : undefined) }),
};

// Radix 부품도 같은 까닭으로 받은 값을 남기고 자식만 그리는 틀로 둔다(asChild 부품은 자식이 곧 DOM이다).
const passThrough = (name) => Object.defineProperty(({ children }) => children ?? null, 'name', { value: name });
/** 라디오 그룹(경력 연표·배경음악 등이 쓰는 공용 RadioGroup)은 받은 값을 남기고 자기 태그로만 그린다. */
const withoutChildren = (props) => Object.fromEntries(Object.entries(props).filter(([name]) => name !== 'asChild' && name !== 'children'));
export const radixRadioElements = {
  Root: (props) => React.createElement('div', withoutChildren(props), props.children),
  Item: (props) => React.createElement('button', withoutChildren(props), props.children),
};
const radixStubs = {
  '@radix-ui/react-radio-group': radixRadioElements,
  '@radix-ui/react-tabs': { Root: passThrough('TabsRoot'), List: passThrough('TabsList'), Trigger: passThrough('TabsTrigger'), Content: passThrough('TabsContent') },
  '@radix-ui/react-dialog': Object.fromEntries(['Root', 'Portal', 'Overlay', 'Content', 'Title', 'Description', 'Close']
    .map((part) => [part, passThrough(`Dialog${part}`)])),
};

/**
 * 사이트 모듈(src 기준 경로)을 화면 검사용 틀과 함께 불러온다. 채팅·테마·경로는 빈 값으로, next 모듈·Swiper·Radix는
 * 위 틀로, 기록 목록 조회는 빈 목록으로 대신한다. react를 주면 그 모듈들이 그 React(상태 초깃값을 바꾼 것 등)를 쓴다.
 * stubs를 주면 그 모듈(src 기준 경로나 import 문자열)을 주어진 값으로 대신한다(무거운 하위 그림을 기록용 틀로 바꿀 때).
 */
export function loadSiteModule(entry, { pathname = '/', motion = 'off', react, stubs = {} } = {}) {
  const inert = () => new Proxy({}, { get: () => () => undefined });
  const themeModule = loadTsxModule('features/settings/state/ThemeContext.tsx');
  return loadTsxModule(entry, { stubs: {
    ...nextStubs,
    ...swiperStubs,
    ...radixStubs,
    ...(react ? { react } : {}),
    'react/jsx-runtime': recordingRuntime,
    'next/navigation': { usePathname: () => pathname, useRouter: inert, useSearchParams: () => new URLSearchParams() },
    '@/features/chat': { AskAiButton: () => null, useChatActions: inert },
    'features/logs/api/logStatic': { loadStaticLogList: async () => null, loadStaticLogDetail: async () => null },
    'features/settings/state/ThemeContext': { ...themeModule,
      useTheme: () => new Proxy({ motion, mode: 'light', pageTransition: 'none' }, { get: (target, key) => (key in target ? target[key] : () => undefined) }) },
    ...stubs,
  } });
}

/**
 * 사이트 페이지(src 기준 경로, 예: 'app/about-me/page.tsx')를 loadSiteModule의 틀로 서버 렌더한다.
 * 페이지가 보여 주는 글과 구조만 볼 때 쓴다. 서버 컴포넌트(async 페이지)도 그리므로 늘 Promise를 돌려준다.
 */
export async function renderSitePage(entry, { pathname = '/', props = {} } = {}) {
  const page = loadSiteModule(entry, { pathname }).default;
  recorded = [];
  try {
    // 서버 컴포넌트는 먼저 불러 요소 트리를 받고, 그 트리를 그린다.
    const tree = page.constructor.name === 'AsyncFunction' ? await page(props) : React.createElement(page, props);
    const html = renderToStaticMarkup(tree);
    const elements = recorded;
    return { html, elements, find: (predicate) => elements.find(predicate), filter: (predicate) => elements.filter(predicate) };
  } finally {
    recorded = null;
  }
}
