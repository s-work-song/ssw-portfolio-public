/**
 * 이력서의 프로필·경력·기술·교육·자격 섹션을 표시하는 서버 컴포넌트다.
 * 반복 콘텐츠와 타입은 data/resume에, 반복 태그 UI는 SkillTagGroup에 위임해
 * 콘텐츠 수정과 표현 수정의 변경 이유를 분리한다(SRP·OCP).
 */
import React from 'react';
import Link from 'next/link';
import { Card, Panel } from '@/components/surface/Surface';
import { NextStepCta } from '@/components/page/NextStepCta';
import { PageHero, PageHeroLead, PageHeroTitle } from '@/components/page/PageHero';
import SkillTagGroup from '@/components/ui/SkillTagGroup';
import {
  certificationItems,
  educationItems,
  skillGroups,
  workExperiences,
} from '@/features/profile/data/resume';
import { BENCHMARK_ROOT_URL } from '@/features/research/data/benchmarks';
import styles from './Resume.module.css';

export const metadata = {
  title: '이력서 | Resume',
  description: '송상운 개인 이력서 및 경력 사항',
};

export default function ResumePage() {
  return (
    <div className={styles.page}>

      {/* Profile / Hero Section */}
      <PageHero id="resume-overview" gap="lg">
        <div className={styles.identity}>
          <div>
            <PageHeroTitle size="lg">
              송상운
            </PageHeroTitle>
            <p className={styles.role}>
              Software Engineer
            </p>
          </div>

          {/* Contact Details */}
          <div className={styles.contacts}>
            <div className={styles.contact}>
              <span aria-hidden="true">📍</span> <span>Seoul, South Korea</span>
            </div>
            <div className={styles.contact}>
              <span aria-hidden="true">✉️</span> <a href="mailto:sworksong@gmail.com" className={styles.contactLink}>sworksong@gmail.com</a>
            </div>
            {/* 이력서만 훑는 사람도 측정 근거로 바로 갈 수 있게 연구와 공개 코드 링크를 연락처 옆에 둔다. */}
            <div className={styles.contact}>
              <span aria-hidden="true">🔬</span> <Link href="/about-me/research" className={styles.contactLink}>성능 측정 연구</Link>
            </div>
            <div className={styles.contact}>
              <span aria-hidden="true">💻</span> <a href={BENCHMARK_ROOT_URL} target="_blank" rel="noopener noreferrer" className={styles.contactLink}>벤치마크 코드 (GitHub)</a>
            </div>
          </div>
        </div>

        <div className={styles.divider} />

        <PageHeroLead size="md">
          Spring 기반 웹 서비스와 Android 앱, 프런트엔드 웹앱 개발 등 Java·JavaScript 환경에서 실무를 경험한 이후,
          Unity와 WPF를 통해 C#을 주력 언어로 사용해 왔습니다.
          BenchmarkDotNet과 프로파일링을 바탕으로 CPU·메모리·직렬화 병목을 측정하고 개선해 왔습니다.
          지금은 타이핑과 세부 구현을 AI 에이전트에 맡기고, 구조 결정과 코드 리뷰·검증에 집중하는 방식으로 일하고 있습니다.
        </PageHeroLead>
      </PageHero>

      {/* Main Layout Grid */}
      <div
        id="resume-experience-skills"
        className={`about-grid ${styles.grid}`}
        tabIndex={-1}
      >

        {/* Left Column: Experience & Research */}
        <div className={styles.mainColumn}>

          {/* EXPERIENCE */}
          <Panel className={styles.experience}>
            <h3 className={styles.experienceTitle}>
              Work Experience (경력)
            </h3>

            <div className={styles.experienceList}>
              {workExperiences.map((experience, index) => (
                <React.Fragment key={`${experience.organization}-${experience.period}`}>
                  <div>
                    <div className={styles.experienceHead}>
                      <h4 className={styles.position}>
                        {experience.title} <span className={styles.organization}>— {experience.organization}</span>
                      </h4>
                      <span className={styles.period}>{experience.period}</span>
                    </div>
                    <ul className={styles.bullets}>
                      {experience.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                    </ul>
                  </div>
                  {index < workExperiences.length - 1 && (
                    <div className={styles.experienceRule} />
                  )}
                </React.Fragment>
              ))}
            </div>
          </Panel>

        </div>

        {/* Right Column: Skills, Education, Certs */}
        <div className={styles.sideColumn}>

          {/* SKILLS */}
          <Card as="section" className={styles.sideCard}>
            <h3 className={styles.sideTitle}>
              Skills (기술 스택)
            </h3>

            <div className={styles.skillGroups}>
              {skillGroups.map((group) => (
                <SkillTagGroup key={group.title} title={group.title} skills={group.skills} />
              ))}
            </div>
          </Card>

          {/* EDUCATION & TRAINING */}
          <Card as="section" className={styles.sideCard}>
            <h3 className={styles.sideTitle}>
              Education & Training (학력 및 수료)
            </h3>

            <div className={styles.facts}>
              {educationItems.map((item) => (
                <div key={item.title}>
                  <div className={styles.factTitle}>{item.title}</div>
                  <div className={styles.factMeta}>{item.meta}</div>
                </div>
              ))}
            </div>
          </Card>

          {/* CERTIFICATION & SERVICE */}
          <Card as="section" className={styles.sideCard}>
            <h3 className={styles.sideTitle}>
              Certification & Service (기타)
            </h3>

            <div className={styles.facts}>
              {certificationItems.map((item) => (
                <div key={item.title}>
                  <div className={styles.factTitle}>{item.title}</div>
                  <div className={styles.factMeta}>{item.meta}</div>
                </div>
              ))}
            </div>
          </Card>

        </div>

      </div>

      {/* Call to action for Cover Letter page */}
      <NextStepCta
        variant="compact"
        title="성장 스토리와 가치관이 궁금하신가요?"
        description="단순한 기술 스택을 넘어, 어떤 가치관을 갖고 문제를 해결하는 개발자인지 자기소개서에서 확인해 보세요."
        href="/about-me/cover-letter"
        label="자기소개서(Cover Letter) 읽기"
      />

    </div>
  );
}
