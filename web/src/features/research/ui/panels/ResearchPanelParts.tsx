/**
 * 연구 탭 본문들이 되풀이해 쓰는 작은 조각(주제 머리 줄·코드 카드·막대 한 줄)이다.
 * 상태가 없어 서버 컴포넌트로 그려진다. 모양은 ResearchPanels.module.css가 정한다.
 */
import type { ReactNode } from 'react';
import { insetClassName, panelClassName } from '@/components/surface/Surface';
import styles from './ResearchPanels.module.css';

/** 공통 표면(components/surface) 모양 클래스. */
export const PANEL = panelClassName();
export const INSET = insetClassName();

export { styles };

/** 클래스 이름을 공백으로 잇는다(거짓 값은 뺀다). */
export function cx(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

/** 주제 제목(h3)과 그 옆 알약 표시(분야 이름)다. */
export function TopicHeader({ title, badge }: { title: ReactNode; badge: ReactNode }) {
  return (
    <div className={styles.topicHeader}>
      <h3 className={styles.topicTitle}>{title}</h3>
      <span className={styles.badge}>{badge}</span>
    </div>
  );
}

/**
 * 코드 한 조각과 그 아래 설명을 담는 안쪽 상자다.
 * titleSize: md는 0.85rem, lg는 0.875rem 제목이다(통일 후보).
 */
export function CodeCard({
  title,
  titleSize = 'md',
  code,
  children,
}: {
  title: ReactNode;
  titleSize?: 'md' | 'lg';
  code: string;
  children: ReactNode;
}) {
  return (
    <div className={cx(INSET, styles.codeCard)}>
      <div className={cx(styles.codeTitle, titleSize === 'lg' && styles.codeTitleLarge)}>{title}</div>
      <pre className={styles.code}>{code}</pre>
      <div className={styles.codeNote}>{children}</div>
    </div>
  );
}

/**
 * 막대그래프 한 줄: [이름, 비율만큼 채운 막대, 값]. 막대 폭은 자료 값이라 인라인으로 둔다.
 * compact는 CPU 처리 시간 그래프의 작은 줄이고, labelWidth는 그래프마다 다른 이름 칸 폭이다.
 */
export function BarRow({
  label,
  value,
  width,
  highlight = false,
  compact = false,
  labelWidth,
}: {
  label: ReactNode;
  value: ReactNode;
  /** 막대를 채울 폭(예: '18.2%') */
  width: string;
  highlight?: boolean;
  compact?: boolean;
  labelWidth: 150 | 180 | 200;
}) {
  return (
    <div className={cx(styles.barRow, compact && styles.barCompact, highlight && styles.barHighlight)}>
      <div className={cx(styles.barLabel, styles[`barLabel${labelWidth}`])}>{label}</div>
      <div className={styles.barTrack}>
        <div className={styles.barFill} style={{ width }}></div>
      </div>
      <div className={styles.barValue}>{value}</div>
    </div>
  );
}
