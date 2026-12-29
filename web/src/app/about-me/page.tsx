/**
 * About 진입 화면의 소개 패널·목적지 카드·다음 행동을 조합한다.
 * 표면은 공통 부품(components/surface)에, 카드 콘텐츠는 data/about에 의존해
 * 이 파일은 페이지 수준 프레젠테이션과 순서만 책임진다.
 */
import React from 'react';
import Link from 'next/link';
import { Card, Panel } from '@/components/surface/Surface';
import { NextStepCta } from '@/components/page/NextStepCta';
import { PageHero, PageHeroLead, PageHeroTitle } from '@/components/page/PageHero';
import { SectionHeading } from '@/components/page/SectionHeading';
import SeasonDecoration from '@/features/seasonal/SeasonDecoration';
import ArchiveProjectShowcase from '@/features/projects/ui/ArchiveProjectShowcase';
import ProjectCardGrid from '@/features/projects/ui/ProjectCardGrid';
import AgentExperimentGallery from '@/features/experiments/ui/AgentExperimentGallery';
import OpenWeightDetailFooter from '@/features/experiments/ui/OpenWeightDetailFooter';
import AiWorkflowPreview from '@/features/ai-workflow/ui/AiWorkflowPreview';
import ArchitecturePreview from '@/features/architecture/ui/ArchitecturePreview';
import OptimizationPreview from '@/features/research/ui/OptimizationPreview';
import SiTerminologyNotice from '@/features/ai-workflow/ui/SiTerminologyNotice';
import AboutFaq from '@/features/overview/ui/AboutFaq';
import PartnerCollaboration from '@/features/overview/ui/PartnerCollaboration';
import { aboutArchiveProjects, aboutDestinations, aboutOverview, aboutProjects, aboutSectionHeadings } from '@/features/overview/data/about';
import { openWeightExperiments } from '@/features/experiments/data/openWeightExperiments';
import styles from './Overview.module.css';

export const metadata = {
  title: '소개 | Overview',
  description: '송상운 개인 포트폴리오 소개 및 각 섹션 안내',
};

export default function OverviewPage() {
  return (
    <div className={styles.page}>

      {/* Intro Hero Section: 점 격자 워터마크와 시즌 장식 기간에만 보이는 전구 줄·전나무(본문 뒤, 순수 장식). */}
      <PageHero id="portfolio-overview" decoration={<SeasonDecoration slot="intro" />}>
        <PageHeroTitle size="lg">{aboutOverview.title}</PageHeroTitle>
        <PageHeroLead size="lg" paragraphs={aboutOverview.paragraphs} />
      </PageHero>

      {/* Grid of Sections */}
      <div className={styles.destinations}>
        {aboutDestinations.map((section) => (
          <Link href={section.href} key={section.href} className={styles.destinationLink}>
            <Card raised featured className={`hover-timeline-card ${styles.destinationCard}`}>
              <div className={styles.destinationHead}>
                <span aria-hidden="true" className={styles.destinationEmoji}>{section.emoji}</span>
                <h3 className={styles.destinationTitle}>
                  {section.title}
                </h3>
              </div>
              <p className={styles.destinationDescription}>
                {section.desc}
              </p>
              <div className={styles.destinationAction}>
                {section.linkText}
              </div>
            </Card>
          </Link>
        ))}
      </div>

      <Panel className={styles.sectionPanel}>
        <SectionHeading
          variant="anchored"
          id="past-work-archive"
          eyebrow={aboutSectionHeadings.archive.eyebrow}
          title={aboutSectionHeadings.archive.title}
          intro={aboutSectionHeadings.archive.intro}
        />
        <ArchiveProjectShowcase projects={aboutArchiveProjects} />
      </Panel>

      <SiTerminologyNotice />

      <Panel className={styles.sectionPanel}>
        <SectionHeading
          variant="anchored"
          id="featured-projects"
          eyebrow={aboutSectionHeadings.projects.eyebrow}
          title={aboutSectionHeadings.projects.title}
          intro={aboutSectionHeadings.projects.intro}
        />
        <ProjectCardGrid projects={aboutProjects} />
      </Panel>

      <PartnerCollaboration />

      <Panel className={styles.sectionPanel}>
        <SectionHeading
          variant="anchored"
          id="open-weight-experiments"
          eyebrow={aboutSectionHeadings.openWeight.eyebrow}
          title={aboutSectionHeadings.openWeight.title}
          intro={aboutSectionHeadings.openWeight.intro}
        />
        <ProjectCardGrid projects={openWeightExperiments} />
        <OpenWeightDetailFooter />
      </Panel>

      <OptimizationPreview />

      <ArchitecturePreview />

      <AiWorkflowPreview />

      <AgentExperimentGallery />

      <AboutFaq />

      {/* Bottom CTA to start with Resume */}
      <NextStepCta
        variant="compact"
        title="상세 이력서를 확인해 보세요"
        href="/about-me/resume"
        label="이력서(Resume) 보러 가기"
      />

    </div>
  );
}
