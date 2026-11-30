/**
 * 실험 갤러리의 선택 규칙이다. 주소 해시·채팅 이동 준비 신호로 실험을 고르고, 앞뒤·키보드로
 * 목록을 돈다. React를 모르는 순수 함수라 AgentExperimentGallery가 effect·핸들러에서 부르고,
 * 테스트는 채팅 이동 연출(actionNavigation)과 같은 가짜 브라우저에서 그대로 돌린다.
 */
import { CHAT_ACTION_TARGET_PREPARE_EVENT, type ChatActionTargetPrepareDetail } from '../../chat/navigation.ts';
import { agentExperimentForAnchor } from '../data/agentExperimentNavigation.ts';
import type { AgentExperiment } from '../data/agentExperiments.ts';

/**
 * 주소 해시(처음·hashchange·popstate)와 채팅 이동의 준비 신호로 실험을 고른다.
 * 채팅 이동은 도착 판정 전에 준비 신호를 보내므로, 해시가 그대로여도(이전 수동 선택 뒤)
 * 목적지 실험을 먼저 고른다. 도착 후 복원하면 비선택 버튼을 성공으로 오인한다.
 * 중단된 이동의 준비 신호와 해석할 수 없는 해시는 무시한다. 돌려준 함수로 떼어 낸다.
 */
export function listenExperimentAnchorSelection<Category extends string>({
  window, visibleExperiments, setCategory, setSelectedId, setSelectedModel,
}: {
  window: Pick<Window, 'addEventListener' | 'removeEventListener'> & { location: Pick<Location, 'hash'> };
  visibleExperiments: readonly AgentExperiment[];
  setCategory: (category: Category) => void;
  setSelectedId: (id: string) => void;
  setSelectedModel: (model: number) => void;
}): () => void {
  const selectAnchor = (anchor: string) => {
    const target = agentExperimentForAnchor(visibleExperiments, anchor);
    if (!target) return;
    setCategory(target.category as Category);
    setSelectedId(target.id);
    setSelectedModel(0);
  };
  const selectHashExperiment = () => {
    let hash = '';
    try {
      hash = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      return;
    }
    selectAnchor(hash);
  };
  const prepareExperiment = (event: Event) => {
    const request = (event as CustomEvent<ChatActionTargetPrepareDetail>).detail;
    if (typeof request?.anchor !== 'string' || request.signal?.aborted) return;
    selectAnchor(request.anchor);
  };
  selectHashExperiment();
  window.addEventListener('hashchange', selectHashExperiment);
  window.addEventListener('popstate', selectHashExperiment);
  window.addEventListener(CHAT_ACTION_TARGET_PREPARE_EVENT, prepareExperiment);
  return () => {
    window.removeEventListener('hashchange', selectHashExperiment);
    window.removeEventListener('popstate', selectHashExperiment);
    window.removeEventListener(CHAT_ACTION_TARGET_PREPARE_EVENT, prepareExperiment);
  };
}

/**
 * 앞뒤 단추·실험 단추·키보드(←·→·Home·End)가 고를 실험을 정한다. 목록 끝에서는 반대쪽 끝으로
 * 돌고, 고를 때마다 모델 선택을 처음으로 돌린다. 키보드로 고르면 그 단추로 포커스만 옮긴다.
 */
export function createExperimentSelection({ experiments, setSelectedId, setSelectedModel, focusItem }: {
  experiments: readonly Pick<AgentExperiment, 'id'>[];
  setSelectedId: (id: string) => void;
  setSelectedModel: (model: number) => void;
  focusItem: (index: number) => void;
}) {
  function select(nextIndex: number, focus = false) {
    const next = (nextIndex + experiments.length) % experiments.length;
    setSelectedId(experiments[next].id);
    setSelectedModel(0);
    if (focus) focusItem(next);
  }

  function handleKey(event: Pick<KeyboardEvent, 'key' | 'preventDefault'>, itemIndex: number) {
    const next = event.key === 'ArrowRight' ? itemIndex + 1
      : event.key === 'ArrowLeft' ? itemIndex - 1
        : event.key === 'Home' ? 0
          : event.key === 'End' ? experiments.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    select(next, true);
  }

  return { select, handleKey };
}
