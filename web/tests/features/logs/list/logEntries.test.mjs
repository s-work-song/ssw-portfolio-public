import { act, browserWindow, mountClient, waitInAct } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, beforeEach, test } from 'node:test';
import { loadTsxModule } from '../../../support/tsxModule.mjs';
import { nextStubs } from '../../../support/recordedRender.mjs';
import { logListReturnHref, readLogListReturn, rememberLogListReturn } from '../../../../src/features/logs/navigation/logListReturn.ts';

/**
 * 기록 목록의 조건·조회·카드 전환 훅과 목록 화면을 실제 클라이언트 렌더로 돌린다.
 * 기록 API는 가짜 fetch로 대신하고, 캐시·취소는 실제 logApi를 쓴다.
 */
const React = createRequire(import.meta.url)('react');
const API = 'https://logs.example.test';
const originalBase = process.env.NEXT_PUBLIC_RAG_API_BASE_URL;
before(() => { process.env.NEXT_PUBLIC_RAG_API_BASE_URL = `${API}/`; });
after(() => {
  if (originalBase === undefined) delete process.env.NEXT_PUBLIC_RAG_API_BASE_URL;
  else process.env.NEXT_PUBLIC_RAG_API_BASE_URL = originalBase;
});

const POSTS = [
  { slug: 'design-notes', title: '설계 메모', tags: ['설계'], summary: '설계', recommendedOrder: 2 },
  { slug: 'ai-retro', title: 'AI 설계 회고', tags: ['AI', '설계'], summary: 'AI', recommendedOrder: 1 },
  { slug: 'testing', title: '테스트', tags: ['테스트'], summary: '테스트' },
];

/** 가짜 기록 API다. 요청마다 주소·취소 신호를 남기고, hold가 켜진 검색어는 테스트가 풀 때까지 기다린다. */
const api = { calls: [], hold: new Set(), release: new Map() };
const json = (payload) => new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
async function fakeFetch(url, { signal } = {}) {
  const query = url.searchParams.get('q') ?? '';
  const call = { query, view: url.searchParams.get('view') ?? 'all', signal };
  api.calls.push(call);
  if (api.hold.has(query)) {
    await new Promise((resolve, reject) => {
      api.release.set(query, resolve);
      signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
    });
  }
  const posts = query ? POSTS.filter(({ title }) => title.includes(query)) : POSTS;
  return json({ posts, total: posts.length, availableTags: ['설계', 'AI', '테스트'] });
}
const callsFor = (query) => api.calls.filter((call) => call.query === query);

/** 가짜 창의 주소를 바꾼다. replaceState도 주소에 반영한다. */
function setLocation(path) {
  const url = new URL(path, 'http://localhost');
  Object.assign(browserWindow.location, { href: url.href, pathname: url.pathname, search: url.search, hash: url.hash });
}
browserWindow.history.replaceState = (state, unused, next) => {
  browserWindow.history.state = state;
  setLocation(next);
};

beforeEach((t) => {
  api.calls.length = 0;
  api.hold.clear();
  api.release.clear();
  setLocation('/about-me/log/');
  browserWindow.history.state = null;
  t.mock.method(globalThis, 'fetch', fakeFetch);
});

/** 상태 갱신이 타이머·프레임·응답으로 이어지는 동안 짧게 나눠 기다린다(act 한 번은 이어지는 갱신을 끝까지 흘리지 않는다). */
async function settle(ms) {
  for (let waited = 0; waited < ms; waited += 50) await waitInAct(50);
}

/** 훅 결과를 바깥에서 읽고 props를 바꿔 다시 그리게 하는 틀이다. */
function probe(useHook) {
  const view = { current: null, setProps: null };
  function Probe(initialProps) {
    const [props, setProps] = React.useState(initialProps);
    view.setProps = setProps;
    view.current = useHook(props);
    return null;
  }
  return { view, Probe };
}

test('같은 조건은 캐시를 쓰고, 연속 검색은 앞 요청을 취소하며, 새로고침은 다시 묻는다', async () => {
  const { useLogListFetch } = loadTsxModule('features/logs/list/useLogListFetch.ts');
  const { view, Probe } = probe((props) => useLogListFetch(props));
  const mounted = await mountClient(React.createElement(Probe, { ready: true, viewMode: 'all', appliedQuery: '', initialList: null }));
  await waitInAct(10);
  assert.equal(callsFor('').length, 1);
  assert.equal(view.current.isLoading, false);
  assert.equal(view.current.posts.length, 3);

  // 앞 검색이 끝나기 전에 다음 검색이 오면 앞 요청은 취소되고 화면은 마지막 검색 결과만 보인다.
  api.hold.add('설계');
  await act(() => view.setProps((props) => ({ ...props, appliedQuery: '설계' })));
  await waitInAct(10);
  assert.equal(callsFor('설계').length, 1);
  assert.equal(view.current.isLoading, true);
  await act(() => view.setProps((props) => ({ ...props, appliedQuery: 'AI' })));
  await waitInAct(10);
  assert.equal(callsFor('설계')[0].signal.aborted, true);
  assert.equal(view.current.isLoading, false);
  assert.equal(view.current.loadError, null);
  assert.deepEqual(view.current.posts.map(({ slug }) => slug), ['ai-retro']);

  // 같은 조건(앞뒤 공백 무시)으로 돌아오면 다시 묻지 않는다.
  await act(() => view.setProps((props) => ({ ...props, appliedQuery: ' ' })));
  await waitInAct(10);
  assert.equal(callsFor('').length, 1);
  assert.equal(view.current.posts.length, 3);

  // 새로고침은 캐시를 무효로 하고 같은 조건으로 다시 묻는다.
  await act(() => view.current.refreshLogs());
  await waitInAct(10);
  assert.equal(callsFor('').length, 2);
  assert.equal(view.current.isLoading, false);
  await mounted.unmount();
});

test('한글 조합 중에는 검색을 적용하지 않고, 조합이 끝나고 입력이 멈춘 뒤 적용한다', async () => {
  const { useLogQueryFilters } = loadTsxModule('features/logs/list/useLogQueryFilters.ts');
  const { view, Probe } = probe(() => useLogQueryFilters());
  const mounted = await mountClient(React.createElement(Probe, {}));
  await waitInAct(40);
  assert.equal(view.current.isLocationStateReady, true);

  await act(() => view.current.startComposition());
  await act(() => view.current.changeQuery('ㄱ'));
  await act(() => view.current.changeQuery('기로'));
  await waitInAct(400);
  assert.equal(view.current.query, '기로');
  assert.equal(view.current.appliedQuery, '');

  await act(() => view.current.endComposition('기록'));
  await waitInAct(100);
  assert.equal(view.current.appliedQuery, '');
  await waitInAct(250);
  assert.equal(view.current.appliedQuery, '기록');

  // 검색 단추는 기다리지 않고 바로 적용한다.
  await act(() => view.current.submitSearch('회고'));
  assert.equal(view.current.appliedQuery, '회고');
  await mounted.unmount();
});

test('연 글에서 목록으로 돌아오면 조건을 되살리고, 조회와 카드 배치가 끝난 뒤에만 그 카드로 돌아간다', async () => {
  // 목록에서 글을 열 때 남긴 복귀 주소로 돌아온다.
  setLocation('/about-me/log/?q=%EC%84%A4%EA%B3%84&tag=%EC%84%A4%EA%B3%84&view=recommended');
  rememberLogListReturn(browserWindow, 'ai-retro');
  const entry = readLogListReturn(browserWindow);
  setLocation(logListReturnHref(entry));

  const returns = [];
  const LogEntries = loadTsxModule('features/logs/list/LogEntries.tsx', { stubs: {
    ...nextStubs,
    'next/dynamic': { __esModule: true, default: () => () => null },
    '@/features/chat': { AskAiButton: () => null },
    'features/logs/navigation/useLogListReturn': {
      useLogListReturn: (ready, mode, slugs) => { returns.push({ ready, mode, slugs: [...slugs] }); },
    },
  } }).default;
  const mounted = await mountClient(React.createElement(LogEntries, { initialList: null }));
  assert.equal(returns.at(-1).ready, false);
  await settle(1000);

  const last = returns.at(-1);
  assert.equal(last.ready, true);
  // 목록이 도착해도 카드가 들어오는 동안에는 기다린다.
  assert.ok(returns.some(({ ready, slugs }) => !ready && slugs.length === last.slugs.length));
  assert.equal(last.mode, 'list');
  // 검색어(설계)와 태그(설계)로 거른 글을 추천 순서대로 놓는다.
  assert.deepEqual(last.slugs, ['ai-retro', 'design-notes']);
  assert.deepEqual(api.calls.map(({ query, view }) => [query, view]), [['설계', 'recommended']]);
  // 되살린 조건은 주소에 그대로 남는다.
  assert.equal(new URLSearchParams(browserWindow.location.search).get('view'), 'recommended');
  assert.deepEqual(new URLSearchParams(browserWindow.location.search).getAll('tag'), ['설계']);
  // 카드는 같은 읽기 링크(글 주소)로 이어진다.
  const anchors = [];
  const walk = (node) => {
    if (node.nodeName === 'A') anchors.push(node.getAttribute('href'));
    node.childNodes.forEach(walk);
  };
  walk(mounted.container);
  assert.deepEqual([...new Set(anchors)], ['/about-me/log/ai-retro/', '/about-me/log/design-notes/']);
  await mounted.unmount();
});
