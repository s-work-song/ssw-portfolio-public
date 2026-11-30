import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterLogPosts, isLogCardHash, logCardHashSlug, logListLocationHref, logListRequestKey, readLogListLocation,
  shouldApplySearchLater, toggleLogTag, withoutLogMapSelection,
} from '../../../../src/features/logs/list/logListQuery.ts';

const post = (slug, tags, recommendedOrder) => ({ slug, title: slug, tags, summary: '', recommendedOrder });

test('주소 쿼리에서 검색어·태그·추천 순서·관계도 표시를 되살리고 같은 태그는 한 번만 친다', () => {
  assert.deepEqual(readLogListLocation('?q=AI&tag=%EC%84%A4%EA%B3%84&tag=&tag=%EC%84%A4%EA%B3%84&tag=AI&view=recommended&layout=map'), {
    displayMode: 'map', viewMode: 'recommended', selectedTags: ['설계', 'AI'], query: 'AI',
  });
  assert.deepEqual(readLogListLocation(''), { displayMode: 'list', viewMode: 'all', selectedTags: [], query: '' });
  // 모르는 값은 기본값으로 둔다.
  assert.deepEqual(readLogListLocation('?view=popular&layout=grid'), { displayMode: 'list', viewMode: 'all', selectedTags: [], query: '' });
});

test('조건을 주소에 되쓰면 다시 읽어도 같고, 다른 쿼리와 해시는 남긴다', () => {
  const state = { displayMode: 'map', viewMode: 'recommended', selectedTags: ['설계', 'AI'], query: '한글 검색' };
  const href = logListLocationHref('https://example.test/about-me/log/?utm=1&tag=old&mapTag=AI#log-entries', state);
  const url = new URL(href, 'https://example.test');
  assert.equal(url.pathname, '/about-me/log/');
  assert.equal(url.hash, '#log-entries');
  assert.equal(url.searchParams.get('utm'), '1');
  assert.equal(url.searchParams.get('mapTag'), 'AI');
  assert.deepEqual(readLogListLocation(url.search), state);

  const empty = logListLocationHref(`https://example.test${href}`, { displayMode: 'list', viewMode: 'all', selectedTags: [], query: '' });
  assert.equal(empty, '/about-me/log/?utm=1&mapTag=AI#log-entries');
});

test('관계도 선택은 빈 결과이거나 보기를 바꿀 때만 지운다', () => {
  const href = 'https://example.test/about-me/log/?layout=map&mapTag=AI&mapPost=one&q=x';
  const state = { displayMode: 'map', viewMode: 'all', selectedTags: [], query: 'x' };
  assert.match(logListLocationHref(href, state, false), /mapTag=AI&mapPost=one/u);
  const cleared = new URL(logListLocationHref(href, state, true), 'https://example.test');
  assert.equal(cleared.searchParams.has('mapTag'), false);
  assert.equal(cleared.searchParams.has('mapPost'), false);
  assert.equal(cleared.searchParams.get('q'), 'x');
  assert.equal(withoutLogMapSelection(href), '/about-me/log/?layout=map&q=x');
});

test('태그를 여러 개 고르면 하나라도 붙은 글을 보이고, 추천 순서는 번호 순(번호 없는 글은 뒤)이다', () => {
  const posts = [post('a', ['설계']), post('b', ['AI'], 2), post('c', ['회고'], 1), post('d', undefined), post('e', ['AI', '설계'])];
  assert.deepEqual(filterLogPosts(posts, [], 'all').map(({ slug }) => slug), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(filterLogPosts(posts, ['설계', 'AI'], 'all').map(({ slug }) => slug), ['a', 'b', 'e']);
  assert.deepEqual(filterLogPosts(posts, [], 'recommended').map(({ slug }) => slug), ['c', 'b', 'a', 'd', 'e']);
  // 원본 배열은 건드리지 않는다.
  assert.deepEqual(posts.map(({ slug }) => slug), ['a', 'b', 'c', 'd', 'e']);
});

test('같은 보기·검색어(앞뒤 공백 무시)·새로고침 횟수면 같은 요청이다', () => {
  assert.equal(logListRequestKey('all', ' AI ', 0), logListRequestKey('all', 'AI', 0));
  assert.notEqual(logListRequestKey('all', 'AI', 0), logListRequestKey('recommended', 'AI', 0));
  assert.notEqual(logListRequestKey('all', 'AI', 0), logListRequestKey('all', 'AI', 1));
  assert.notEqual(logListRequestKey('all', 'A I', 0), logListRequestKey('all', 'AI', 0));
});

test('한글 조합 중이거나 이미 적용한 검색어면 검색을 미루지 않는다', () => {
  assert.equal(shouldApplySearchLater('기록', '', false), true);
  assert.equal(shouldApplySearchLater('기록', '', true), false);
  assert.equal(shouldApplySearchLater('기록', '기록', false), false);
});

test('태그 토글과 카드 해시 판별', () => {
  assert.deepEqual(toggleLogTag(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(toggleLogTag(['a', 'b'], 'a'), ['b']);
  assert.equal(logCardHashSlug('#log-card-first-post'), 'first-post');
  assert.equal(logCardHashSlug('#log-card-'), null);
  assert.equal(logCardHashSlug('#log-entries'), null);
  assert.equal(isLogCardHash('#log-card-'), true);
  assert.equal(isLogCardHash('#log-entries'), false);
});
