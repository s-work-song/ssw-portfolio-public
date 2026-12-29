/**
 * 지인 협업 섹션 안에서 웹 퍼블리셔와 협업한 디자인 판을 소개하는 카드다.
 * 이 사이트는 AI·SI 도구를 활용해 혼자 만든 것임을 먼저 밝히고, 협업 판(랜딩 한 장짜리 정적 페이지)으로 보낸다.
 * 글과 주소는 data/about의 publisherCollab에 있고, 협업 판 파일은 public/showcases/publisher-collab에 있다.
 */
import Image from 'next/image';
import { Card } from '@/components/surface/Surface';
import { publisherCollab } from '@/features/overview/data/about';
import { withBasePath } from '@/lib/env';
import styles from './PublisherCollabCard.module.css';

export default function PublisherCollabCard() {
  const { eyebrow, title, siteNote, collabNotes, href, label, image } = publisherCollab;
  return (
    <Card as="article" tone="base" id="publisher-collab" className={styles.card} aria-labelledby="publisher-collab-title">
      <div className={styles.body}>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h4 id="publisher-collab-title" className={styles.title}>{title}</h4>
        <p className={styles.text}>{siteNote.before}<strong>{siteNote.strong}</strong>{siteNote.after}</p>
        {collabNotes.map((note) => <p key={note} className={styles.text}>{note}</p>)}
        <a
          href={withBasePath(href)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${label} (새 탭)`}
          className={`hover-btn-primary ${styles.link}`}
        >
          {label} <span aria-hidden="true">↗</span>
        </a>
      </div>
      <Image
        src={withBasePath(image.src)}
        alt={image.alt}
        width={image.width}
        height={image.height}
        className={styles.shot}
      />
    </Card>
  );
}
