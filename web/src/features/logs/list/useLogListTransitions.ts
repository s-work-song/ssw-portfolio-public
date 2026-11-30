/**
 * 보일 기록이 바뀌면 logListTransition의 계획대로 카드 입장·퇴장을 그린다.
 *
 * 계획은 다음 그리기 프레임에 지금 그린 카드(renderedPosts)와 새 목록을 견주어 세우고,
 * 단계마다 타이머·프레임을 걸어 상태를 바꾼다. 조건이 또 바뀌면 걸어 둔 단계를 모두 거둔다.
 */
import { useEffect, useRef, useState } from "react";
import type { LogSummary } from "@/features/logs/api/logApi";
import { shouldReduceMotion } from "@/features/settings/state/motionPreference";
import { isLogCardHash, type LogViewMode } from "./logListQuery";
import {
  isLogListSettled,
  planLogListTransition,
  settledLogList,
  type LogListTransitionState,
} from "./logListTransition";

export function useLogListTransitions(
  visiblePosts: LogSummary[],
  {
    posts,
    viewMode,
    selectedTags,
    appliedQuery,
    onViewModeSettled,
  }: {
    /** 조회한 목록(새로 받으면 같은 조건이라도 다시 견준다) */
    posts: LogSummary[];
    viewMode: LogViewMode;
    selectedTags: string[];
    appliedQuery: string;
    /** 보기 방식 전환이 새 목록으로 정리된 다음 프레임에 부른다. */
    onViewModeSettled: () => void;
  },
) {
  const [state, setState] = useState<LogListTransitionState<LogSummary>>(() => settledLogList(visiblePosts));
  const renderedPostsRef = useRef<readonly LogSummary[]>(visiblePosts);
  const previousViewModeRef = useRef(viewMode);

  useEffect(() => {
    const timeoutIds: number[] = [];
    const frameIds: number[] = [];
    const apply = (patch: Partial<LogListTransitionState<LogSummary>>) => {
      if (patch.rendered) renderedPostsRef.current = patch.rendered;
      setState((current) => ({ ...current, ...patch }));
    };

    const startFrameId = window.requestAnimationFrame(() => {
      const viewModeChanged = previousViewModeRef.current !== viewMode;
      previousViewModeRef.current = viewMode;
      // 카드 이동 해시로 들어온 전체 목록은 움직임 없이 바로 그려 도착 위치가 흔들리지 않게 한다.
      const skipForActionTarget = isLogCardHash(window.location.hash)
        && viewMode === "all"
        && selectedTags.length === 0
        && appliedQuery.length === 0;
      const plan = planLogListTransition({
        current: renderedPostsRef.current,
        target: visiblePosts,
        viewModeChanged,
        instant: shouldReduceMotion() || skipForActionTarget,
      });
      apply(plan.start);
      for (const step of plan.steps) {
        const run = () => {
          apply(step.patch);
          if (step.endViewModeFade) onViewModeSettled();
        };
        if (step.after === "frame") frameIds.push(window.requestAnimationFrame(run));
        else timeoutIds.push(window.setTimeout(run, step.after));
      }
    });

    return () => {
      window.cancelAnimationFrame(startFrameId);
      frameIds.forEach((frameId) => window.cancelAnimationFrame(frameId));
      timeoutIds.forEach((timeoutId) => window.clearTimeout(timeoutId));
    };
  }, [appliedQuery, posts, selectedTags, viewMode, visiblePosts, onViewModeSettled]);

  return {
    renderedPosts: state.rendered,
    phases: state,
    /** 그린 카드가 보일 목록과 같고 움직이는 카드가 없다. */
    settled: isLogListSettled(state, visiblePosts),
  };
}
