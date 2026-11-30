/**
 * 로그 목록을 영문 우선 제목 이름순으로 조회해 카드 목록으로 표현하는 서버 컴포넌트다.
 * 실제 목록·검색·본문은 브라우저가 공개 로그 API로 조회하며, 이 페이지는
 * 정적 레이아웃과 API 조회 클라이언트의 진입점만 책임진다.
 */
import React from 'react';
import { NextStepCta } from '@/components/page/NextStepCta';
import { PageHero, PageHeroLead, PageHeroTitle } from '@/components/page/PageHero';
import SeasonDecoration from '@/features/seasonal/SeasonDecoration';
import LogEntries from '../../../features/logs/list/LogEntries';
import { loadStaticLogList } from '@/features/logs/api/logStatic';

export const metadata = {
  title: '기록',
  description: '개인적인 생각과 회고',
};

export default async function LogPage() {
  const initialList = await loadStaticLogList();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '48px' }}>
      
      {/* Log Header Section: 시즌 장식 기간에만 보이는 모서리 별(순수 장식). */}
      <PageHero id="log-overview" guidedTourTarget="log-overview" decoration={<SeasonDecoration slot="panel" />}>
        <PageHeroTitle size="md">
          기록 (Log)
        </PageHeroTitle>
        <PageHeroLead size="md-steep">
            모든 주제는 개인적인 생각, 회고, 그리고 기술적 성찰의 기록들입니다.
            <br />
            AI·SI 에이전트와의 인터뷰 형식으로 내용을 정리하며, 사실관계와 표현은 직접
            검수한 뒤 최종 확정합니다.
            <br />
            RDBMS를 사용하지 않고 AI·SI 에이전트와 협업해 Markdown(MD) 파일로
            기록을 관리하는 실험도 함께 진행하고 있습니다.
        </PageHeroLead>
      </PageHero>

      <LogEntries initialList={initialList} />

      <NextStepCta
        variant="spacious"
        offset="lg"
        title="소개 페이지로 돌아가기"
        description="저의 전체 프로필 및 각 영역의 자세한 요약을 다시 확인하시려면 아래 버튼을 눌러주세요."
        href="/about-me"
        label="소개(Overview) 홈으로 가기"
      />

    </div>
  );
}
