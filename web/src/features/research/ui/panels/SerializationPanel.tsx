/** 직렬화 & 전송 탭: 프레임 기록 직렬화 크기 최적화, 물리 계층별 대역폭과 블루투스 전송 실험. */
import { BenchmarkEvidence } from '@/features/research/ui/BenchmarkEvidence';
import { AskAiButton } from '@/features/chat';
import { BarRow, CodeCard, INSET, PANEL, TopicHeader, cx, styles } from './ResearchPanelParts';

export default function SerializationPanel() {
  return (
    <div className={styles.stack}>

      {/* 실험 1: 프레임 직렬화 형식별 데이터 크기 비교 */}
      <div id="research-serialization-packing" tabIndex={-1} className={cx(PANEL, styles.topicLoose)}>
        <div>
          <TopicHeader title="프레임 기록 직렬화 크기 최적화" badge="Serialization" />
          <p className={styles.leadAfterHeader}>
            게임 입력 프레임 기록(마우스 좌표 양자화, 버튼 비트, 스크롤 정규화) 데이터를 여러 포맷으로 직렬화·압축하고, 전송 데이터 크기의 차이를 비교했습니다.
          </p>
          <AskAiButton align="end" question="「프레임 기록 직렬화 크기 최적화」에서 비교한 포맷과 압축 결과를 설명해 주세요." />
          <BenchmarkEvidence projectId="serialization-protobuf" />
        </div>

        {/* Serialization Table */}
        <div>
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr className={styles.headRow}>
                  <th className={styles.cell}>직렬화 형식</th>
                  <th className={cx(styles.cell, styles.cellRight)}>데이터 크기 (bytes)</th>
                  <th className={cx(styles.cell, styles.cellRight)}>기준 대비 크기</th>
                  <th className={styles.cell}>특성</th>
                </tr>
              </thead>
              <tbody>
                <tr className={styles.row}>
                  <td className={cx(styles.cell, styles.cellName)}>JSON (표준)</td>
                  <td className={cx(styles.cell, styles.cellNumber)}>68,502</td>
                  <td className={cx(styles.cell, styles.cellRight, styles.cellMuted)}>기준 (1.0x)</td>
                  <td className={cx(styles.cell, styles.cellNote)}>필드명 중복과 텍스트 표현에 필요한 추가 데이터 포함</td>
                </tr>
                <tr className={styles.row}>
                  <td className={cx(styles.cell, styles.cellName)}>Raw Binary (이진)</td>
                  <td className={cx(styles.cell, styles.cellNumber)}>10,240</td>
                  <td className={cx(styles.cell, styles.cellRight, styles.cellMuted)}>약 1/6.7로 축소</td>
                  <td className={cx(styles.cell, styles.cellNote)}>스키마 메타데이터가 제외된 원시 데이터 배열</td>
                </tr>
                <tr className={styles.row}>
                  <td className={cx(styles.cell, styles.cellName)}>JSON + ZSTD 압축</td>
                  <td className={cx(styles.cell, styles.cellNumber)}>276</td>
                  <td className={cx(styles.cell, styles.cellRight, styles.cellMuted)}>약 1/248로 축소</td>
                  <td className={cx(styles.cell, styles.cellNote)}>텍스트 반복 패턴을 ZSTD 알고리즘으로 압축</td>
                </tr>
                <tr className={styles.row}>
                  <td className={cx(styles.cell, styles.cellName)}>Protobuf 가변 정수 + ZSTD</td>
                  <td className={cx(styles.cell, styles.cellNumber)}>158</td>
                  <td className={cx(styles.cell, styles.cellRight, styles.cellMuted)}>약 1/433으로 축소</td>
                  <td className={cx(styles.cell, styles.cellNote)}>Varint 인코딩 후 반복 패턴 압축</td>
                </tr>
                <tr className={cx(styles.row, styles.rowHighlight)}>
                  <td className={cx(styles.cell, styles.cellStrong)}>Protobuf + Nibble Pack + ZSTD</td>
                  <td className={cx(styles.cell, styles.cellNumber, styles.cellStrong)}>74</td>
                  <td className={cx(styles.cell, styles.cellNumber, styles.cellStrong)}>약 1/925로 축소</td>
                  <td className={cx(styles.cell, styles.cellNote, styles.cellStrong)}>4비트 이하 변수들을 비트 시프트 결합 후 ZSTD 압축</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Serialization Size Chart */}
        <div className={cx(INSET, styles.chart)}>
          <div className={styles.chartTitle}>
            직렬화 포맷 및 압축 방식별 크기 대조
          </div>
          <div className={styles.chartScale}>
            선형 스케일 (bytes, 짧을수록 데이터 크기가 작음)
          </div>
          <div className={styles.barRows}>
            <BarRow labelWidth={200} label="JSON (표준)" width="100%" value="68,502 B" />
            <BarRow labelWidth={200} label="Raw Binary (원시 이진)" width="14.9%" value="10,240 B" />
            <BarRow labelWidth={200} label="Protobuf 가변 정수 (Nibble)" width="1.2%" value="515 B" />
            <BarRow labelWidth={200} label="JSON + ZSTD 압축" width="0.8%" value="276 B" />
            <BarRow labelWidth={200} label="Protobuf + ZSTD" width="0.5%" value="158 B" />
            <BarRow labelWidth={200} label="Nibble Pack + ZSTD" width="0.2%" value="74 B" highlight />
          </div>
          <div className={styles.chartConclusion}>
            ← 기준 대비 데이터 크기를 약 1/925로 축소
          </div>
        </div>

        {/* Bit tricks code */}
        <div className={styles.codeGrid}>
          <CodeCard
            title="Nibble Packing (4비트 변수 병합)"
            code={`byte packed = (byte)((hi << 4) | (lo & 0x0F));

byte hi = (byte)(packed >> 4);
byte lo = (byte)(packed & 0x0F);`}
          >
            0~15 범위의 값 2개를 비트 시프트 연산으로 1바이트에 패킹한 후, 마스크 필터 및 시프트를 적용해 개별 값으로 복원합니다.
          </CodeCard>

          <CodeCard
            title="BMI2 PEXT / PDEP (bool 필드 비트 압축)"
            code={`ulong bits = Bmi2.X64.ParallelBitExtract(data, mask);

ulong restored = Bmi2.X64.ParallelBitDeposit(bits, mask);`}
          >
            x86 비트 조작 명령어로 산재된 bool 데이터를 마스크 정렬로 압축 추출(`PEXT`)하고, 원래 구조체 메모리 레이아웃 위치에 복원(`PDEP`)합니다.
          </CodeCard>
        </div>
      </div>

      {/* Network bandwidth & Bluetooth SPP */}
      <div id="research-serialization-bandwidth" tabIndex={-1} className={cx(PANEL, styles.topic)}>
        <TopicHeader title="컴퓨팅 물리 계층별 대역폭과 전송 최적화" badge="Bandwidth Bottlenecks" />
        <p className={styles.lead}>
          대역폭이 제한된 환경에서는 <strong>물리 계층 전송 속도</strong>가 전체 처리 시간의 주요 병목이 될 수 있습니다.
          아래 비교에 사용한 L1 캐시와 블루투스 전송은 나노초당 처리량에서 최대 약 1,800만 배의 차이가 있습니다. 이러한 조건에서는 CPU 압축 연산 비용과 전송량 감소에 따른 시간 절감 효과를 함께 비교할 필요가 있습니다.
        </p>
        <AskAiButton align="end" question="「컴퓨팅 물리 계층별 대역폭과 전송 최적화」 실험이 실제 통신 구현에 어떻게 반영됐는지 설명해 주세요." />

        {/* Bandwidth comparison */}
        <div className={cx(styles.tableScroll, styles.tableScrollSpaced)}>
          <table className={styles.table}>
            <thead>
              <tr className={styles.headRow}>
                <th className={styles.cell}>컴퓨팅 물리 계층</th>
                <th className={cx(styles.cell, styles.cellRight)}>초당 처리량</th>
                <th className={cx(styles.cell, styles.cellRight)}>나노초(ns)당 바이트(bytes)</th>
                <th className={styles.cell}>비고</th>
              </tr>
            </thead>
            <tbody>
              <tr className={styles.row}>
                <td className={cx(styles.cell, styles.cellName)}>L1 캐시 (CPU)</td>
                <td className={cx(styles.cell, styles.cellRight)}>~3.7 TB/s</td>
                <td className={cx(styles.cell, styles.cellNumber, styles.cellAccent)}>3,789 B/ns</td>
                <td className={cx(styles.cell, styles.cellNote)}>CPU 클럭 레벨 직접 처리</td>
              </tr>
              <tr className={styles.row}>
                <td className={cx(styles.cell, styles.cellName)}>DRAM 메인 메모리</td>
                <td className={cx(styles.cell, styles.cellRight)}>~70 GB/s</td>
                <td className={cx(styles.cell, styles.cellNumber)}>70 B/ns</td>
                <td className={cx(styles.cell, styles.cellNote)}>듀얼 채널 구성 기준</td>
              </tr>
              <tr className={styles.row}>
                <td className={cx(styles.cell, styles.cellName)}>NVMe SSD</td>
                <td className={cx(styles.cell, styles.cellRight)}>~3.5 GB/s</td>
                <td className={cx(styles.cell, styles.cellNumber)}>3 ~ 4 B/ns</td>
                <td className={cx(styles.cell, styles.cellNote)}>PCIe 인터페이스 속도</td>
              </tr>
              <tr className={styles.row}>
                <td className={cx(styles.cell, styles.cellName)}>1Gbps 유선 이더넷</td>
                <td className={cx(styles.cell, styles.cellRight)}>~125 MB/s</td>
                <td className={cx(styles.cell, styles.cellNumber)}>0.125 B/ns</td>
                <td className={cx(styles.cell, styles.cellNote)}>1바이트 전송에 8ns 소요</td>
              </tr>
              <tr className={styles.row}>
                <td className={cx(styles.cell, styles.cellName)}>블루투스 SPP (무선 직렬)</td>
                <td className={cx(styles.cell, styles.cellRight)}>~200 KB/s</td>
                <td className={cx(styles.cell, styles.cellNumber)}>0.0002 B/ns</td>
                <td className={cx(styles.cell, styles.cellNote)}>1바이트 전송에 약 5,000ns 소요</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Bluetooth SPP Experiment */}
        <div className={cx(INSET, styles.inset20)}>
          <div className={styles.insetTitle}>
            블루투스 파일 전송 및 GZip 압축 실험 (C# WPF 서버 ➔ Kotlin Android 클라이언트)
          </div>
          <p className={styles.insetText}>
            무선 직렬 전송 대역폭의 병목을 직접 측정하기 위해 PC와 안드로이드 스마트폰을 블루투스 SPP 소켓으로 연결하고 60MB 파일을 전송하는 앱을 제작했습니다.
            <strong>비압축 원본 전송 시 대역폭 한계로 5분 이상</strong>이 소요되었으나, <strong>GZip 압축을 적용하자 전송 데이터 크기가 줄어 약 1분 이내로 완료</strong>되며 전송 시간을 5배 단축시켰습니다.
            해당 전송 조건에서 CPU 압축 연산이 추가되더라도 전송 데이터 크기 감소로 전체 전송 시간이 줄어드는 것을 확인했습니다.
          </p>
        </div>
      </div>
    </div>
  );
}
