/** 메타 프로그래밍 탭: Roslyn 기반 코드 생성기와 AI·SI 에이전트 기반 개발·검증 실험. */
import { AskAiButton } from '@/features/chat';
import { PANEL, TopicHeader, cx, styles } from './ResearchPanelParts';

export default function MetaProgrammingPanel() {
  return (
    <div className={styles.stack}>

      {/* 실험 1: Roslyn 컴파일러 API 기반 코드 스캐폴딩 최적화 */}
      <div id="research-tools-ai" tabIndex={-1} className={cx(PANEL, styles.topic)}>
        <TopicHeader title="Roslyn 컴파일러 기반 메타 프로그래밍 및 코드 생성기 (Scaffold)" badge="Metaprogramming" />
        <p className={styles.lead}>
          최적화 로직과 반복적인 데이터 바인딩 코드를 작성할 때 발생하는 수작업 오류를 줄이기 위해 C# Roslyn 컴파일러 기반 소스 생성기(Source Generator)를 구현했습니다.
        </p>
        <AskAiButton align="end" question="「Roslyn 기반 메타 프로그래밍 및 코드 생성기」의 목적, 구현 범위와 효과를 설명해 주세요." />

        <ul className={styles.list}>
          <li><strong>리소스 매핑 자동화</strong>: 에셋이나 리소스 폴더의 구조적 변화를 분석하여 상응하는 Enum 클래스를 빌드 시점에 자동 생성합니다.</li>
          <li><strong>BMI2 최적화 마스크 생성</strong>: 특정 구조체들의 bool 멤버 선언부 및 필드 순서를 파싱하여, CPU BMI2 명령 연산(PEXT/PDEP)을 수행할 비트 마스크 상수를 컴파일 타임에 자동으로 추적 및 코드화합니다.</li>
          <li><strong>빌드 시점 검증</strong>: 메타 정보를 바탕으로 타입 검사를 빌드 과정에 적용해 캐스팅·범위 관련 오류를 사전에 확인하도록 구성했습니다.</li>
        </ul>
      </div>

      {/* AI agentic workflows */}
      <div id="research-ai-verification" tabIndex={-1} className={cx(PANEL, styles.topic)}>
        <TopicHeader title="AI·SI 에이전트 기반 개발 및 검증 실험" badge="Agent Orchestration" />
        <p className={styles.lead}>
          AI·SI 에이전트를 개발·검증 과정에 활용하는 방법을 실험했습니다.
        </p>
        <AskAiButton align="end" question="「AI·SI 에이전트 기반 개발 및 검증 실험」에서 에이전트에 맡긴 역할과 사람이 검증한 범위를 설명해 주세요." />

        <ul className={styles.list}>
          <li><strong>단위 테스트 생성 및 검증</strong>: 저수준 최적화 및 BCL 함수의 경계 조건을 대상으로, LLM 프롬프트 체인을 활용해 단위 테스트(Unit Test)를 생성하고 검증하는 절차를 구성했습니다.</li>
          <li><strong>에이전트 역할 분담</strong>: Claude Code 등의 터미널 기반 AI·SI 도구를 활용해 성능 병목 분석을 위한 가설 수립 ➔ 테스트 코드 생성 ➔ 벤치마크 측정 ➔ 결과에 따른 리팩터링을 반복하는 개발 절차를 운영했습니다.</li>
        </ul>
      </div>
    </div>
  );
}
