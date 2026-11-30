/**
 * 자기소개서의 서사와 핵심 가치 섹션을 순서대로 표현하는 정적 서버 컴포넌트다.
 * 화면 글은 features/profile/data/coverLetter에 두고, 이 파일은 문서 구조와
 * 가독성(마크업·모양)에만 책임을 둔다.
 */
import React from 'react';
import Link from 'next/link';
import { Callout, Panel, cardClassName } from '@/components/surface/Surface';
import { AskAiButton } from '@/features/chat';
import CareerTurningPointPreview from '@/features/profile/ui/CareerTurningPointPreview';
import LogReadingLink from '@/features/logs/navigation/LogReadingLink';
import SimdRecordChallenge from '@/features/research/ui/SimdRecordChallenge';
import {
  AMBITIONS,
  CORE_VALUES,
  COVER_LETTER_AMBITIONS_CLOSING,
  COVER_LETTER_HEADLINE,
  COVER_LETTER_LEAD,
  COVER_LETTER_OVERVIEW_QUESTION,
  COVER_LETTER_SECTIONS,
  COVER_LETTER_STORIES,
  COVER_LETTER_SUBSECTIONS,
  DRINKING,
  DRINKING_LOGS,
  FLAWS,
  HIRING_TESTS,
  HOBBIES,
  MERITS,
  NEXT_INTERESTS,
  PRIORITIES,
  SMOKING,
  STRENGTHS,
  TRAITS,
  WEAKNESSES,
} from '@/features/profile/data/coverLetter';

/** 본문 카드의 모양(공통 Card, 페이지 바탕색)과 배치. */
const cardClass = cardClassName({ tone: 'base' });
const cardStyle: React.CSSProperties = {
  padding: '22px 24px',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
};
const cardTitleStyle: React.CSSProperties = { fontSize: '1.0625rem', fontWeight: 700, margin: 0, color: 'var(--text)' };
const cardTextStyle: React.CSSProperties = { margin: 0, color: 'var(--text-dim)', lineHeight: 1.65, fontSize: '0.9375rem' };
const subheadStyle: React.CSSProperties = { fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text)' };
/**
 * 카드 맨 아래 「관련 기록」 줄. 카드 항목의 logs(공개 기록 slug·제목)를 그린다.
 * 위쪽 여백 auto(margin shorthand, marginTop과 섞지 않음)로 격자에서 높이가 다른 카드끼리도 맨 아래에 맞춘다.
 */
const relatedLogsStyle: React.CSSProperties = { ...cardTextStyle, fontSize: '0.875rem', margin: 'auto 0 0', paddingTop: '4px' };
const logLinkStyle: React.CSSProperties = { color: 'var(--accent-text)', fontWeight: 600 };
/** 앞쪽 이야기 묶음의 관련 기록 줄. */
const storyLogStyle: React.CSSProperties = { ...cardTextStyle, fontSize: '0.875rem', margin: '12px 0 0' };
const tagStyle: React.CSSProperties = {
  display: 'inline-block',
  minWidth: '2.6em',
  marginRight: '8px',
  padding: '1px 8px',
  borderRadius: '999px',
  fontSize: '0.75rem',
  fontWeight: 700,
  textAlign: 'center',
  verticalAlign: '1px',
};

/** 자기소개서 본문 패널(옅은 점 격자 배경). 성향·취미·장점과 강점·단점과 약점 섹션이 함께 쓴다. */
function CoverPanel({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <Panel id={id} tabIndex={-1} padding="lg" style={{
      overflow: 'hidden',
      scrollMarginTop: '96px'
    }}>
      <div style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: 'radial-gradient(var(--border) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
        opacity: 'var(--surface-pattern-opacity, 0.3)',
        pointerEvents: 'none'
      }} />
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '28px' }}>
        {children}
      </div>
    </Panel>
  );
}

/**
 * 꼬리표 색: join은 강조 색, warn은 옅은 주황 경고색(프로젝트 카드의 경고 상태 꼬리표와 같은 #f97316 계열), neutral은 중립 색.
 */
const TAG_TONES = {
  join: { border: '1px solid var(--border)', background: 'var(--accent-soft)', color: 'var(--accent-text)' },
  // 글자는 본문 색과 섞어 밝은 테마에선 진한 주황, 어두운 테마에선 밝은 주황이 되게 한다(밝은 테마에서 #f97316 그대로는 대비가 모자람).
  warn: { border: '1px solid color-mix(in srgb, #f97316 42%, transparent)', background: 'color-mix(in srgb, #f97316 13%, transparent)', color: 'color-mix(in srgb, #f97316 68%, var(--text))' },
  neutral: { border: '1px solid var(--border)', background: 'var(--bg-elev-2)', color: 'var(--text-dim)' },
} as const satisfies Record<string, React.CSSProperties>;

interface TagCardItem {
  tag: string;
  tone: keyof typeof TAG_TONES;
  title: string;
  body: string;
  /** 본문 아래 따로 두는 문단들. */
  detail?: readonly string[];
  /** 문단 뒤에 붙는 - 항목 목록. */
  points?: readonly string[];
  /** 카드 안에 한 단계 들여 두는 작은 카드(참여 과제의 진행 방식 등). */
  subCard?: { title: string; lead: string; points: readonly string[]; after?: string };
  /** 카드 맨 끝에 붙는 마무리 문단. */
  closing?: string;
}

function CardPoints({ points }: { points: readonly string[] }) {
  return (
    <ul style={{ ...cardTextStyle, margin: 0, paddingLeft: '1.25em', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {points.map((text) => <li key={text}>{text}</li>)}
    </ul>
  );
}

/** 꼬리표(참여·가능·지양 등)가 붙은 카드 목록. 테스트 전형 안내와 술과 담배 섹션이 함께 쓴다. */
function TagCards({ items }: { items: readonly TagCardItem[] }) {
  return items.map((item) => (
    <li key={item.title} className={cardClass} style={cardStyle}>
      <h5 style={cardTitleStyle}>
        <span style={{ ...tagStyle, ...TAG_TONES[item.tone] }}>{item.tag}</span>
        {item.title}
      </h5>
      <p style={cardTextStyle}>{item.body}</p>
      {item.detail?.map((text) => <p key={text} style={cardTextStyle}>{text}</p>)}
      {item.points ? <CardPoints points={item.points} /> : null}
      {item.subCard ? (
        // 참여 꼬리표와 같은 강조색의 왼쪽 선으로, 바깥 카드와 다른 '딸린 설명'임을 드러낸다.
        <Callout tone="soft" bordered={false} style={{ marginTop: '4px', padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <h6 style={{ ...cardTitleStyle, fontSize: '0.875rem', color: 'var(--decor-accent-text)', letterSpacing: '0.02em' }}>{item.subCard.title}</h6>
          <p style={cardTextStyle}>{item.subCard.lead}</p>
          <CardPoints points={item.subCard.points} />
          {item.subCard.after ? <p style={cardTextStyle}>{item.subCard.after}</p> : null}
        </Callout>
      ) : null}
      {item.closing ? <p style={cardTextStyle}>{item.closing}</p> : null}
    </li>
  ));
}

const sectionTitleStyle: React.CSSProperties ={ fontSize: '1.5rem', fontWeight: 700, margin: 0, color: 'var(--text)' };
const leadStyle: React.CSSProperties = { margin: 0, fontSize: '1.03125rem', color: 'var(--text-dim)' };
const cardGridStyle: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '16px' };

export const metadata = {
  title: '자기소개서 | Cover Letter',
  description: '가치관과 걸어온 길',
};

export default function CoverLetterPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '60px' }}>
      
      {/* Hero Section */}
      <Panel id="cover-letter-overview" tabIndex={-1} style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        overflow: 'hidden',
        scrollMarginTop: '96px'
      }}>
        {/* Subtle grid background watermark */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundImage: 'radial-gradient(var(--border) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          opacity: 'var(--surface-pattern-opacity, 0.3)',
          pointerEvents: 'none'
        }} />
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: 'clamp(1.5rem, 5.5vw, 2.25rem)', fontWeight: 800, margin: 0, color: 'var(--text)' }}>
            {COVER_LETTER_HEADLINE[0]}<br />{COVER_LETTER_HEADLINE[1]}
          </h2>
          <p style={{ fontSize: 'clamp(1rem, 2.6vw, 1.125rem)', color: 'var(--text-dim)', maxWidth: '850px', margin: 0 }}>
            {COVER_LETTER_LEAD}
          </p>
          <AskAiButton
            align="end"
            guidedTourTarget="cover-letter-overview-ask-ai"
            question={COVER_LETTER_OVERVIEW_QUESTION}
          />
        </div>
      </Panel>

      {/* Narrative Section (based on the markdown) */}
      <Panel id="cover-letter-story" tabIndex={-1} padding="lg" style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '40px',
        overflow: 'hidden',
        scrollMarginTop: '96px'
      }}>
        {/* Subtle grid background watermark */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundImage: 'radial-gradient(var(--border) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          opacity: 'var(--surface-pattern-opacity, 0.3)',
          pointerEvents: 'none'
        }} />

        <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '40px' }}>
          
          {COVER_LETTER_STORIES.map((story, index) => (
            <React.Fragment key={story.title}>
              {index > 0 ? <div style={{ height: '1px', background: 'var(--border)', opacity: 0.7 }} /> : null}
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(40px, auto) 1fr', gap: '24px', alignItems: 'start' }}>
                <div style={{ fontFamily: 'monospace', fontSize: '1.75rem', fontWeight: 800, color: 'var(--accent-text)', opacity: 0.8, lineHeight: 1 }}>{String(index + 1).padStart(2, '0')}</div>
                <div>
                  <h3 style={{ fontSize: '1.35rem', fontWeight: 700, margin: '0 0 12px', color: 'var(--text)' }}>{story.title}</h3>
                  {story.paragraphs.map((paragraph, paragraphIndex) => (
                    <p key={paragraph} style={{ margin: paragraphIndex === 0 ? 0 : '12px 0 0', fontSize: '1.03125rem', color: 'var(--text-dim)' }}>
                      {paragraph}
                    </p>
                  ))}
                  {'log' in story ? (
                    <p style={storyLogStyle}>
                      관련 기록:{' '}
                      <LogReadingLink slug={story.log.slug} style={logLinkStyle}>{`「${story.log.title}」`}</LogReadingLink>
                    </p>
                  ) : null}
                  <div style={{ marginTop: '14px' }}>
                    <AskAiButton align="end" question={story.question} />
                  </div>
                </div>
              </div>
            </React.Fragment>
          ))}

        </div>
      </Panel>

      {/* Personality */}
      <CoverPanel id={COVER_LETTER_SECTIONS.coreValues.id}>
        <h3 style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.coreValues.title}</h3>
        <div style={{ ...cardGridStyle, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))' }}>
          {CORE_VALUES.map((item) => (
            <div key={item.title} className={cardClass} style={{ ...cardStyle, position: 'relative', overflow: 'hidden', padding: '26px 24px 20px', gap: '12px' }}>
              <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '4px', background: 'linear-gradient(90deg, var(--decor-accent-text), transparent)', opacity: 0.8 }} />
              <h5 style={{ ...cardTitleStyle, fontSize: '1.25rem', fontWeight: 800 }}>{item.title}</h5>
              <p style={cardTextStyle}>{item.body}</p>
              <div style={{ marginTop: 'auto' }}>
                <AskAiButton align="end" question={item.question} />
              </div>
            </div>
          ))}
        </div>
      </CoverPanel>

      <CoverPanel id={COVER_LETTER_SECTIONS.personality.id}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.personality.title}</h3>
          <p style={leadStyle}>
            {COVER_LETTER_SECTIONS.personality.leads[0]}
          </p>
        </div>
        <div style={cardGridStyle}>
          {TRAITS.map((item) => (
            <div key={item.label} className={cardClass} style={{ ...cardStyle, position: 'relative', overflow: 'hidden', paddingLeft: '28px' }}>
              <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '4px', background: 'var(--decor-accent-text)', opacity: 0.75 }} />
              <span style={{ ...tagStyle, alignSelf: 'flex-start', marginRight: 0, background: 'var(--accent-soft)', color: 'var(--accent-text)', border: '1px solid var(--border)' }}>{item.label}</span>
              <h5 style={cardTitleStyle}>{item.title}</h5>
              <p style={cardTextStyle}>{item.body}</p>
              {item.bodyMore?.map((paragraph) => <p key={paragraph} style={cardTextStyle}>{paragraph}</p>)}
            </div>
          ))}
        </div>
        <AskAiButton align="end" question="자기소개서의 「성향」에 적힌 성향이 실제 작업과 협업에서 어떻게 드러나는지 사례와 함께 설명해 주세요." />
      </CoverPanel>

      {/* Hobbies */}
      <CoverPanel id={COVER_LETTER_SECTIONS.hobbies.id}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.hobbies.title}</h3>
          <p style={leadStyle}>
            {COVER_LETTER_SECTIONS.hobbies.leads[0]}
          </p>
        </div>
        <div style={cardGridStyle}>
          {HOBBIES.map((item) => (
            <div key={item.title} className={cardClass} style={cardStyle}>
              <h5 style={cardTitleStyle}>{item.title}</h5>
              <p style={cardTextStyle}>{item.body}</p>
              {item.logs ? (
                <p style={relatedLogsStyle}>
                  관련 기록:{' '}
                  {item.logs.map((log, index) => (
                    <React.Fragment key={log.slug}>
                      {index > 0 ? ' · ' : null}
                      <LogReadingLink slug={log.slug} style={logLinkStyle}>「{log.title}」</LogReadingLink>
                    </React.Fragment>
                  ))}
                </p>
              ) : null}
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <span style={{ ...cardTextStyle, fontWeight: 600, color: 'var(--text)', marginRight: '4px' }}>앞으로 탐구하고 싶은 분야</span>
          {NEXT_INTERESTS.map((name) => (
            <span key={name} style={{ padding: '4px 12px', borderRadius: '999px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-dim)', fontSize: '0.875rem', fontWeight: 600 }}>{name}</span>
          ))}
        </div>
        <AskAiButton align="end" question="자기소개서의 「취미와 관심사」가 개발 방식이나 지금의 작업과 어떻게 이어지는지 설명해 주세요." />
      </CoverPanel>

      {/* 구직 안내의 시작: 여기부터 아래(경력의 전환점·장점과 강점·단점과 약점·지원 분야·컬처 핏·채용 과제·포부)는 구직용으로만 덧붙인 내용임을 알린다. */}
      <CoverPanel id={COVER_LETTER_SECTIONS.jobGuide.id}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.04em', color: 'var(--accent-text)' }}>{COVER_LETTER_SECTIONS.jobGuide.eyebrow}</p>
          <h3 style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.jobGuide.title}</h3>
          <p style={leadStyle}>
            {COVER_LETTER_SECTIONS.jobGuide.leads[0]}
          </p>
        </div>
      </CoverPanel>

      <CareerTurningPointPreview />

      {/* Merits and strengths: 좋은 면(장점은 성향과 태도, 강점은 역량). 아래 단점과 약점과 같은 순서(성향 → 역량·이력)로 둔다. */}
      <CoverPanel id={COVER_LETTER_SECTIONS.strengths.id}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.strengths.title}</h3>
          <p style={leadStyle}>{COVER_LETTER_SECTIONS.strengths.leads[0]}</p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <h4 style={subheadStyle}>{COVER_LETTER_SUBSECTIONS.merits.title}</h4>
            <p style={leadStyle}>{COVER_LETTER_SUBSECTIONS.merits.lead}</p>
          </div>
          <div style={cardGridStyle}>
            {MERITS.map((item) => (
              <div key={item.title} className={cardClass} style={cardStyle}>
                <h5 style={cardTitleStyle}>{item.title}</h5>
                {item.paragraphs.map((paragraph) => <p key={paragraph} style={cardTextStyle}>{paragraph}</p>)}
                {item.logs ? (
                  <p style={relatedLogsStyle}>
                    관련 기록:{' '}
                    {item.logs.map((log, index) => (
                      <React.Fragment key={log.slug}>
                        {index > 0 ? ' · ' : null}
                        <LogReadingLink slug={log.slug} style={logLinkStyle}>「{log.title}」</LogReadingLink>
                      </React.Fragment>
                    ))}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <h4 style={subheadStyle}>{COVER_LETTER_SUBSECTIONS.strengths.title}</h4>
            <p style={leadStyle}>{COVER_LETTER_SUBSECTIONS.strengths.lead}</p>
          </div>
          <div style={cardGridStyle}>
            {STRENGTHS.map((item) => (
              <div key={item.title} className={cardClass} style={cardStyle}>
                <h5 style={cardTitleStyle}>{item.title}</h5>
                {item.paragraphs.map((paragraph) => <p key={paragraph} style={cardTextStyle}>{paragraph}</p>)}
              </div>
            ))}
          </div>
        </div>
        <AskAiButton align="end" question="자기소개서의 「장점과 강점」에 적힌 성향과 역량의 좋은 면을 실제 사례와 함께 설명해 주세요." />
      </CoverPanel>

      {/* Flaws and weaknesses: 아쉬운 면(단점은 성향과 태도, 약점은 이력). 서류 이야기인 약점을 맨 끝에 둔다. */}
      <CoverPanel id={COVER_LETTER_SECTIONS.weaknesses.id}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.weaknesses.title}</h3>
          <p style={leadStyle}>{COVER_LETTER_SECTIONS.weaknesses.leads[0]}</p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <h4 style={subheadStyle}>{COVER_LETTER_SUBSECTIONS.flaws.title}</h4>
            <p style={leadStyle}>{COVER_LETTER_SUBSECTIONS.flaws.lead}</p>
          </div>
          <div style={cardGridStyle}>
            {FLAWS.map((item) => (
              <div key={item.title} className={cardClass} style={cardStyle}>
                <h5 style={cardTitleStyle}>{item.title}</h5>
                <p style={cardTextStyle}>
                  <span style={{ ...tagStyle, background: 'var(--bg-elev-2)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>단점</span>
                  {item.weakness}
                </p>
                {'examples' in item && item.examples ? <CardPoints points={item.examples} /> : null}
                <div aria-hidden="true" style={{ height: '1px', background: 'var(--border)', opacity: 0.7, margin: '4px 0' }} />
                <p style={cardTextStyle}>
                  <span style={{ ...tagStyle, background: 'var(--accent-soft)', color: 'var(--accent-text)', border: '1px solid var(--border)' }}>보완</span>
                  {item.remedy}
                </p>
                {item.logs ? (
                  <p style={relatedLogsStyle}>
                    관련 기록:{' '}
                    {item.logs.map((log, index) => (
                      <React.Fragment key={log.slug}>
                        {index > 0 ? ' · ' : null}
                        <LogReadingLink slug={log.slug} style={logLinkStyle}>「{log.title}」</LogReadingLink>
                      </React.Fragment>
                    ))}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <h4 style={subheadStyle}>{COVER_LETTER_SUBSECTIONS.weaknesses.title}</h4>
            <p style={leadStyle}>{COVER_LETTER_SUBSECTIONS.weaknesses.lead}</p>
          </div>
          <div style={cardGridStyle}>
            {WEAKNESSES.map((item) => (
              <div key={item.title} className={cardClass} style={cardStyle}>
                <h5 style={cardTitleStyle}>{item.title}</h5>
                <p style={cardTextStyle}>
                  <span style={{ ...tagStyle, background: 'var(--bg-elev-2)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>약점</span>
                  {item.weakness}
                </p>
                <div aria-hidden="true" style={{ height: '1px', background: 'var(--border)', opacity: 0.7, margin: '4px 0' }} />
                <p style={cardTextStyle}>
                  <span style={{ ...tagStyle, background: 'var(--accent-soft)', color: 'var(--accent-text)', border: '1px solid var(--border)' }}>생각</span>
                  {item.remedy}
                </p>
                {item.remedyMore?.map((paragraph) => <p key={paragraph} style={cardTextStyle}>{paragraph}</p>)}
                {item.logs ? (
                  <p style={relatedLogsStyle}>
                    관련 기록:{' '}
                    {item.logs.map((log, index) => (
                      <React.Fragment key={log.slug}>
                        {index > 0 ? ' · ' : null}
                        <LogReadingLink slug={log.slug} style={logLinkStyle}>「{log.title}」</LogReadingLink>
                      </React.Fragment>
                    ))}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
        <AskAiButton align="end" question="자기소개서의 「단점과 약점」에 적힌 단점을 보완하는 방식과 약점에 대한 생각을 실제 사례와 함께 설명해 주세요." />
      </CoverPanel>

      {/* Job scope: 컬처 핏 앞의 구직 안내 */}
      <CoverPanel id={COVER_LETTER_SECTIONS.jobScope.id}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.04em', color: 'var(--accent-text)' }}>{COVER_LETTER_SECTIONS.jobScope.eyebrow}</p>
          <h3 style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.jobScope.title}</h3>
          <p style={leadStyle}>
            {COVER_LETTER_SECTIONS.jobScope.leads[0]}
          </p>
          <p style={leadStyle}>
            {COVER_LETTER_SECTIONS.jobScope.leads[1]}
          </p>
        </div>
      </CoverPanel>

      {/* Culture fit: 구직 안내 묶음(함께 일할 때 중요하게 보는 것·술과 담배) */}
      <section id="cover-letter-culture-fit" tabIndex={-1} aria-labelledby="cover-letter-culture-fit-title" style={{ display: 'flex', flexDirection: 'column', gap: '24px', scrollMarginTop: '96px' }}>
        <CoverPanel id={COVER_LETTER_SECTIONS.cultureFit.id}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <p style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.04em', color: 'var(--accent-text)' }}>{COVER_LETTER_SECTIONS.cultureFit.eyebrow}</p>
            <h2 id="cover-letter-culture-fit-title" style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.cultureFit.title}</h2>
            <p style={leadStyle}>
              {COVER_LETTER_SECTIONS.cultureFit.leads[0]}
            </p>
          </div>
        </CoverPanel>

      {/* Work priorities and conditions */}
      <CoverPanel id={COVER_LETTER_SECTIONS.values.id}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.values.title}</h3>
          <p style={leadStyle}>
            {COVER_LETTER_SECTIONS.values.leads[0]}
          </p>
        </div>
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {PRIORITIES.map((item, index) => (
            <li key={item.title} className={cardClass} style={{ ...cardStyle, flexDirection: 'row', alignItems: 'flex-start', gap: '16px' }}>
              <span aria-hidden="true" style={{ fontFamily: 'monospace', fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-text)', opacity: 0.85, lineHeight: 1.35, minWidth: '1.6em' }}>
                {String(index + 1).padStart(2, '0')}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
                <h5 style={cardTitleStyle}>
                  {item.title}
                  {item.required ? (
                    <span style={{ ...tagStyle, marginRight: 0, marginLeft: '8px', background: 'var(--accent-soft)', color: 'var(--accent-text)', border: '1px solid var(--border)' }}>필수</span>
                  ) : null}
                </h5>
                <p style={cardTextStyle}>{item.body}</p>
                {item.detail?.map((text) => <p key={text} style={cardTextStyle}>{text}</p>)}
                {item.log ? (
                  <p style={{ ...cardTextStyle, fontSize: '0.875rem' }}>
                    {item.log.lead}:{' '}
                    <LogReadingLink slug={item.log.slug} style={{ color: 'var(--accent-text)', fontWeight: 600 }}>
                      「{item.log.title}」
                    </LogReadingLink>
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>

        <AskAiButton align="end" question="자기소개서의 「함께 일할 때 중요하게 보는 것」에서 합법성과 윤리를 가장 먼저 보는 이유와 나머지 기준을 설명해 주세요." />
      </CoverPanel>

      {/* Drinking and smoking */}
      <CoverPanel id={COVER_LETTER_SECTIONS.drinkingSmoking.id}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.drinkingSmoking.title}</h3>
          <p style={leadStyle}>
            {COVER_LETTER_SECTIONS.drinkingSmoking.leads[0]}
          </p>
          <p style={leadStyle}>
            {COVER_LETTER_SECTIONS.drinkingSmoking.leads[1]}
          </p>
          <p style={leadStyle}>
            {COVER_LETTER_SECTIONS.drinkingSmoking.leads[2]}
          </p>
          <p style={leadStyle}>
            {COVER_LETTER_SECTIONS.drinkingSmoking.leads[3]}
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <h4 style={subheadStyle}>술</h4>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <TagCards items={DRINKING} />
          </ul>
          <p style={{ ...cardTextStyle, fontSize: '0.875rem' }}>
            음주와 관련된 기록:{' '}
            {DRINKING_LOGS.map((log, index) => (
              <React.Fragment key={log.slug}>
                {index > 0 ? ' · ' : null}
                <LogReadingLink slug={log.slug} style={{ color: 'var(--accent-text)', fontWeight: 600 }}>「{log.title}」</LogReadingLink>
              </React.Fragment>
            ))}
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <h4 style={subheadStyle}>담배</h4>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <TagCards items={SMOKING} />
          </ul>
        </div>
        <AskAiButton align="end" question="자기소개서의 「술과 담배」에서 회식과 흡연에 대해 어디까지 괜찮고 어디부터 지양하는지 설명해 주세요." />
      </CoverPanel>
      </section>

      {/* Hiring tests: 컬처 핏 밖의 구직 안내 */}
      <CoverPanel id={COVER_LETTER_SECTIONS.hiringTests.id}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.04em', color: 'var(--accent-text)' }}>{COVER_LETTER_SECTIONS.hiringTests.eyebrow}</p>
          <h3 style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.hiringTests.title}</h3>
          <p style={leadStyle}>
            {COVER_LETTER_SECTIONS.hiringTests.leads[0]}
          </p>
        </div>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <TagCards items={HIRING_TESTS} />
        </ul>
        <AskAiButton align="end" question="자기소개서의 「테스트 전형 안내」에서 과제 종류마다 어떻게 참여하는지 설명해 주세요." />
      </CoverPanel>

      {/* Ambitions: 자기소개서 마무리 */}
      <CoverPanel id={COVER_LETTER_SECTIONS.ambitions.id}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={sectionTitleStyle}>{COVER_LETTER_SECTIONS.ambitions.title}</h3>
          <p style={leadStyle}>{COVER_LETTER_SECTIONS.ambitions.leads[0]}</p>
        </div>
        <div style={{ ...cardGridStyle, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))' }}>
          {AMBITIONS.map((item, index) => (
            <div key={item.title} className={cardClass} style={cardStyle}>
              <span aria-hidden="true" style={{ fontSize: '0.8125rem', fontWeight: 800, letterSpacing: '0.06em', color: 'var(--accent-text)' }}>{String(index + 1).padStart(2, '0')}</span>
              <h5 style={cardTitleStyle}>{item.title}</h5>
              <p style={cardTextStyle}>{item.body}</p>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={leadStyle}>
            {COVER_LETTER_AMBITIONS_CLOSING[0]}
          </p>
          <p style={leadStyle}>
            {COVER_LETTER_AMBITIONS_CLOSING[1]}
          </p>
        </div>
      </CoverPanel>

      {/* 숨겨 둔 기록 깨기를 구직용 자기소개서에서만 알린다. 포부 패널과 나눈 따로 된 패널로 두고, 챗봇 지식에는 계속 넣지 않는다. */}
      <CoverPanel id="cover-letter-easter-egg">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <p style={cardTextStyle}>
            마지막으로, 이 페이지에서만 알려 드리는 것이 하나 있습니다. 연구 페이지에 숨겨 둔 이스터에그를 아래에 접어 두었습니다. 기록의 바탕이 된 실험은{' '}
            <Link href="/about-me/research#research-cpu-simd" style={{ color: 'var(--accent-text)' }}>연구 페이지의 연산 성능 최적화 실험</Link>에서 자세히 볼 수 있고,
            기준 코드가 AI·SI 활용 방식에 따라 단계별로 어떻게 다듬어졌는지는{' '}
            <Link href="/about-me/ai-workflow#ai-workflow-simd-case" style={{ color: 'var(--accent-text)' }}>AI·SI 활용 단계 페이지의 사례</Link>에서 볼 수 있습니다.
          </p>
          <SimdRecordChallenge context="cover-letter" />
        </div>
      </CoverPanel>

      <Panel tone="fill" padding="lg" style={{ textAlign: 'center', marginTop: '20px' }}>
        <h3 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: '16px', color: 'var(--text)' }}>연구 기간의 최적화 실험이 궁금하신가요?</h3>
        <p style={{ color: 'var(--text-dim)', marginBottom: '24px' }}>
          CPU 명령 수준 최적화부터 AI·SI 에이전트 코딩 연구에 이르기까지, 다양한 실험과 도전 결과를 정리해 두었습니다.
        </p>
        <Link href="/about-me/research" className="hover-btn-primary hover-btn-inverse" style={{
          display: 'inline-block',
          padding: '12px 24px',
          background: 'var(--text)',
          color: 'var(--bg)',
          borderRadius: '8px',
          textDecoration: 'none',
          fontWeight: 600,
        }}>
          연구 경험(Research) 보러 가기
        </Link>
      </Panel>

    </div>
  );
}
