import Link from 'next/link';
import LogReadingLink from '@/features/logs/navigation/LogReadingLink';
import { aboutFaqCategories, type AboutFaqItem } from '@/features/overview/data/aboutFaq';
import styles from './AboutFaq.module.css';

function FaqAnswer({ item }: { item: AboutFaqItem }) {
  const paragraphs = typeof item.answer === 'string' ? [item.answer] : item.answer;
  return (
    <div className={styles.answer}>
      {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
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

/** 소개 페이지 맨 아래의 자주 묻는 질문. 분류와 문항은 data/aboutFaq에서만 고친다. */
export default function AboutFaq() {
  return (
    <section id="about-faq" tabIndex={-1} className={styles.faq} aria-labelledby="about-faq-title">
      <p className={styles.eyebrow}>FAQ</p>
      <h3 id="about-faq-title">자주 묻는 질문</h3>
      <p className={styles.intro}>업무 방식과 기준에 대해 자주 받는 질문을 모았습니다.</p>
      <div className={styles.categories}>
        {aboutFaqCategories.map((category) => (
          <section key={category.id} className={styles.category} aria-labelledby={`faq-category-${category.id}`}>
            <h4 id={`faq-category-${category.id}`} className={styles.categoryTitle}>{category.title}</h4>
            <div className={styles.items}>
              {category.items.map((item) => (
                <details key={item.id} id={`faq-${item.id}`} className={styles.item}>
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
    </section>
  );
}
