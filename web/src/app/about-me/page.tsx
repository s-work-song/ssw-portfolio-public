/**
 * About 진입 화면의 소개 패널·목적지 카드·다음 행동을 조합한다.
 * 표면은 공통 부품(components/surface)에, 카드 콘텐츠는 data/about에 의존해
 * 이 파일은 페이지 수준 프레젠테이션과 순서만 책임진다.
 */
import React from 'react';
import Link from 'next/link';
import AboutDecorativeGrid from '@/components/layout/AboutDecorativeGrid';
import { Card, Panel } from '@/components/surface/Surface';
import SeasonDecoration from '@/features/seasonal/SeasonDecoration';
import ArchiveProjectShowcase from '@/features/projects/ui/ArchiveProjectShowcase';
import ProjectCardGrid from '@/features/projects/ui/ProjectCardGrid';
import AgentExperimentGallery from '@/features/experiments/ui/AgentExperimentGallery';
import OpenWeightDetailFooter from '@/features/experiments/ui/OpenWeightDetailFooter';
import AiWorkflowPreview from '@/features/ai-workflow/ui/AiWorkflowPreview';
import ArchitecturePreview from '@/features/architecture/ui/ArchitecturePreview';
import OptimizationPreview from '@/features/research/ui/OptimizationPreview';
import SiTerminologyNotice from '@/features/ai-workflow/ui/SiTerminologyNotice';
import { aboutArchiveProjects, aboutDestinations, aboutOverview, aboutProjects, aboutSectionHeadings } from '@/features/overview/data/about';
import { openWeightExperiments } from '@/features/experiments/data/openWeightExperiments';

export const metadata = {
  title: '소개 | Overview',
  description: '송상운 개인 포트폴리오 소개 및 각 섹션 안내',
};

export default function OverviewPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '48px' }}>
      
      {/* Intro Hero Section */}
      <Panel id="portfolio-overview" tabIndex={-1} style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        overflow: 'hidden',
        scrollMarginTop: '96px'
      }}>
        {/* Subtle grid background watermark */}
        <AboutDecorativeGrid />
        {/* 시즌 장식 기간에만 보이는 전구 줄·전나무(본문 뒤, 순수 장식). */}
        <SeasonDecoration slot="intro" />
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: 'clamp(1.5rem, 5vw, 2.25rem)', fontWeight: 800, margin: 0, color: 'var(--text)' }}>
            {aboutOverview.title}
          </h2>
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            fontSize: 'clamp(0.95rem, 2vw, 1.125rem)',
            lineHeight: 1.7,
            color: 'var(--text-dim)',
            maxWidth: '850px'
          }}>
            {aboutOverview.paragraphs.map((paragraph) => (
              <p key={paragraph} style={{ margin: 0 }}>
                {paragraph}
              </p>
            ))}
          </div>
        </div>
      </Panel>
 
      {/* Grid of Sections */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
        gap: '24px'
      }}>
        {aboutDestinations.map((section) => (
          <Link href={section.href} key={section.href} style={{ textDecoration: 'none', display: 'flex' }}>
            <Card
              raised
              featured
              className="hover-timeline-card"
              style={{
                padding: 'clamp(20px, 4vw, 28px)',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                flex: 1,
                cursor: 'pointer',
                transition: 'all 0.2s ease-in-out'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span aria-hidden="true" style={{ fontSize: '2rem' }}>{section.emoji}</span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, color: 'var(--text)' }}>
                  {section.title}
                </h3>
              </div>
              <p style={{ 
                margin: 0, 
                fontSize: '0.975rem', 
                color: 'var(--text-dim)',
                flex: 1
              }}>
                {section.desc}
              </p>
              <div style={{ 
                fontSize: '0.9375rem', 
                fontWeight: 600, 
                color: 'var(--accent-text)',
                display: 'inline-flex',
                alignItems: 'center'
              }}>
                {section.linkText}
              </div>
            </Card>
          </Link>
        ))}
      </div>

      <Panel style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <div
          id="past-work-archive"
          tabIndex={-1}
          style={{
            borderRadius: '14px',
            padding: '10px',
            scrollMarginTop: '108px',
          }}
        >
          <p style={{ margin: '0 0 8px', color: 'var(--decor-accent-text)', fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase' }}>
            {aboutSectionHeadings.archive.eyebrow}
          </p>
          <h3 style={{ margin: 0, color: 'var(--text)', fontSize: 'clamp(1.35rem, 3vw, 1.75rem)' }}>
            {aboutSectionHeadings.archive.title}
          </h3>
          <p style={{ margin: '10px 0 0', color: 'var(--text-dim)' }}>
            {aboutSectionHeadings.archive.intro}
          </p>
        </div>
        <ArchiveProjectShowcase projects={aboutArchiveProjects} />
      </Panel>

      <SiTerminologyNotice />

      <Panel style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <div
          id="featured-projects"
          tabIndex={-1}
          style={{
            borderRadius: '14px',
            padding: '10px',
            scrollMarginTop: '108px',
          }}
        >
          <p style={{ margin: '0 0 8px', color: 'var(--decor-accent-text)', fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase' }}>
            {aboutSectionHeadings.projects.eyebrow}
          </p>
          <h3 style={{ margin: 0, color: 'var(--text)', fontSize: 'clamp(1.35rem, 3vw, 1.75rem)' }}>
            {aboutSectionHeadings.projects.title}
          </h3>
          <p style={{ margin: '10px 0 0', color: 'var(--text-dim)' }}>
            {aboutSectionHeadings.projects.intro}
          </p>
        </div>
        <ProjectCardGrid projects={aboutProjects} />
      </Panel>

      <Panel style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <div
          id="open-weight-experiments"
          tabIndex={-1}
          style={{
            borderRadius: '14px',
            padding: '10px',
            scrollMarginTop: '108px',
          }}
        >
          <p style={{ margin: '0 0 8px', color: 'var(--decor-accent-text)', fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase' }}>
            {aboutSectionHeadings.openWeight.eyebrow}
          </p>
          <h3 style={{ margin: 0, color: 'var(--text)', fontSize: 'clamp(1.35rem, 3vw, 1.75rem)' }}>
            {aboutSectionHeadings.openWeight.title}
          </h3>
          <p style={{ margin: '10px 0 0', color: 'var(--text-dim)' }}>
            {aboutSectionHeadings.openWeight.intro}
          </p>
        </div>
        <ProjectCardGrid projects={openWeightExperiments} />
        <OpenWeightDetailFooter />
      </Panel>

      <OptimizationPreview />

      <ArchitecturePreview />

      <AiWorkflowPreview />

      <AgentExperimentGallery />

      {/* Bottom CTA to start with Resume */}
      <Panel tone="fill" style={{ textAlign: 'center', marginTop: '20px' }}>
        <h3 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '12px', color: 'var(--text)' }}>
          상세 이력서를 확인해 보세요
        </h3>
        <Link href="/about-me/resume" className="hover-btn-primary hover-btn-inverse" style={{
          display: 'inline-block',
          padding: '12px 28px',
          background: 'var(--text)',
          color: 'var(--bg)',
          borderRadius: '8px',
          textDecoration: 'none',
          fontWeight: 600,
          boxShadow: 'var(--shadow)',
          transition: 'all 0.15s ease'
        }}>
          이력서(Resume) 보러 가기
        </Link>
      </Panel>

    </div>
  );
}
