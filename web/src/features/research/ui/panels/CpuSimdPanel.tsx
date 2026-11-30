/** CPU & SIMD 탭: 조건 분기와 SIMD 벡터화 비교, 바이트 배열 계수 정렬과 레지스터 스필링. */
import Image from 'next/image';
import { BenchmarkEvidence } from '@/features/research/ui/BenchmarkEvidence';
import SimdRecordChallenge from '@/features/research/ui/SimdRecordChallenge';
import { AskAiButton } from '@/features/chat';
import { BarRow, CodeCard, INSET, PANEL, TopicHeader, cx, styles } from './ResearchPanelParts';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export default function CpuSimdPanel() {
  return (
    <div className={styles.stack}>

      {/* 실험 1: 분기 예측(Branch Prediction) 및 SIMD 최적화 사례 연구 */}
      <div id="research-cpu-simd" tabIndex={-1} className={cx(PANEL, styles.topicLoose)}>
        <div>
          <TopicHeader title="조건 분기와 SIMD 벡터화 성능 비교" badge="CPU Architecture" />
          <p className={styles.leadAfterHeader}>
            바이트 배열에서 범위 조건을 충족하는 값을 필터링하여 합산하는 동작을 표준 조건 분기, 부호 비트 트릭을 이용한 브랜치리스(Branchless),
            그리고 256비트 AVX2 SIMD 벡터 연산으로 각각 구현하여 처리 시간을 비교했습니다.
          </p>
          <AskAiButton align="end" question="「조건 분기와 SIMD 벡터화 성능 비교」 실험의 가설, 구현 방식과 측정 결과를 설명해 주세요." />
          <BenchmarkEvidence projectId="simd-avx2" />
        </div>

        <div className={cx(styles.codeGrid, styles.codeGridSpaced)}>
          <CodeCard
            title="Case 1: 표준 조건 분기"
            code={`long sum = 0;
foreach (byte v in src) {
  if (v >= bounds.min && v <= bounds.max) {
    sum += v;
  }
}
return sum;`}
          >
            데이터가 무작위로 분포된 조건에서 분기 예측 실패(Branch Misprediction)에 따른 처리 시간 증가를 확인했습니다.
          </CodeCard>

          <CodeCard
            title="Case 2: 브랜치리스 (비트 트릭)"
            code={`long sum = 0;
foreach (byte v in src) {
  int gteMin = v - bounds.min >> 31 ^ 1;
  int lteMax = bounds.max - v >> 31 ^ 1;
  sum += v * (gteMin & lteMax);
}
return sum;`}
          >
            비트 이동 및 XOR 연산으로 조건부 분기(if)를 제거한 구현입니다. 해당 측정에서 정렬 여부에 따른 처리 시간 차이가 작았습니다.
          </CodeCard>
        </div>

        <CodeCard
          title="Case 3: AVX2 SIMD (C# Managed Style)"
          code={`var vSpan = MemoryMarshal.Cast<byte, Vector256<byte>>(src);
Vector256<long> accumulator = Vector256<long>.Zero;

foreach (var v in vSpan) {
  Vector256<byte> mask = Vector256.GreaterThanOrEqual(v, min) & Vector256.LessThanOrEqual(v, max);
  accumulator += Avx2.SumAbsoluteDifferences(v & mask, Vector256<byte>.Zero).AsInt64();
}
return Vector256.Sum(accumulator) + ScalarSum(src[남은_청크..]);`}
        >
          MemoryMarshal.Cast로 Span의 데이터를 복사 없이 Vector256로 재해석하고, JIT 컴파일을 통해 AVX2 명령어를 사용하는 벡터 연산을 수행합니다.
        </CodeCard>

        {/* Benchmark Result Screenshot */}
        <div className={cx(INSET, styles.codeCard)}>
          <div className={styles.captureTitle}>
            BenchmarkDotNet 실측 리포트 캡처
          </div>
          <div className={styles.captureFrame}>
            <Image
              src={`${basePath}/images/cpu-benchmark-report.png`}
              alt="BenchmarkDotNet 실측 결과: 100만 바이트 배열에서 표준 분기 5,341.20 μs, AVX2 SIMD 병렬 처리 11.00 μs"
              width={1350}
              height={748}
              sizes="(max-width: 768px) 100vw, 900px"
              style={{ width: '100%', height: 'auto', display: 'block' }}
            />
          </div>
        </div>

        {/* CPU Processing Time Chart */}
        <div className={cx(INSET, styles.chartWide)}>
          <div className={cx(styles.chartTitle, styles.chartTitleLarge)}>
            다양한 조건에 따른 처리 시간 비교 (1M byte 배열)
          </div>
          <div className={cx(styles.chartScale, styles.chartScaleWide)}>
            선형 스케일 (μs, 짧을수록 성능 우수, 전체 최대치 5,341 μs 대비 비율)
          </div>
          <div className={styles.chartGroups}>

            {/* Group 1 */}
            <div>
              <div className={styles.chartGroupHeader}>
                <span className={cx(styles.chip, styles.chipRed)}>단일 스레드</span>
                <span className={cx(styles.chip, styles.chipAmber)}>무작위 데이터 (비정렬)</span>
              </div>
              <div className={cx(styles.barRows, styles.barRowsCompact)}>
                <BarRow compact labelWidth={150} label="Case 1: 표준 분기" width="100%" value="5,341 μs" />
                <BarRow compact labelWidth={150} label="Case 2: 브랜치리스" width="18.2%" value="973 μs" />
                <BarRow compact labelWidth={150} label="Case 3: AVX2 SIMD" width="0.7%" value="37 μs" highlight />
              </div>
            </div>

            {/* Group 2 */}
            <div className={styles.chartGroupDivided}>
              <div className={styles.chartGroupHeader}>
                <span className={cx(styles.chip, styles.chipRed)}>단일 스레드</span>
                <span className={cx(styles.chip, styles.chipGreen)}>정렬된 데이터</span>
              </div>
              <div className={cx(styles.barRows, styles.barRowsCompact)}>
                <BarRow compact labelWidth={150} label="Case 1: 표준 분기" width="14.4%" value="772 μs" />
                <BarRow compact labelWidth={150} label="Case 2: 브랜치리스" width="18.2%" value="973 μs" />
                <BarRow compact labelWidth={150} label="Case 3: AVX2 SIMD" width="0.7%" value="38 μs" highlight />
              </div>
            </div>

            {/* Group 3 */}
            <div className={styles.chartGroupDivided}>
              <div className={styles.chartGroupHeader}>
                <span className={cx(styles.chip, styles.chipBlue)}>병렬 처리</span>
                <span className={cx(styles.chip, styles.chipAmber)}>무작위 데이터 (비정렬)</span>
              </div>
              <div className={cx(styles.barRows, styles.barRowsCompact)}>
                <BarRow compact labelWidth={150} label="Case 1: 표준 분기" width="15.7%" value="837 μs" />
                <BarRow compact labelWidth={150} label="Case 2: 브랜치리스" width="3.6%" value="194 μs" />
                <BarRow compact labelWidth={150} label="Case 3: AVX2 SIMD" width="0.2%" value="11 μs" highlight />
              </div>
            </div>

            {/* Group 4 */}
            <div className={styles.chartGroupDivided}>
              <div className={styles.chartGroupHeader}>
                <span className={cx(styles.chip, styles.chipBlue)}>병렬 처리</span>
                <span className={cx(styles.chip, styles.chipGreen)}>정렬된 데이터</span>
              </div>
              <div className={cx(styles.barRows, styles.barRowsCompact)}>
                <BarRow compact labelWidth={150} label="Case 1: 표준 분기" width="3.1%" value="167 μs" />
                <BarRow compact labelWidth={150} label="Case 2: 브랜치리스" width="3.6%" value="194 μs" />
                <BarRow compact labelWidth={150} label="Case 3: AVX2 SIMD" width="0.2%" value="11 μs" highlight />
              </div>
            </div>

          </div>
          <div className={styles.chartFooter}>
            <div className={styles.chartFooterLead}>
              ← 전체 최적화 조합(SIMD + 병렬 처리 + 정렬 데이터) 기준 최대 약 485배 단축 (5,341 μs ➔ 11 μs)
            </div>
            <div className={styles.chartFooterNote}>
              구현 방식만 바꾼 동일 조건 비교에서 SIMD 단독 효과는 단일 스레드·비정렬 약 143배(5,341 μs ➔ 37 μs), 병렬·정렬 약 15.2배(167 μs ➔ 11 μs)입니다.
            </div>
            <div className={styles.chartFooterNote}>
              측정 조건은 무작위 1 MiB 배열에서 100 이상 200 이하 값의 합산이며, 공개 재구성 코드의 벤치마크도 같은 조건입니다.
            </div>
          </div>
        </div>

        {/* Cross-platform comparisons */}
        <div className={styles.platforms}>
          <div className={styles.platformsTitle}>
            플랫폼·실행 환경별 성능 비교
          </div>
          <div className={styles.platformGrid}>
            <div className={cx(INSET, styles.inset16)}>
              <div className={styles.platformName}>C++ Google Benchmark</div>
              <div className={styles.platformMetric}>34.5 μs</div>
              <div className={styles.platformNote}>
                해당 측정에서 C# 관리형 코드(37 μs)와 C++ 구현의 처리 시간이 유사한 수준임을 확인했습니다.
              </div>
            </div>
            <div className={cx(INSET, styles.inset16)}>
              <div className={styles.platformName}>Node.js / React Interop</div>
              <div className={styles.platformMetric}>33ms ➔ 1.96ms (~17x)</div>
              <div className={styles.platformNote}>
                C# 로직을 NativeAOT 컴파일하여 DLL 바이너리로 확보하고 Node.js(React 백엔드)에서 C-Interop 호출을 적용했습니다.
              </div>
            </div>
            <div className={cx(INSET, styles.inset16)}>
              <div className={styles.platformName}>Android Kotlin (모바일)</div>
              <div className={styles.platformMetric}>5.3ms ➔ 1.43ms (~3.7x)</div>
              <div className={styles.platformNote}>
                갤럭시 S23 울트라(SM-S918N) 환경. 분기 미스로 인한 CPU 파이프라인 클리어링(낭비 연산)을 줄여 배터리 소모 및 발열을 제어하는 목적으로 검증했습니다.
              </div>
            </div>
          </div>
        </div>

        {/* 숨겨 둔 기록 깨기: 접힌 채로 두고, 챗봇 지식·최적화 개요에는 넣지 않는다. */}
        <SimdRecordChallenge context="research" />
      </div>

      {/* 실험 2: 정렬 최적화 및 레지스터 효율성 연구 */}
      <div id="research-counting-sort" tabIndex={-1} className={cx(PANEL, styles.topic)}>
        <TopicHeader title="바이트 배열 정렬 및 레지스터 스필링 연구" badge="Low-level Memory" />
        <p className={styles.lead}>
          바이트 배열(0~255)의 제한된 값 범위를 활용해 O(N) 계수 정렬(Counting Sort)을 구현하고, 표준 `Array.Sort` O(N log N)과 비교했습니다. 버퍼를 나눠 루프를 펼친 구현의 처리 시간과, 버퍼 수에 따른 레지스터 스필 영향도 측정했습니다.
        </p>
        <AskAiButton align="end" question="「바이트 배열 정렬 및 레지스터 스필링」 연구에서 선택한 최적화와 검증 결과를 설명해 주세요." />
        <BenchmarkEvidence projectId="counting-sort" />

        <div className={styles.codeGrid}>
          <CodeCard
            title="4-Way 독립 버퍼 루프 언롤링 (WAW 의존성 해소)"
            code={`Span<int> buffer = stackalloc int[256 * 4];
ref int lane0 = ref MemoryMarshal.GetReference(buffer);
ref int lane1 = ref Unsafe.Add(ref lane0, 256);
ref int lane2 = ref Unsafe.Add(ref lane0, 512);
ref int lane3 = ref Unsafe.Add(ref lane0, 768);

for (; index < blockLength; index += 4)
{
    Unsafe.Add(ref lane0, Unsafe.Add(ref first, index))++;
    Unsafe.Add(ref lane1, Unsafe.Add(ref first, index + 1))++;
    Unsafe.Add(ref lane2, Unsafe.Add(ref first, index + 2))++;
    Unsafe.Add(ref lane3, Unsafe.Add(ref first, index + 3))++;
}`}
          >
            4개의 독립 카운트 버퍼를 스택 메모리에 확보(`stackalloc`)하고, 4바이트씩 나눠 세어 같은 칸을 연달아 갱신하는 Write-After-Write(WAW) 의존성을 줄이고 명령어 수준 병렬성(ILP)을 활용합니다.
            입력과 버퍼는 `ref`와 `Unsafe.Add`로 읽어 원소마다 붙는 범위 검사를 없앴습니다.
          </CodeCard>

          <div className={styles.stackedCards}>
            <div className={cx(INSET, styles.growCard)}>
              <div className={styles.noteTitle}>레지스터 스필링(Register Spilling) 실측</div>
              <p className={styles.noteText}>
                버퍼를 나눌수록 같은 칸을 연달아 갱신하는 의존성은 줄지만, 버퍼마다 시작 주소를 범용 레지스터에 들고 있어야 합니다.
                공개 재구성 코드로 빈도를 세는 단계만 측정하면 4-Way와 8-Way는 비슷했고,
                16-Way에서는 주소 일부가 스택으로 밀려나 반복마다 다시 읽히면서 <strong>4-Way보다 약 20% 느려졌습니다</strong>.
                같은 16-Way라도 시작 주소 하나에 상수 오프셋으로 접근하면 스필이 사라져 8-Way와 같은 속도로 돌아왔습니다.
              </p>
              <div className={styles.noteFigures}>
                <div>• 단일 버퍼: 506 μs</div>
                <div>• 4-Way: 354 μs</div>
                <div>• 8-Way: 345 μs</div>
                <div>• 16-Way (주소 16개, 스필 발생): 424 μs</div>
                <div>• 16-Way (주소 1개 + 오프셋): 350 μs</div>
              </div>
            </div>

            <div className={cx(INSET, styles.inset16)}>
              <div className={styles.noteTitle}>정렬 성능 실측 수치 (1 MiB 배열)</div>
              <div className={styles.noteFigures}>
                <div>• Array.Sort (표준 라이브러리): 39,733 μs</div>
                <div>• 4-Way 계수 정렬 (단일 스레드): 463 μs (~86배 개선)</div>
                <div>• 병렬 계수 정렬 (구간별 로컬 버퍼 + Interlocked 병합): 321 μs (~124배 개선)</div>
              </div>
              <p className={styles.noteFootnote}>
                측정 데이터: 고정 시드(20260727)로 만든 균등 분포 무작위 바이트 1 MiB(1,048,576바이트).
                i5-9600K·.NET 8.0.23·BenchmarkDotNet 0.15.8, 프로세스 3회 평균입니다.
                정렬 수치는 호출마다 원본을 복사한 뒤 정렬한 시간(복사 포함)이고, 스필링 수치는 빈도를 세는 단계만 잰 시간입니다.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
