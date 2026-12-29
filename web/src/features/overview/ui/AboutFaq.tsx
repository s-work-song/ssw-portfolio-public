import Link from 'next/link';
import FaqList from '@/components/faq/FaqList';
import { aboutFaqCategories } from '@/features/overview/data/aboutFaq';
import { JOB_SEEKING_CONTENT } from '@/features/profile/jobSeekingContent';
import styles from './AboutFaq.module.css';

/** 소개 페이지 맨 아래의 자주 묻는 질문. 분류와 문항은 data/aboutFaq에서만 고친다. */
export default function AboutFaq() {
  return (
    <section id="about-faq" tabIndex={-1} className={styles.faq} aria-labelledby="about-faq-title">
      <p className={styles.eyebrow}>FAQ</p>
      <h3 id="about-faq-title">자주 묻는 질문</h3>
      <p className={styles.intro}>업무 방식과 기준에 대해 자주 받는 질문을 모았습니다.</p>
      <FaqList categories={aboutFaqCategories} className={styles.list} />
      {JOB_SEEKING_CONTENT && (
        <div className={styles.more}>
          <div className={styles.moreText}>
            <span className={styles.moreLabel}>구직 안내</span>
            <p className={styles.moreTitle}>구직 관련 질문은 자기소개서의 자주 묻는 질문에서 이어집니다</p>
            <p className={styles.moreHint}>협업 방식, 근무 환경, 경력처럼 함께 일하기 전에 궁금한 것들입니다.</p>
          </div>
          <div className={styles.moreActions}>
            <Link href="/about-me/cover-letter/#cover-letter-faq" className={styles.morePrimary}>
              구직 FAQ 바로 가기 <span className={styles.moreArrow} aria-hidden="true">→</span>
            </Link>
            <Link href="/about-me/cover-letter/" className={styles.moreSecondary}>
              자기소개서 처음부터 보기
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
