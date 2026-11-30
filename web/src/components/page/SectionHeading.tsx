/**
 * 패널 안 섹션 머리(작은 머리말 + 제목 + 리드 문단)다.
 *
 * variant
 * - anchored: 소개 페이지. 머리 상자 자체가 이동 도착점(id, tabIndex -1)이 된다.
 * - stacked: 자기소개서. 머리말·제목·리드 문단을 12px 간격으로 쌓는다.
 *
 * 상태가 없어 서버 컴포넌트에서도 쓸 수 있다.
 */
import type { ReactNode } from 'react';
import styles from './SectionHeading.module.css';

export function SectionHeading({
  variant,
  id,
  eyebrow,
  title,
  titleAs: Title = 'h3',
  titleId,
  intro,
}: {
  variant: 'anchored' | 'stacked';
  /** anchored에서 머리 상자가 이동 도착점이 될 때의 id다. */
  id?: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  /** 문서 단계에 맞는 제목 요소다(기본 h3). */
  titleAs?: 'h2' | 'h3';
  titleId?: string;
  /** 리드 문단이다. 여러 개면 문단마다 따로 그린다. */
  intro?: ReactNode | readonly ReactNode[];
}) {
  const paragraphs = intro === undefined ? [] : Array.isArray(intro) ? intro : [intro];
  return (
    <div id={id} tabIndex={id ? -1 : undefined} className={styles[variant]}>
      {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
      <Title id={titleId} className={styles.title}>{title}</Title>
      {paragraphs.map((paragraph, index) => <p key={index} className={styles.intro}>{paragraph}</p>)}
    </div>
  );
}
