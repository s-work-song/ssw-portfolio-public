import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isLogListSettled, LOG_LIST_TRANSITION_MS, logListItemPhase, planLogListTransition, settledLogList,
} from '../../../../src/features/logs/list/logListTransition.ts';

const posts = (...slugs) => slugs.map((slug) => ({ slug }));
const slugs = (list) => list.map(({ slug }) => slug);
const names = (set) => [...set].sort();

/** 계획을 시간 순서대로 끝까지 적용하며 단계마다 상태를 남긴다('frame'은 0ms 다음으로 친다). */
function run(current, plan) {
  let state = { ...settledLogList(current), ...plan.start };
  const timeline = [{ at: 0, state }];
  const order = (step) => (step.after === 'frame' ? 1 : step.after);
  for (const step of [...plan.steps].sort((a, b) => order(a) - order(b))) {
    state = { ...state, ...step.patch };
    timeline.push({ at: step.after, state, endViewModeFade: Boolean(step.endViewModeFade) });
  }
  return timeline;
}

test('들어오기만: 접힌 채 끼운 뒤 다음 프레임에 펼치고, 정리되면 새 목록만 남는다', () => {
  const current = posts('a', 'b');
  const target = posts('a', 'new', 'b');
  const timeline = run(current, planLogListTransition({ current, target, viewModeChanged: false, instant: false }));
  const [start, frame, slide, end] = timeline;
  assert.deepEqual(slugs(start.state.rendered), ['a', 'b', 'new']);
  assert.deepEqual(names(start.state.collapsed), ['new']);
  assert.deepEqual(names(start.state.longPhase), ['new']);
  assert.equal(frame.at, 'frame');
  assert.equal(frame.state.collapsed.size, 0);
  assert.equal(slide.at, LOG_LIST_TRANSITION_MS.enterOnlySlide);
  assert.equal(slide.state.hidden.size, 0);
  assert.equal(end.at, LOG_LIST_TRANSITION_MS.result);
  assert.deepEqual(slugs(end.state.rendered), ['a', 'new', 'b']);
  assert.equal(isLogListSettled(end.state, target), true);
  assert.equal(isLogListSettled(start.state, target), false);
});

test('나가기만: 흐린 뒤 접고 정리한다', () => {
  const current = posts('a', 'gone', 'b');
  const target = posts('a', 'b');
  const timeline = run(current, planLogListTransition({ current, target, viewModeChanged: false, instant: false }));
  assert.deepEqual(timeline.map(({ at }) => at), [0, LOG_LIST_TRANSITION_MS.exitOnlyFade, LOG_LIST_TRANSITION_MS.result]);
  assert.deepEqual(names(timeline[0].state.hidden), ['gone']);
  assert.equal(timeline[0].state.collapsed.size, 0);
  assert.deepEqual(names(timeline[1].state.collapsed), ['gone']);
  assert.deepEqual(slugs(timeline[2].state.rendered), ['a', 'b']);
});

test('섞임: 나갈 카드를 먼저 접고 새 목록으로 바꾼 뒤 들어올 카드만 움직인다(긴 시간표 없음)', () => {
  const current = posts('a', 'gone');
  const target = posts('new', 'a');
  const timeline = run(current, planLogListTransition({ current, target, viewModeChanged: false, instant: false }));
  const ms = LOG_LIST_TRANSITION_MS;
  assert.deepEqual(timeline.map(({ at }) => at), [0, ms.mixedFade, ms.mixedFade + ms.mixedSlide, ms.result]);
  assert.equal(timeline[0].state.longPhase.size, 0);
  assert.deepEqual(names(timeline[0].state.animating), ['gone', 'new']);
  assert.deepEqual(names(timeline[1].state.collapsed), ['gone']);
  assert.deepEqual(slugs(timeline[2].state.rendered), ['new', 'a']);
  assert.deepEqual(names(timeline[2].state.animating), ['new']);
  assert.equal(isLogListSettled(timeline[3].state, target), true);
});

test('모션 줄이기·같은 목록은 곧바로 정리하고, 보기 방식 전환은 다음 프레임에 흐림을 끝낸다', () => {
  const current = posts('a', 'b');
  for (const plan of [
    planLogListTransition({ current, target: posts('b', 'c'), viewModeChanged: false, instant: true }),
    planLogListTransition({ current, target: posts('a', 'b'), viewModeChanged: false, instant: false }),
  ]) {
    assert.deepEqual(plan.steps, []);
    assert.equal(plan.start.animating.size + plan.start.hidden.size + plan.start.collapsed.size + plan.start.longPhase.size, 0);
  }
  const switched = planLogListTransition({ current, target: posts('b', 'a'), viewModeChanged: true, instant: false });
  assert.deepEqual(slugs(switched.start.rendered), ['b', 'a']);
  assert.deepEqual(switched.steps.map(({ after, endViewModeFade }) => [after, endViewModeFade]), [['frame', true]]);
});

test('카드 단계 표시는 상태의 집합을 그대로 읽는다', () => {
  const state = { ...settledLogList(posts('a')), animating: new Set(['a']), collapsed: new Set(['a']) };
  assert.deepEqual(logListItemPhase(state, 'a'), { animating: true, longPhase: false, hidden: false, collapsed: true });
  assert.deepEqual(logListItemPhase(state, 'b'), { animating: false, longPhase: false, hidden: false, collapsed: false });
});
