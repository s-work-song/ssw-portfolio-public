/**
 * 섹션 머리말에 현재 값을 적는 캡션이다.
 *
 * 값마다 span을 모두 그려 두고 CSS가 현재 값 하나만 펼친다. React 상태로 하나만
 * 그리면 하이드레이션이 끝날 때까지 기본값이 보인다. 어느 span을 펼칠지는
 * valueClassName(설정 화면의 선택 표시 클래스)과 data-option·data-value가 정한다.
 */
export function ValueCaption({
  option,
  options,
  valueClassName,
}: {
  option: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  valueClassName: string;
}) {
  return (
    <>
      {options.map((entry) => (
        <span key={entry.value} className={valueClassName} data-option={option} data-value={entry.value}>
          {entry.label}
        </span>
      ))}
    </>
  );
}
