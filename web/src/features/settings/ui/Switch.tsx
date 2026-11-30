/**
 * 켬·끔 스위치(role="switch")와 스위치 한 줄이다.
 *
 * 켜진 모양은 React 상태가 아니라 쓰는 쪽이 넘기는 선택 표시 클래스가 그린다
 * (첫 페인트부터 저장값을 보이게 하려는 설정 화면의 계약). aria-checked만 상태를 따른다.
 */
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import styles from './Switch.module.css';

function join(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

export function Switch({
  checked,
  onToggle,
  className,
  thumbClassName,
  ...rest
}: Omit<ComponentPropsWithoutRef<'button'>, 'onClick' | 'role' | 'type'> & {
  checked: boolean;
  onToggle: () => void;
  /** 켜진 색을 칠하는 클래스(선택 표시 계약). */
  thumbClassName?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className={join(styles.switch, className)}
      {...rest}
    >
      <span aria-hidden="true" className={join(styles.thumb, thumbClassName)} />
    </button>
  );
}

/** 제목·설명과 스위치를 한 줄에 놓는 상자다. 스위치는 children으로 넘긴다. */
export function SwitchRow({ title, description, children }: { title: ReactNode; description: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <div>
        <div className={styles.rowTitle}>{title}</div>
        <div className={styles.rowDescription}>{description}</div>
      </div>
      {children}
    </div>
  );
}
