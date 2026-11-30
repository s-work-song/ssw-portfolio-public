/**
 * 페이지 맨 아래에서 다음으로 읽을 페이지를 권하는 패널이다(제목 + 설명 + 반전 단추).
 *
 * 소개·이력서·자기소개서·연구·기록 페이지가 조금씩 다른 값으로 따로 그리던 것을 묶는다.
 * 값은 지금 화면을 그대로 지키도록 두 변형(compact·spacious)과 위 여백(offset)으로 고른다.
 * 상태가 없어 서버·클라이언트 컴포넌트 어디서든 쓸 수 있다.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { panelClassName } from '@/components/surface/Surface';
import styles from './NextStepCta.module.css';

function join(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

export function NextStepCta({
  variant,
  offset = 'md',
  title,
  description,
  href,
  label,
  panelMarker = true,
}: {
  /** compact: 소개·이력서·연구, spacious: 자기소개서·기록(패널 여백 lg). */
  variant: 'compact' | 'spacious';
  /** 앞 내용과의 간격: md = 20px, lg = 40px(기록). */
  offset?: 'md' | 'lg';
  title: ReactNode;
  description?: ReactNode;
  href: string;
  label: ReactNode;
  /** 공통 표면 표식(data-surface="panel")을 단다. 연구 페이지는 예전처럼 표식 없이 둔다(통일 후보). */
  panelMarker?: boolean;
}) {
  return (
    <section
      className={panelClassName(
        { tone: 'fill', padding: variant === 'spacious' ? 'lg' : 'md' },
        join(styles.cta, styles[variant], styles[`offset-${offset}`]),
      )}
      data-surface={panelMarker ? 'panel' : undefined}
    >
      <h3 className={styles.title}>{title}</h3>
      {description ? <p className={styles.description}>{description}</p> : null}
      <Link href={href} className={`hover-btn-primary hover-btn-inverse ${styles.link}`}>
        {label}
      </Link>
    </section>
  );
}
