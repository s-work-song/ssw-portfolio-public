/** 연구·실험 이력 탭: 연구 목적 소개와 연구 연표. */
import CareerTimeline from '@/features/profile/ui/CareerTimeline';
import { researchTimelineItems } from '@/features/research/data/research';
import { AskAiButton } from '@/features/chat';
import { PANEL, cx, styles } from './ResearchPanelParts';

export default function OverviewPanel() {
  return (
    <div className={styles.stackWide}>
      <section id="research-timeline-overview" tabIndex={-1} className={cx(PANEL, styles.anchor)}>
        <h3 className={styles.introTitle}>
          연구·실험 개요 및 목적
        </h3>
        <p className={styles.introText}>
          하드웨어와 소프트웨어의 계층별 성능 특성을 측정하고 병목 요인을 분석하는 것을 목적으로 수행한 개인 학습 및 실험 기록입니다.
          웹 SI(시스템 통합) 실무 이후 CPU 파이프라인(분기 예측), SIMD 명령어(AVX2), 메모리·파일 입출력(Memory Mapped File),
          비트 수준 직렬화와 무선 전송 대역폭을 대상으로 구현 방식과 측정 결과를 비교했습니다.
        </p>
        <div className={styles.askRow}>
          <AskAiButton align="end" question="포트폴리오의 연구·실험 목적과 주제별 연관성을 설명해 주세요." />
        </div>
      </section>

      <section id="research-timeline" tabIndex={-1} className={styles.timeline}>
        <CareerTimeline items={researchTimelineItems} />
      </section>
    </div>
  );
}
