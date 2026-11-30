/** 성능 최적화 개요 탭: 연구 개요, 공개 벤치마크 코드 목록, 에이전트로 최적화할 때의 주의점. */
import { BenchmarkCatalog } from '@/features/research/ui/BenchmarkEvidence';
import Avx512SupportTable from '@/features/research/ui/Avx512SupportTable';
import { AskAiButton } from '@/features/chat';
import { INSET, PANEL, TopicHeader, cx, styles } from './ResearchPanelParts';

export default function OptimizationOverviewPanel() {
  return (
    <div className={styles.stack}>
      <section id="research-optimization-overview" tabIndex={-1} className={cx(PANEL, styles.anchor)}>
        <h3 className={styles.introTitle}>
          성능 최적화 연구 개요
        </h3>
        <p className={styles.introText}>
          CPU 파이프라인과 SIMD 벡터화, 메모리 배치와 파일 입출력, 직렬화와 전송 크기까지
          실행 계층별 병목을 분리해 측정하고 개선한 기록입니다. 공개 가능한 실험은 독립 실행 가능한
          코드와 테스트, 벤치마크 러너로 재구성해 아래에 연결했습니다.
        </p>
        <div className={styles.askRow}>
          <AskAiButton
            align="end"
            guidedTourTarget="research-optimization-ask-ai"
            question="성능 최적화 연구를 CPU, 메모리·파일 I/O, 직렬화·전송 관점으로 나누어 설명해 주세요."
          />
        </div>
      </section>

      {/* 개요가 "아래에 연결했다"고 한 공개 코드 목록이다. 성능 실험과 C# 언어 기능 비교를 나눠 보인다. */}
      <BenchmarkCatalog catalogId="performance" />
      <BenchmarkCatalog catalogId="csharp" />

      {/* 에이전트로 극한 최적화를 할 때의 주의점. 차분한 안내만 두고 강한 표현·인용은 넣지 않는다.
          개요가 "아래에 연결했다"고 한 벤치마크 목록을 먼저 보이고, 이 참고는 그 뒤에 둔다. */}
      <section
        id="research-optimization-caution"
        tabIndex={-1}
        className={cx(PANEL, styles.anchor, styles.topic)}
      >
        <TopicHeader title="에이전트로 성능을 끌어올릴 때 주의할 점" badge="Instruction Set" />
        <p className={styles.lead}>
          에이전트와 함께라면 SIMD나 프리페치 같은 저수준 최적화도 이제 어렵지 않게 시도할 수 있습니다.
          다만 빨라진 코드가 어디서나 실행된다는 보장은 없습니다. 특정 명령어 집합을 쓰는 코드는 그 명령어를 지원하는 CPU에서만 돌아갑니다.
          에이전트가 남긴 지원 확인 경고를 놓치고 실행 환경을 이해하지 못한 채 밀어붙이면, 성능 개선이 장애로 바뀔 수 있습니다.
        </p>
        <ul className={styles.list}>
          <li>
            <strong>지원하지 않는 CPU에서 실행되면</strong>: .NET은 <code>PlatformNotSupportedException</code>을 던지고,
            C·C++ 네이티브 코드는 잘못된 명령(illegal instruction)으로 프로세스가 바로 종료됩니다.
          </li>
          <li>
            <strong>개발 PC와 운영 서버가 다르면</strong>: 개발 PC에서 잘 돌던 코드가 클라우드에서 CPU 세대가 다른 일부 노드에 배치되면 그곳에서만 실패합니다.
            일부에서만 나는 장애라 원인을 찾기도 어렵습니다.
          </li>
          <li>
            <strong>대체 경로를 지우거나 놓치면</strong>: 에이전트는 보통 지원 여부를 확인하고, 지원하지 않으면 일반 코드로 돌아가는 대체 경로(fallback)를 함께 만듭니다.
            이 경로를 불필요하다고 지우면 위 장애가 생기고, 남겨 두더라도 운영 환경에서만 조용히 느린 경로로 돌아 개발 PC에서 잰 성능이 나오지 않을 수 있습니다.
          </li>
        </ul>
        <div className={cx(INSET, styles.inset16)}>
          <div className={styles.noteTitle}>대표 사례: AVX-512의 파편화(Fragmentation)</div>
          <p className={styles.noteText}>
            AVX-512는 명령어 집합 하나가 아니라 F·CD·BW·DQ·VL·VNNI·BF16·FP16 같은 여러 하위 집합의 묶음이고, CPU 제품군마다 지원하는 조합이 다릅니다.
            나중에 나온 제품이 앞 제품의 조합을 모두 포함한다는 보장도 없습니다. Cooper Lake의 BF16은 이후 나온 Ice Lake 서버 제품에 없고,
            Tiger Lake의 VP2INTERSECT는 Sapphire Rapids에 없습니다.
            인텔 소비자용 CPU는 11세대 일부 제품에 있던 AVX-512가 성능 코어와 효율 코어를 섞은 12세대부터 빠졌고,
            서버용도 같은 Xeon 6 브랜드 안에서 효율 코어 제품은 AVX-512를 지원하지 않습니다. AMD는 Zen 4부터 지원합니다.
            인텔은 이를 정리하려고 AVX10을 내놓았지만, 소비자용 제품의 지원 범위는 아직 정리되는 중입니다.
            같은 &ldquo;AVX-512 지원&rdquo;이라도 실제로 쓸 수 있는 명령은 CPU마다 다를 수 있다는 뜻입니다.
          </p>
          <Avx512SupportTable />
          <p className={styles.noteTextSpaced}>
            이 연구의 공개 벤치마크도 AVX2까지만 씁니다. 원 실험 PC(i5-9600K)가 AVX-512를 지원하지 않기도 하지만,
            더 많은 환경에서 같은 조건으로 재현할 수 있게 하려는 이유도 있습니다.
          </p>
        </div>
      </section>
    </div>
  );
}
