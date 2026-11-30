/** 오픈웨이트 모델 실험 탭: 이 사이트 챗봇의 구조 실험과 미세조정 학습 데이터. */
import ChatbotArchitectureDetails from '@/features/research/ui/ChatbotArchitectureDetails';
import TrainingDataCards from '@/features/research/ui/TrainingDataCards';
import { AskAiButton } from '@/features/chat';
import { INSET, PANEL, TopicHeader, cx, styles } from './ResearchPanelParts';

export default function OpenWeightPanel() {
  return (
    <div className={styles.stack}>
      {/* 포트폴리오 챗봇의 답변·도구 호출 구조 실험 */}
      <div id="research-chatbot-architecture" tabIndex={-1} className={cx(PANEL, styles.topic)}>
        <TopicHeader title="오픈웨이트 모델 챗봇 구조 실험" badge="Chat Architecture" />
        <p className={styles.lead}>
          이 포트폴리오의 오픈웨이트 모델 챗봇에서 답변과 화면 조작(도구 호출)을 어떻게 나눌지 다섯 단계에 걸쳐 실험했습니다.
          단계마다 <strong>지침을 넣는 방식</strong>(처음에 한 번, 또는 역할이 바뀔 때마다)과 <strong>분류 방식</strong>(모델이 필요할 때, 또는 매 요청마다 코드로 강제)을 바꿔 보았습니다.
        </p>
        <AskAiButton align="end" question="「오픈웨이트 모델 챗봇 구조 실험」의 단계별 변화와 지금 구조를 택한 이유를 설명해 주세요." />

        <ol className={styles.list}>
          <li><strong>통합 시스템 지침</strong>: 답변 규칙과 도구 사용 규칙을 함께 담은 지침 하나를 세션 하나에 처음 한 번 넣었습니다. 지침끼리 간섭해 일반 질문에도 도구를 잘못 부르는 일이 잦았습니다.</li>
          <li><strong>지침 전환</strong>: 지침을 나누고 역할이 바뀔 때마다 시스템 지침을 통째로 다시 넣었습니다. 전환 부담이 컸고, 모델이 판단을 건너뛰거나 대화 구조가 꼬이기도 했습니다.</li>
          <li><strong>분류 강제</strong>: 모든 요청 앞에 분류 단계를 두고 이 단계를 반드시 거치도록 코드로 강제했습니다. 분류는 빠짐없이 거쳤지만 지침을 다시 넣는 방식은 그대로였고, 두 역할의 내용이 한 세션에 쌓여 문맥이 빠르게 커졌습니다.</li>
          <li><strong>세션 분리 + 분류 강제</strong>: 채팅 세션과 도구작업 세션을 나눠 지침을 세션마다 한 번만 넣고, 분류 강제는 유지했습니다. 어긋난 분류를 교정하는 데 호출 비용이 들고 실패도 잦아, 실제 모델 시험에서는 첫 질문부터 실패 안내로 끝났습니다.</li>
          <li><strong>메인과 서브에이전트 (현재)</strong>: 분류 강제를 없애고, 채팅 세션이 메인으로 대화하다 화면 조작이 필요할 때만 도구 세션을 도구처럼 부릅니다. 실험 모델에서는 지금까지 시험한 구조 중 가장 잘 동작합니다.</li>
        </ol>

        <div className={cx(INSET, styles.inset20)}>
          <div className={styles.insetTitle}>
            돌아보면
          </div>
          <p className={styles.insetText}>
            지침은 &lsquo;처음에 한 번&rsquo;에서 &lsquo;역할마다 다시&rsquo;를 거쳐 다시 &lsquo;처음에 한 번&rsquo;으로 돌아왔습니다. 달라진 점은 지침을 역할별 세션으로 나눠 대화 중간에 바꿔 넣을 일이 없어졌다는 것입니다.
            분류도 처음부터 모델이 했고, 바뀐 것은 분류를 거치는 방식입니다. 지금은 메인 세션이 고르는 것이 따를 지침이 아니라 부를 도구입니다.
          </p>
        </div>

        <p className={styles.footnote}>
          실험 모델은 Gemma 4 26B A4B 지시 조정 모델을 4비트로 양자화한 버전이며, 위 내용은 이 모델에서 관찰한 결과입니다.
          모델의 성능이나 크기가 바뀌면 알맞은 구조도 달라질 수 있습니다.
        </p>
        <ChatbotArchitectureDetails />
      </div>

      <TrainingDataCards />
    </div>
  );
}
