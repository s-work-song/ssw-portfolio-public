/**
 * 설정 화면의 "선택됨" 표시를 거는 도우미다.
 *
 * 선택 표시를 React 상태가 아니라 `<html>`의 설정 data 속성으로 그리므로, 정적 HTML의
 * 첫 페인트부터 저장값이 반영된다. 자세한 계약은 features/settings/state/settingsDataset과
 * ../page.module.css에 있다. 섹션 부품은 이 파일을 거쳐서만 그 클래스를 쓴다.
 */
import { ValueCaption } from '../../../features/settings/ui/ValueCaption';
import styles from '../page.module.css';

export { styles as selectionStyles };

/** 옵션 요소에 붙이는 클래스다. 선택 여부(--on)를 켜는 .optOn과 모양 규칙을 함께 건다. */
export function optionClass(...shapes: string[]): string {
  return [styles.optOn, ...shapes].join(' ');
}

/** 현재 값 캡션이다. 값마다 span을 모두 그리고 CSS가 현재 값 하나만 펼친다. */
export function SettingValue({
  option,
  options,
}: {
  option: string;
  options: ReadonlyArray<{ value: string; label: string }>;
}) {
  return <ValueCaption option={option} options={options} valueClassName={optionClass(styles.optText)} />;
}
