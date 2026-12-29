/**
 * 소개 페이지의 "지인 협업" 섹션이다. 혼자 하지 않고 지인·가족과 함께하는 작업 범위를 밝히고,
 * 그 예로 웹 퍼블리셔와 협업한 디자인 카드를 이어서 보여 준다.
 * 글은 data/about의 partnerCollaboration에 있고, 같은 범위를 답하는 FAQ 문항(data/aboutFaq의 scope-of-work)과 내용을 맞춘다.
 */
import { Fragment } from 'react';
import { SectionHeading } from '@/components/page/SectionHeading';
import { Card, Panel } from '@/components/surface/Surface';
import { partnerCollaboration } from '@/features/overview/data/about';
import PublisherCollabCard from './PublisherCollabCard';
import styles from './PartnerCollaboration.module.css';

export default function PartnerCollaboration() {
  const { id, eyebrow, title, intro, areas, note } = partnerCollaboration;
  return (
    <Panel className={styles.section}>
      <SectionHeading
        variant="anchored"
        id={id}
        eyebrow={eyebrow}
        title={title}
        intro={intro.map(({ before, strong, after }) => (
          <Fragment key={before + strong}>{before}{strong && <strong className={styles.strong}>{strong}</strong>}{after}</Fragment>
        ))}
      />
      <ul className={styles.areas}>
        {areas.map((area) => (
          <Card as="li" tone="base" key={area.title} className={styles.area}>
            <h4 className={styles.areaTitle}>{area.title}</h4>
            <p className={styles.areaText}>{area.text}</p>
          </Card>
        ))}
      </ul>
      <PublisherCollabCard />
      <p className={styles.note}>{note}</p>
    </Panel>
  );
}
