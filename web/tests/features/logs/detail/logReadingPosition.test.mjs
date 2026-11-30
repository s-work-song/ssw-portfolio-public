import { browserWindow } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { requestLogReadingStart, scheduleLogReadingPosition } from '../../../../src/features/logs/detail/logReadingPosition.ts';
import { portfolioLogHref } from '../../../../src/features/logs/api/logApi.ts';
import { loadSiteModule, renderRecorded } from '../../../support/recordedRender.mjs';
import { detailFor, links, mountDetail, resetDetail, respond, scrolls, setLocation, settle } from './logDetailClientHarness.mjs';

const TO_TOP = { top: 0, left: 0, behavior: 'instant' };

function fixture(hash = '', target = null) {
  requestLogReadingStart('');
  const frames = new Map();
  const calls = [];
  const view = {
    location: { hash },
    document: { getElementById: (id) => id === 'log-section-2' ? target : null },
    requestAnimationFrame: (callback) => { frames.set(1, callback); return 1; },
    cancelAnimationFrame: (id) => frames.delete(id),
    scrollTo: (options) => calls.push(options),
  };
  const tick = () => {
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach((callback) => callback());
  };
  return { view, calls, tick };
}

test('일반 기록 열기는 본문 렌더 다음 프레임에 이전 스크롤을 즉시 초기화한다', () => {
  const { view, calls, tick } = fixture();
  requestLogReadingStart('current');
  scheduleLogReadingPosition(view, 'current');
  assert.deepEqual(calls, []);
  tick();
  assert.deepEqual(calls, [{ top: 0, left: 0, behavior: 'instant' }]);
});

test('소제목 바로가기는 맨 위로 보내지 않고 기존 앵커 이동과 초점을 보존한다', () => {
  const anchorCalls = [];
  const { view, calls, tick } = fixture('#log-section-2', {
    scrollIntoView: (options) => anchorCalls.push(['scroll', options]),
    focus: (options) => anchorCalls.push(['focus', options]),
  });
  scheduleLogReadingPosition(view, 'current');
  tick();
  assert.deepEqual(calls, []);
  assert.deepEqual(anchorCalls, [
    ['scroll', { behavior: 'smooth', block: 'center' }],
    ['focus', { preventScroll: true }],
  ]);
});

test('존재하지 않는 소제목 링크도 이전 글의 중간 위치에 남기지 않는다', () => {
  const { view, calls, tick } = fixture('#missing');
  requestLogReadingStart('current');
  scheduleLogReadingPosition(view, 'current');
  tick();
  assert.deepEqual(calls, [{ top: 0, left: 0, behavior: 'instant' }]);
});

test('본문 전환 또는 화면 이탈 시 예약한 스크롤을 취소한다', () => {
  const { view, calls, tick } = fixture();
  requestLogReadingStart('current');
  const cancel = scheduleLogReadingPosition(view, 'current');
  cancel();
  tick();
  assert.deepEqual(calls, []);
});

test('스크롤은 로딩 중이 아닌 현재 slug의 본문이 준비된 뒤 실행한다', async () => {
  resetDetail();
  setLocation('/about-me/log/current/');
  requestLogReadingStart('current');
  const view = await mountDetail('current');
  try {
    // 본문을 기다리는 동안에는 프레임이 지나도 위치를 건드리지 않는다.
    await settle();
    assert.deepEqual(scrolls, []);
    await respond('current');
    assert.deepEqual(scrolls, [TO_TOP]);

    // 다음 글로 바뀌면 이전 글 본문은 현재 slug의 본문이 아니므로, 새 본문이 올 때까지 기다린다.
    requestLogReadingStart('next');
    setLocation('/about-me/log/next/');
    await view.setSlug('next');
    await settle();
    assert.deepEqual(scrolls, [TO_TOP]);
    await respond('next');
    assert.deepEqual(scrolls, [TO_TOP, TO_TOP]);
    // 브라우저의 기본 복원 방식은 바꾸지 않는다.
    assert.equal(browserWindow.history.scrollRestoration, undefined);
  } finally {
    await view.unmount();
  }
});

test('상세의 관련 글은 읽기 링크라 눌러 연 글만 맨 위부터 보인다', async () => {
  resetDetail();
  setLocation('/about-me/log/current/');
  // 새 글 열기 요청 없이 연 상세(뒤로가기·직접 열기)는 위치를 덮어쓰지 않는다.
  const view = await mountDetail('current');
  try {
    await respond('current', detailFor('current', ['related-one']));
    assert.deepEqual(scrolls, []);
    const related = links.filter(({ href }) => href === portfolioLogHref('related-one'));
    assert.equal(related.length, 1);
    assert.equal(typeof related[0].onNavigate, 'function');
    assert.equal(related[0].onClick, undefined, '새 탭 열기와 구분되도록 클릭 대신 이동 시점에만 개입한다');

    related[0].onNavigate();
    setLocation(portfolioLogHref('related-one'));
    await view.setSlug('related-one');
    await respond('related-one');
    assert.deepEqual(scrolls, [TO_TOP]);
  } finally {
    await view.unmount();
  }
});

test('새 글 열기 요청이 없는 뒤로가기·앞으로가기는 복원 위치를 덮어쓰지 않는다', () => {
  const { view, calls, tick } = fixture();
  scheduleLogReadingPosition(view, 'current');
  tick();
  assert.deepEqual(calls, []);
  requestLogReadingStart('current');
  scheduleLogReadingPosition(view, 'current');
  tick();
  calls.length = 0;
  scheduleLogReadingPosition(view, 'current');
  tick();
  assert.deepEqual(calls, []);
});

test('이전 글의 늦은 렌더는 다음 글의 시작 위치 요청을 소비하지 않는다', () => {
  const { view, calls, tick } = fixture();
  requestLogReadingStart('next');
  scheduleLogReadingPosition(view, 'previous');
  tick();
  assert.deepEqual(calls, []);
  scheduleLogReadingPosition(view, 'next');
  tick();
  assert.deepEqual(calls, [{ top: 0, left: 0, behavior: 'instant' }]);
});

test('Strict Mode에서 취소 뒤 다시 예약해도 새 글 열기 요청을 보존한다', () => {
  const { view, calls, tick } = fixture();
  requestLogReadingStart('current');
  scheduleLogReadingPosition(view, 'current')();
  scheduleLogReadingPosition(view, 'current');
  tick();
  assert.deepEqual(calls, [{ top: 0, left: 0, behavior: 'instant' }]);
});

test('읽기 링크는 같은 탭 이동에서만 새 글 열기를 예약하고 스크롤·기본 동작은 건드리지 않는다', () => {
  const position = { requestLogReadingStart, scheduleLogReadingPosition };
  const returns = [];
  const LinkStub = Object.defineProperty((props) => props.children ?? null, 'name', { value: 'Link' });
  const LogReadingLink = loadSiteModule('features/logs/navigation/LogReadingLink.tsx', { stubs: {
    'next/link': { __esModule: true, default: LinkStub },
    'features/logs/detail/logReadingPosition': position,
    'features/logs/navigation/logListReturn': { rememberLogListReturn: (_window, slug) => returns.push(slug) },
  } }).default;
  const onClick = () => undefined;
  const link = renderRecorded(LogReadingLink, { slug: 'alpha-design', onClick, className: 'read' })
    .find(({ type }) => type === LinkStub);
  assert.equal(link.props.href, portfolioLogHref('alpha-design'));
  assert.equal(link.props.prefetch, false, '목록에 보이는 글을 미리 받지 않는다');
  assert.equal(link.props.onClick, onClick, '부르는 쪽 클릭 처리(관계도 위치 저장)는 그대로 넘긴다');
  assert.equal(link.props.scroll, undefined);
  // 새 탭 열기(Next의 onNavigate가 불리지 않음)에는 예약이 없다.
  const { view, calls, tick } = fixture();
  scheduleLogReadingPosition(view, 'alpha-design');
  tick();
  assert.deepEqual(calls, []);
  // 같은 탭 이동이면 목록 복귀 대상과 새 글 열기를 함께 기록해, 그 글을 열 때 맨 위부터 보인다.
  link.props.onNavigate();
  assert.deepEqual(returns, ['alpha-design']);
  scheduleLogReadingPosition(view, 'alpha-design');
  tick();
  assert.deepEqual(calls, [TO_TOP]);
});
