/**
 * 소개 하위 페이지 맨 위의 첫 패널이다(점 격자 워터마크 + 제목 + 리드).
 *
 * 소개·이력서·자기소개서·연구·기록 페이지가 같은 틀을 따로 그리던 것을 묶는다.
 * 패널 모양은 공통 표면(Panel), 배치와 글자 크기는 이 부품의 모듈 CSS가 맡는다.
 * 제목·리드 크기는 페이지마다 조금씩 달라 지금 값을 size 변형으로 그대로 고른다.
 *
 * 상태가 없어 서버 컴포넌트에서도 쓸 수 있다.
 */
import type { ReactNode } from 'react';
import AboutDecorativeGrid from '@/components/layout/AboutDecorativeGrid';
import { panelClassName } from '@/components/surface/Surface';
import styles from './PageHero.module.css';

function join(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

export type PageHeroGap = 'md' | 'lg';

export function PageHero({
  id,
  guidedTourTarget,
  gap = 'md',
  decoration,
  panelMarker = true,
  children,
}: {
  /** 이동 도착점이다. 주면 스크립트 포커스(tabIndex -1)와 머리글 아래 멈춤 여백이 붙는다. */
  id?: string;
  /** 둘러보기(guided tour)가 가리키는 대상 이름이다. */
  guidedTourTarget?: string;
  /** 패널과 본문 줄 사이 간격: md = 16px, lg = 20px(이력서). */
  gap?: PageHeroGap;
  /** 점 격자 위, 본문 아래에 까는 장식(시즌 장식 등). */
  decoration?: ReactNode;
  /**
   * 공통 표면 표식(data-surface="panel")을 단다. 시즌 썰매가 페이지의 첫 패널을 찾을 때 이 표식을 본다.
   * 연구 페이지는 예전부터 표식 없이 그려 와서 false로 둔다(통일 후보).
   */
  panelMarker?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      className={panelClassName({}, join(styles.hero, styles[`gap-${gap}`], id && styles.anchor))}
      data-surface={panelMarker ? 'panel' : undefined}
      data-guided-tour-target={guidedTourTarget}
    >
      <AboutDecorativeGrid />
      {decoration}
      <div className={join(styles.content, styles[`gap-${gap}`])}>{children}</div>
    </section>
  );
}

export type PageHeroTitleSize = 'lg' | 'lg-steep' | 'md';

/** 첫 패널 제목(h2)이다. lg: 소개·이력서, lg-steep: 자기소개서, md: 연구·기록. */
export function PageHeroTitle({ size, children }: { size: PageHeroTitleSize; children: ReactNode }) {
  return <h2 className={join(styles.title, styles[`title-${size}`])}>{children}</h2>;
}

export type PageHeroLeadSize = 'lg' | 'lg-steep' | 'md' | 'md-steep';

/**
 * 첫 패널 리드다. 문단 하나는 p로, paragraphs를 주면 문단 여러 개를 묶은 div로 그린다.
 * lg: 소개, lg-steep: 자기소개서, md: 이력서, md-steep: 연구·기록.
 */
export function PageHeroLead({
  size,
  paragraphs,
  children,
}: {
  size: PageHeroLeadSize;
  paragraphs?: readonly string[];
  children?: ReactNode;
}) {
  const className = join(styles.lead, styles[`lead-${size}`], paragraphs && styles.stack);
  if (paragraphs) {
    return (
      <div className={className}>
        {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </div>
    );
  }
  return <p className={className}>{children}</p>;
}
