/**
 * 한 줄 세그먼트 선택이다. 라디오 그룹(SettingsRadioGroup)과 항목에 세그먼트 모양만 입힌다.
 * 선택된 칸의 색은 쓰는 쪽이 넘기는 선택 표시 클래스가 칠한다.
 */
import type { ComponentPropsWithoutRef } from 'react';
import { SettingsRadioGroup, SettingsRadioItem } from './SettingsRadioGroup';
import styles from './Segmented.module.css';

function join(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

type Size = { size?: 'md' | 'sm' };

export function SegmentGroup({ size = 'md', className, ...rest }: ComponentPropsWithoutRef<typeof SettingsRadioGroup> & Size) {
  return <SettingsRadioGroup className={join(styles.group, styles[size], className)} {...rest} />;
}

export function SegmentItem({ size = 'md', className, ...rest }: ComponentPropsWithoutRef<typeof SettingsRadioItem> & Size) {
  return <SettingsRadioItem className={join(className, styles.segment, size === 'sm' && styles.sm)} {...rest} />;
}
