import { act, browserWindow, mountClient, waitInAct } from '../../../support/clientRender.mjs';
import { createRequire } from 'node:module';
import { loadTsxModule } from '../../../support/tsxModule.mjs';
import * as readingPosition from '../../../../src/features/logs/detail/logReadingPosition.ts';
import * as listReturn from '../../../../src/features/logs/navigation/logListReturn.ts';

/**
 * 기록 상세(LogDetailClient)를 실제 클라이언트 렌더로 돌리는 틀이다.
 *
 * 본문 조회(getPortfolioLog)만 테스트가 응답 시점을 정하는 가짜로 두고, 읽기 위치·목록 복귀 모듈은
 * 테스트 파일이 불러온 것과 같은 인스턴스를 넘겨 모듈 상태(새 글 열기 요청·복귀 전달값)를 함께 본다.
 * next/link는 받은 href·onNavigate·onClick을 남기는 기본 a 태그로 그린다.
 */
const React = createRequire(import.meta.url)('react');

/** 창의 스크롤 호출과 history.back 호출을 남긴다. */
export const scrolls = [];
export const historyBacks = [];
browserWindow.scrollTo = (options) => { scrolls.push(options); };
browserWindow.history.back = () => { historyBacks.push(true); };

/** 가짜 창의 주소를 바꾼다. replaceState도 상태와 주소에 반영한다. */
export function setLocation(path) {
  const url = new URL(path, 'http://localhost');
  Object.assign(browserWindow.location, { href: url.href, pathname: url.pathname, search: url.search, hash: url.hash });
}
browserWindow.history.replaceState = (state, unused, next) => {
  browserWindow.history.state = state;
  setLocation(next);
};

/** 마지막으로 비운 뒤 그려진 링크들이다(href·onNavigate·onClick·prefetch). */
export const links = [];
const Link = ({ href, children, onNavigate, prefetch, ...rest }) => {
  links.push({ href: String(href), onNavigate, onClick: rest.onClick, prefetch });
  return React.createElement('a', { href: String(href), ...rest }, children);
};

/** slug마다 응답을 기다리는 본문 요청이다. 테스트가 respond·fail로 끝낸다. */
const requests = new Map();
const realLogApi = loadTsxModule('features/logs/api/logApi.ts');
const logApi = {
  ...realLogApi,
  getPortfolioLog: (slug) => new Promise((resolve, reject) => { requests.set(slug, { resolve, reject }); }),
  getRecentPortfolioLogDetail: () => null,
  invalidatePortfolioLogCache() {},
  rememberInitialLogDetail() {},
};

const LogDetailClient = loadTsxModule('features/logs/detail/LogDetailClient.tsx', { stubs: {
  'next/link': { __esModule: true, default: Link },
  'features/logs/api/logApi': logApi,
  'features/logs/detail/logReadingPosition': readingPosition,
  'features/logs/navigation/logListReturn': listReturn,
} }).default;

/** 새로 연 글처럼 상태를 비운다. */
export function resetDetail() {
  scrolls.length = 0;
  historyBacks.length = 0;
  links.length = 0;
  requests.clear();
  browserWindow.history.state = null;
  readingPosition.requestLogReadingStart('');
}

/** 본문·관련 글을 가진 상세 응답이다. */
export function detailFor(slug, related = []) {
  return {
    post: { slug, title: `${slug} 제목`, date: '', tags: [], summary: '', content: '# 첫 소제목\n\n본문 문단' },
    relatedPosts: related.map((relatedSlug) => ({ slug: relatedSlug, title: `${relatedSlug} 제목`, tags: [], summary: '' })),
  };
}

/** act 안의 상태 갱신은 act가 끝날 때 커밋되므로, 커밋 뒤 effect가 예약한 프레임까지 한 번 더 흘린다. */
export async function settle() {
  await waitInAct(20);
  await waitInAct(50);
}

/** 기다리던 본문 요청에 응답하고, 이어지는 렌더·프레임까지 흘려보낸다. */
export async function respond(slug, detail = detailFor(slug)) {
  await waitInAct(10);
  links.length = 0;
  requests.get(slug).resolve(detail);
  await settle();
}

export async function fail(slug, error = new Error('기록을 불러오지 못했습니다.')) {
  await waitInAct(10);
  links.length = 0;
  requests.get(slug).reject(error);
  await settle();
}

/** slug를 바꿀 수 있는 상세 화면을 마운트한다. */
export async function mountDetail(slug) {
  const control = { setSlug: null };
  function Host({ initialSlug }) {
    const [current, setCurrent] = React.useState(initialSlug);
    React.useEffect(() => { control.setSlug = setCurrent; }, []);
    return React.createElement(LogDetailClient, { slug: current });
  }
  const mounted = await mountClient(React.createElement(Host, { initialSlug: slug }));
  await settle();
  return {
    container: mounted.container,
    unmount: mounted.unmount,
    setSlug: async (next) => {
      await act(() => control.setSlug(next));
      await settle();
    },
  };
}

/** 마운트된 DOM에서 조건에 맞는 노드를 모두 모은다. */
export function findNodes(root, predicate) {
  const found = [];
  const walk = (node) => {
    if (predicate(node)) found.push(node);
    node.childNodes.forEach(walk);
  };
  walk(root);
  return found;
}
