import Link from 'next/link';
import LogReadingLink from '@/features/logs/navigation/LogReadingLink';
import styles from './FaqList.module.css';

export interface FaqItem {
  /** 문항 고유 이름. 화면에서 `<anchorPrefix>-<id>` 앵커로 쓰인다. */
  id: string;
  question: string;
  /** 한 문단이면 문자열, 여러 문단이면 배열로 쓴다. */
  answer: string | readonly string[];
  /** 답 문단 아래에 붙는 작은 표. 첫 열은 행 이름으로 읽힌다. */
  table?: FaqTable;
  /** 표 뒤에 이어지는 문단. 표 없이 쓰면 answer 뒤에 그대로 붙는다. */
  answerAfter?: string | readonly string[];
  /** 답 아래에 붙는 기록 글 링크. */
  log?: { slug: string; title: string };
  /** 답 아래에 붙는 사이트 안 다른 화면 링크. */
  link?: { href: string; label: string };
}

export interface FaqTable {
  /** 화면에는 숨기고 스크린리더에만 읽히는 표 설명. */
  caption: string;
  columns: readonly string[];
  rows: readonly (readonly string[])[];
  /** 강조색·줄바꿈 없음으로 보일 칸 번호(0부터, 첫 열 제외). 짧은 수치 칸에만 쓴다. */
  emphasizeColumn?: number;
  /** 표 아래 짧은 주석. */
  note?: string;
}

export interface FaqCategory {
  id: string;
  title: string;
  items: readonly FaqItem[];
}

function FaqAnswer({ item }: { item: FaqItem }) {
  const paragraphs = typeof item.answer === 'string' ? [item.answer] : item.answer;
  const after = item.answerAfter === undefined ? [] : typeof item.answerAfter === 'string' ? [item.answerAfter] : item.answerAfter;
  return (
    <div className={styles.answer}>
      {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      {item.table && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className={styles.srOnly}>{item.table.caption}</caption>
            <thead>
              <tr>{item.table.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr>
            </thead>
            <tbody>
              {item.table.rows.map((row) => (
                <tr key={row[0]}>
                  {row.map((cell, index) => (index === 0
                    ? <th key={cell} scope="row">{cell}</th>
                    : <td key={`${index}-${cell}`} className={index === item.table?.emphasizeColumn ? styles.emphasis : undefined}>{cell}</td>))}
                </tr>
              ))}
            </tbody>
          </table>
          {item.table.note && <p className={styles.tableNote}>{item.table.note}</p>}
        </div>
      )}
      {after.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      {(item.log || item.link) && (
        <ul className={styles.related}>
          {item.log && (
            <li>
              <span className={styles.relatedLabel}>관련 기록</span>
              <LogReadingLink slug={item.log.slug} className={styles.relatedLink}>「{item.log.title}」</LogReadingLink>
            </li>
          )}
          {item.link && (
            <li>
              <span className={styles.relatedLabel}>더 보기</span>
              <Link href={item.link.href} className={styles.relatedLink}>{item.link.label}</Link>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

interface Props {
  categories: readonly FaqCategory[];
  /** 분류·문항 앵커 앞에 붙는 이름. 한 페이지에 FAQ가 둘이면 서로 달라야 한다. */
  anchorPrefix?: string;
  className?: string;
}

/**
 * 분류별 접이식 문항 목록. 섹션 머리와 바깥 패널은 쓰는 페이지가 그 페이지 모양에 맞춰 둔다.
 * 문항은 네이티브 details/summary라 키보드·스크린리더가 별도 처리 없이 다룬다.
 */
export default function FaqList({ categories, anchorPrefix = 'faq', className }: Props) {
  return (
    <div className={className ? `${styles.categories} ${className}` : styles.categories}>
      {categories.map((category) => (
        <section key={category.id} className={styles.category} aria-labelledby={`${anchorPrefix}-category-${category.id}`}>
          <h4 id={`${anchorPrefix}-category-${category.id}`} className={styles.categoryTitle}>{category.title}</h4>
          <div className={styles.items}>
            {category.items.map((item) => (
              <details key={item.id} id={`${anchorPrefix}-${item.id}`} className={styles.item}>
                <summary className={styles.question}>
                  <span className={styles.questionText}>{item.question}</span>
                  <span className={styles.chevron} aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </span>
                </summary>
                <FaqAnswer item={item} />
              </details>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
