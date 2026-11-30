/** 메모리 & 파일 I/O 탭: AoS·SoA 메모리 배치, 메모리 매핑 파일과 Stream 비교, L3 캐시 대역폭. */
import { AskAiButton } from '@/features/chat';
import { BarRow, CodeCard, INSET, PANEL, TopicHeader, cx, styles } from './ResearchPanelParts';

export default function MemoryIoPanel() {
  return (
    <div className={styles.stack}>

      {/* 실험 1: 데이터 지향 설계(DoD) - AoS vs SoA 캐시 라인 분석 */}
      <div id="research-memory-layout" tabIndex={-1} className={cx(PANEL, styles.topic)}>
        <TopicHeader title="AoS·SoA 메모리 배치와 캐시 활용 비교" badge="DoD Layout" />
        <p className={styles.lead}>
          Unity ECS/DOTS 환경 설계 및 C# 고성능 처리를 분석하며 AoS(Array of Structures, 구조체의 배열)와
          SoA(Structure of Arrays, 배열의 구조체) 레이아웃에 따른 하드웨어 L1/L2 캐시 라인(64바이트) 충전 효율을 비교 분석했습니다.
        </p>
        <AskAiButton align="end" question="「AoS·SoA 메모리 배치와 캐시 활용 비교」 실험을 객체지향 구조와 데이터 지향 설계의 차이 중심으로 설명해 주세요." />

        <div className={styles.codeGrid}>
          <CodeCard
            title="AoS (Array of Structures)"
            titleSize="lg"
            code={`struct Entity {
    float x, y, z;
    float vx, vy, vz;
}
Entity[] entities = new Entity[N];`}
          >
            한 필드(x)만 순회해도 인접 필드가 L1/L2 캐시라인에 함께 로드되는 구조입니다. 접근하지 않는 필드가 캐시 공간과 전송 대역폭을 함께 사용합니다.
          </CodeCard>

          <CodeCard
            title="SoA (Structure of Arrays)"
            titleSize="lg"
            code={`float[] xs = new float[N];
float[] ys = new float[N];
float[] vxs = new float[N];`}
          >
            x좌표 연산에 필요한 xs 배열의 값이 연속 배치되어 64바이트 캐시라인을 활용하기 쉬운 구조입니다. 데이터 지향 설계(DoD)와 SIMD 벡터화에 적용했습니다.
          </CodeCard>
        </div>
      </div>

      {/* Memory Mapped Files */}
      <div id="research-memory-mmf" tabIndex={-1} className={cx(PANEL, styles.topicLoose)}>
        <div>
          <TopicHeader title="파일 비교 성능: 메모리 매핑(MMF)과 Stream" badge="File I/O" />
          <p className={styles.leadAfterHeader}>
            10MB 텍스트 파일의 일치 여부를 비교하는 조건에서, OS의 가상 메모리 관리 기법을 활용한 메모리 매핑 파일(Memory Mapped File)과 일반 스트림 청크 방식의 처리 시간을 측정했습니다.
          </p>
          <AskAiButton align="end" question="「메모리 매핑 파일과 Stream 비교」 실험의 조건, 결과와 적용 판단 기준을 설명해 주세요." />
        </div>

        {/* MMF Table */}
        <div>
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr className={styles.headRow}>
                  <th className={styles.cell}>비교 방식</th>
                  <th className={cx(styles.cell, styles.cellRight)}>경과 시간 (10회 평균)</th>
                  <th className={cx(styles.cell, styles.cellRight)}>속도 배율</th>
                  <th className={styles.cell}>주요 특징</th>
                </tr>
              </thead>
              <tbody>
                <tr className={styles.row}>
                  <td className={cx(styles.cell, styles.cellName)}>SHA256 해시 비교</td>
                  <td className={cx(styles.cell, styles.cellNumber)}>915 ms</td>
                  <td className={cx(styles.cell, styles.cellRight, styles.cellMuted)}>기준 (1.0x)</td>
                  <td className={cx(styles.cell, styles.cellNote)}>전체 해시를 계산하므로 중간 불일치 시 조기 종료 불가능</td>
                </tr>
                <tr className={styles.row}>
                  <td className={cx(styles.cell, styles.cellName)}>C# FileStream (1-byte 단위)</td>
                  <td className={cx(styles.cell, styles.cellNumber)}>841 ms</td>
                  <td className={cx(styles.cell, styles.cellRight, styles.cellMuted)}>~1.1x</td>
                  <td className={cx(styles.cell, styles.cellNote)}>잦은 시스템 콜 발생으로 디스크 I/O 오버헤드 큼</td>
                </tr>
                <tr className={styles.row}>
                  <td className={cx(styles.cell, styles.cellName)}>C# Stream (Span Chunk 단위)</td>
                  <td className={cx(styles.cell, styles.cellNumber)}>179 ms</td>
                  <td className={cx(styles.cell, styles.cellRight, styles.cellMuted)}>~5.1x</td>
                  <td className={cx(styles.cell, styles.cellNote)}>stackalloc 스택 버퍼를 빌려 힙 할당 없이 청크 비교</td>
                </tr>
                <tr className={styles.row}>
                  <td className={cx(styles.cell, styles.cellName)}>메모리 매핑(MMF) + Scalar</td>
                  <td className={cx(styles.cell, styles.cellNumber)}>~130 ms</td>
                  <td className={cx(styles.cell, styles.cellRight, styles.cellMuted)}>~7.0x</td>
                  <td className={cx(styles.cell, styles.cellNote)}>OS 가상 메모리 주소 매핑, 유저-커널 버퍼 복사 차단</td>
                </tr>
                <tr className={cx(styles.row, styles.rowHighlight)}>
                  <td className={cx(styles.cell, styles.cellStrong)}>메모리 매핑(MMF) + AVX2 SIMD</td>
                  <td className={cx(styles.cell, styles.cellNumber, styles.cellStrong)}>65 ms</td>
                  <td className={cx(styles.cell, styles.cellNumber, styles.cellStrong)}>~14.0x</td>
                  <td className={cx(styles.cell, styles.cellNote, styles.cellAccent)}>메모리 맵 포인터에 직접 접근해 32바이트(256bit) 단위 비교</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Memory I/O Processing Time Chart */}
        <div className={cx(INSET, styles.chart)}>
          <div className={styles.chartTitle}>
            10MB 파일 2개 대조 시간 비교 (10회 평균)
          </div>
          <div className={styles.chartScale}>
            경과 시간 (ms, 짧을수록 성능 우수)
          </div>
          <div className={styles.barRows}>
            <BarRow labelWidth={180} label="SHA256 해시 비교" width="100%" value="915 ms" />
            <BarRow labelWidth={180} label="C# FileStream (1-byte)" width="92%" value="841 ms" />
            <BarRow labelWidth={180} label="C# Stream (Span chunk)" width="20%" value="179 ms" />
            <BarRow labelWidth={180} label="메모리 매핑(MMF) + Scalar" width="14%" value="~130 ms" />
            <BarRow labelWidth={180} label="메모리 매핑(MMF) + AVX2" width="7%" value="65 ms" highlight />
          </div>
          <div className={styles.chartConclusion}>
            ← 약 14배 파일 대조 속도 향상
          </div>
        </div>

        {/* L3 Cache Bottleneck study */}
        <div className={cx(INSET, styles.inset20)}>
          <div className={styles.insetTitle}>
            L3 캐시 대역폭 한계와 병렬 효율 연구 (i5-9600K 9MB L3 기준)
          </div>
          <p className={styles.insetText}>
            데이터 크기에 따른 병렬 처리 효과를 비교하기 위해 L3 캐시(9MB) 용량 전후로 연산 범위(8MB vs 16MB)를 나누어 벤치마크했습니다.
            해당 측정에서 L3 캐시 용량 이내(8MB)에서는 병렬 처리 시간이 짧았으나, L3 캐시 용량을 초과한 16MB 데이터에서는 단일 스레드와 병렬 처리의 시간 차이가 관찰되지 않았습니다.
            CPU 코어가 DRAM 버스 대역폭을 공유하는 조건에서 나타나는 <strong>메모리 대역폭 병목</strong>과 관련된 결과로 분석했습니다.
          </p>
        </div>
      </div>
    </div>
  );
}
