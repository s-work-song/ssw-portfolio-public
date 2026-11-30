/**
 * 설정 화면 섹션의 겉모양(카드·제목 줄·설명·보충 문장)을 그리는 부품이다.
 *
 * 선택됨 표시는 다루지 않는다. 그 계약(`<html>` data 속성을 보는 CSS)은
 * app/settings/page.module.css가 쥐고, 이 부품은 모양만 맡는다.
 * 상태가 없어 서버·클라이언트 어디서든 쓸 수 있다.
 */
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import styles from './SettingsSection.module.css';

function join(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

/** 설정 한 묶음을 담는 카드다(모서리 18, 여백 clamp(20px, 3vw, 28px)). */
export function SettingsSection({ className, ...rest }: ComponentPropsWithoutRef<'section'>) {
  return <section className={join(styles.section, className)} {...rest} />;
}

/**
 * 섹션 제목이다. caption을 주면 오른쪽에 현재 값 캡션(고정폭 글꼴)을 둔다.
 * size="sub"는 섹션 안 하위 묶음(빠른 메뉴 애니메이션 등)의 작은 제목이다.
 * wrap은 좁은 화면에서 캡션을 다음 줄로 내린다.
 */
export function SettingsHeading({
  title,
  titleId,
  caption,
  size = 'md',
  wrap = false,
}: {
  title: ReactNode;
  titleId?: string;
  caption?: ReactNode;
  size?: 'md' | 'sub';
  wrap?: boolean;
}) {
  const titleClass = join(styles.title, size === 'sub' && styles.sub);
  if (caption === undefined) {
    return <div id={titleId} className={join(titleClass, styles.titleAlone)}>{title}</div>;
  }
  return (
    <div className={join(styles.headingRow, wrap && styles.wrap)}>
      <span id={titleId} className={titleClass}>{title}</span>
      <span className={join(styles.caption, size === 'sub' && styles.sub)}>{caption}</span>
    </div>
  );
}

/**
 * 제목 아래 설명이다. relaxed는 줄 간격을 1.6으로 넓히고, flush는 아래 여백을 없앤다.
 * size="sub"는 하위 묶음의 작은 설명이다(12.5px, 줄 간격 1.55).
 */
export function SettingsDescription({
  relaxed = false,
  flush = false,
  size = 'md',
  className,
  ...rest
}: ComponentPropsWithoutRef<'div'> & { relaxed?: boolean; flush?: boolean; size?: 'md' | 'sub' }) {
  return (
    <div
      className={join(styles.description, relaxed && styles.relaxed, flush && styles.flush, size === 'sub' && styles.sub, className)}
      {...rest}
    />
  );
}

/** 선택지 아래 붙는 보충 문장이다. */
export function SettingsNote({ className, ...rest }: ComponentPropsWithoutRef<'div'>) {
  return <div className={join(styles.note, className)} {...rest} />;
}
