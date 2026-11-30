import { aiWorkflowStages, type AiWorkflowStageId } from '../data/aiWorkflow.ts';

export function workflowStageFromHash(hash: string): AiWorkflowStageId {
  for (const stage of aiWorkflowStages) {
    if ([`#workflow-${stage.id}`, `#workflow-header-${stage.id}`, `#example-${stage.id}`].includes(hash)) return stage.id;
  }
  if (hash === '#workflow-tools-gallery-title') return 'tools';
  if (hash === '#workflow-tool-group-mcp' || hash === '#workflow-tool-group-cli') return 'tools';
  if (/^#story-orchestration(?:-(?:sessions|pre-notice|coordination))?$/u.test(hash)) return 'orchestration';
  return 'chat';
}

/**
 * 단계 탭이 패널 전환 뒤 앵커 위치를 되살릴 해시인지다. 단계·예시·이야기 앵커만 되살리고
 * 소개 머리(#ai-workflow-intro) 같은 그 밖의 앵커는 문서 스크롤을 다른 쪽(채팅 이동)에 맡긴다.
 */
export function restoresWorkflowAnchor(hash: string): boolean {
  return hash.startsWith('#workflow-') || hash.startsWith('#example-') || hash.startsWith('#story-');
}

export function workflowStageIndexFromHash(hash: string): number {
  return aiWorkflowStages.findIndex(({ id }) => id === workflowStageFromHash(hash));
}

export function workflowStageIndexForKey(key: string, index: number): number | null {
  const count = aiWorkflowStages.length;
  if (key === 'ArrowLeft') return (index - 1 + count) % count;
  if (key === 'ArrowRight') return (index + 1) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
