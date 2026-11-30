/**
 * 기록 목록이 바뀔 때 카드가 들어오고 나가는 전환을 정하는 순수 상태 기계다.
 *
 * 지금 그린 카드와 새로 보일 카드를 받아, 처음에 적용할 상태와 그 뒤 시간 순서대로 적용할
 * 단계(밀리초 뒤 또는 다음 그리기 프레임)를 계획으로 돌려준다. 타이머·프레임을 실제로 거는 일은
 * useLogListTransitions가 한다.
 *
 * - 나가기만: 흐려진 뒤(200ms) 접힌다.
 * - 들어오기만: 접힌 채 끼운 뒤 다음 프레임에 펼치고, 300ms 뒤 보인다.
 * - 섞임: 150ms 흐린 뒤 나갈 카드를 접고, 350ms에 새 목록으로 바꿔 들어올 카드만 움직인다.
 * - 모두 500ms에 새 목록으로 정리한다. 모션 줄이기·카드 이동 해시·보기 방식 전환은 곧바로 정리한다.
 */

export type LogListItemPhases = {
  /** 움직이는 중인 카드 */
  animating: ReadonlySet<string>;
  /** 흐려진(보이지 않는) 카드 */
  hidden: ReadonlySet<string>;
  /** 높이가 접힌 카드 */
  collapsed: ReadonlySet<string>;
  /** 한쪽만 바뀌어 긴 시간표로 움직이는 카드 */
  longPhase: ReadonlySet<string>;
};

export type LogListTransitionState<T> = LogListItemPhases & { rendered: readonly T[] };

export type LogListTransitionStep<T> = {
  /** 앞 단계가 아니라 계획 시작부터 센 시간(ms), 또는 다음 그리기 프레임 */
  after: number | "frame";
  patch: Partial<LogListTransitionState<T>>;
  /** 보기 방식 전환의 흐림을 끝낼 때다. */
  endViewModeFade?: boolean;
};

export type LogListTransitionPlan<T> = {
  start: Partial<LogListTransitionState<T>>;
  steps: LogListTransitionStep<T>[];
};

export const LOG_LIST_TRANSITION_MS = {
  result: 500,
  exitOnlyFade: 200,
  enterOnlySlide: 300,
  mixedFade: 150,
  mixedSlide: 200,
} as const;

const none = (): ReadonlySet<string> => new Set<string>();

/** 새 목록으로 정리된 상태다(움직임 없음). */
export function settledLogList<T>(posts: readonly T[]): LogListTransitionState<T> {
  return { rendered: posts, animating: none(), hidden: none(), collapsed: none(), longPhase: none() };
}

export function planLogListTransition<T extends { slug: string }>({
  current,
  target,
  viewModeChanged,
  instant,
}: {
  current: readonly T[];
  target: readonly T[];
  /** 보기 방식(전체·추천 순서)이 바뀌었는지. 이때는 흐림 연출이 따로 있어 곧바로 바꾼다. */
  viewModeChanged: boolean;
  /** 모션 줄이기나 카드 이동 해시처럼 움직임 없이 바로 바꿔야 하는지 */
  instant: boolean;
}): LogListTransitionPlan<T> {
  if (viewModeChanged) {
    return { start: settledLogList(target), steps: [{ after: "frame", patch: {}, endViewModeFade: true }] };
  }
  const currentSlugs = new Set(current.map(({ slug }) => slug));
  const targetSlugs = new Set(target.map(({ slug }) => slug));
  const removed = new Set(current.filter(({ slug }) => !targetSlugs.has(slug)).map(({ slug }) => slug));
  const added = new Set(target.filter(({ slug }) => !currentSlugs.has(slug)).map(({ slug }) => slug));
  if (instant || (removed.size === 0 && added.size === 0)) {
    return { start: settledLogList(target), steps: [] };
  }

  // 나갈 카드와 들어올 카드를 함께 그린다(지금 순서 먼저, 같은 글은 한 번).
  const transitionSlugs = new Set([...currentSlugs, ...targetSlugs]);
  const rendered = [...current, ...target].filter(({ slug }, index, values) => (
    transitionSlugs.has(slug) && values.findIndex((candidate) => candidate.slug === slug) === index
  ));
  const changed = new Set([...removed, ...added]);
  const hasRemoved = removed.size > 0;
  const hasAdded = added.size > 0;
  const start: Partial<LogListTransitionState<T>> = {
    rendered,
    animating: changed,
    hidden: changed,
    collapsed: added,
    longPhase: hasRemoved !== hasAdded ? changed : none(),
  };

  const ms = LOG_LIST_TRANSITION_MS;
  const steps: LogListTransitionStep<T>[] = [];
  if (hasRemoved && hasAdded) {
    steps.push({ after: ms.mixedFade, patch: { collapsed: removed } });
    steps.push({
      after: ms.mixedFade + ms.mixedSlide,
      patch: { rendered: target, animating: added, hidden: none(), collapsed: none() },
    });
  } else if (hasRemoved) {
    steps.push({ after: ms.exitOnlyFade, patch: { collapsed: removed } });
  } else {
    steps.push({ after: "frame", patch: { collapsed: none() } });
    steps.push({ after: ms.enterOnlySlide, patch: { hidden: none() } });
  }
  steps.push({ after: ms.result, patch: settledLogList(target) });
  return { start, steps };
}

/** 그린 카드가 보일 카드와 같은 순서로 맞고, 움직이는 카드가 없는지 본다. */
export function isLogListSettled<T extends { slug: string }>(
  state: LogListTransitionState<T>,
  target: readonly T[],
): boolean {
  return state.rendered.length === target.length
    && state.rendered.every((post, index) => post.slug === target[index].slug)
    && state.animating.size === 0 && state.hidden.size === 0 && state.collapsed.size === 0;
}

/** 카드 하나가 지금 어느 단계에 있는지다. */
export function logListItemPhase(state: LogListItemPhases, slug: string) {
  return {
    animating: state.animating.has(slug),
    longPhase: state.longPhase.has(slug),
    hidden: state.hidden.has(slug),
    collapsed: state.collapsed.has(slug),
  };
}
