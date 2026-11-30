/**
 * 이름·설명·체크 배지가 있는 선택 카드(라디오 항목)다.
 *
 * 선택된 모양(바탕·테두리·체크 배지 보이기)은 React 상태가 아니라 쓰는 쪽이 넘기는
 * 선택 표시 클래스(className·checkClassName)가 그린다. aria-checked만 상태를 따른다.
 * 라디오 그룹의 키보드 이동은 감싸는 라디오 그룹(SettingsRadioGroup)이 맡는다.
 */
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { SettingsRadioItem } from './SettingsRadioGroup';
import styles from './OptionCard.module.css';

function join(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

type OptionCardProps = Omit<ComponentPropsWithoutRef<typeof SettingsRadioItem>, 'children' | 'onClick' | 'role'> & {
  label: ReactNode;
  description: ReactNode;
  checked: boolean;
  onSelect: () => void;
  /** sm: 촘촘한 격자 카드, md: 넓은 카드. */
  size: 'sm' | 'md';
  /** sm 카드의 여백을 13px 14px로 넓힌다(페이지 이동 애니메이션). */
  roomy?: boolean;
  /** 체크 배지의 보이기를 칠하는 클래스(선택 표시 계약). */
  checkClassName: string;
};

function CheckMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export function OptionCard({
  label,
  description,
  checked,
  onSelect,
  size,
  roomy = false,
  checkClassName,
  className,
  ...rest
}: OptionCardProps) {
  const check = (
    <span className={join(styles.check, checkClassName)}>
      <CheckMark size={size === 'sm' ? 10 : 11} />
    </span>
  );
  return (
    <SettingsRadioItem
      type="button"
      onClick={onSelect}
      role="radio"
      aria-checked={checked}
      className={join(className, styles.card, styles[size], roomy && styles.roomy)}
      {...rest}
    >
      {size === 'sm' ? (
        <span className={styles.labelRow}>
          {label}
          {check}
        </span>
      ) : (
        <span className={styles.labelRow}>
          <span className={styles.label}>{label}</span>
          {check}
        </span>
      )}
      <span className={styles.description}>{description}</span>
    </SettingsRadioItem>
  );
}
