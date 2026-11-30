/**
 * 연구 페이지의 소개 셸과 인터랙티브 ResearchViewer를 결합한다.
 * 서버 컴포넌트는 메타데이터·도입부와 탭별 본문(ResearchPanels)을 그리고, 탭 상태와
 * 보일 패널 선택은 클라이언트 조정자에 위임해 서버/클라이언트 경계를 작게 유지한다.
 */
import React from 'react';
import ResearchViewer from '@/features/research/ui/ResearchViewer';
import { researchPanelElements } from '@/features/research/ui/ResearchPanels';
import { PageHero, PageHeroLead, PageHeroTitle } from '@/components/page/PageHero';

export const metadata = {
  title: '연구 경험 | Research Experience',
  description: '하드웨어 성능 측정, 저수준 소프트웨어 최적화 및 AI·SI 활용 실험 기록',
};

export default function ResearchExperiencePage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>

      {/* Research Experience Intro: 예전부터 표면 표식 없이 그려 시즌 썰매가 첫 패널로 잡지 않는다(통일 후보). */}
      <PageHero panelMarker={false}>
        <PageHeroTitle size="md">
          연구 경험 (Research Experience)
        </PageHeroTitle>
        <PageHeroLead size="md-steep">
          하드웨어 구성과 성능 측정, 저수준 소프트웨어 최적화, 개발 도구 및 AI·SI 활용에 관한 실험 과정과 결과를 정리했습니다.
        </PageHeroLead>
      </PageHero>

      {/* Interactive Research Content */}
      <ResearchViewer panels={researchPanelElements()} />

    </div>
  );
}
