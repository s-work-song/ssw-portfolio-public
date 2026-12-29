/**
 * 자기소개서의 서사와 핵심 가치 섹션을 순서대로 표현하는 정적 서버 컴포넌트다.
 * 화면 글은 features/profile/data/coverLetter에 두고, 이 파일은 문서 구조와
 * 가독성(마크업·모양)에만 책임을 둔다. 모양은 CoverLetter.module.css와 공용 페이지 부품이 맡는다.
 */
import React from 'react';
import Link from 'next/link';
import AboutDecorativeGrid from '@/components/layout/AboutDecorativeGrid';
import { NextStepCta } from '@/components/page/NextStepCta';
import { PageHero, PageHeroLead, PageHeroTitle } from '@/components/page/PageHero';
import { SectionHeading } from '@/components/page/SectionHeading';
import { Callout, Panel, cardClassName } from '@/components/surface/Surface';
import { AskAiButton } from '@/features/chat';
import CareerTurningPointPreview from '@/features/profile/ui/CareerTurningPointPreview';
import LogReadingLink from '@/features/logs/navigation/LogReadingLink';
import SimdRecordChallenge from '@/features/research/ui/SimdRecordChallenge';
import FaqList from '@/components/faq/FaqList';
import { coverLetterFaqCategories } from '@/features/profile/data/coverLetterFaq';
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
import styles from './CoverLetter.module.css';

/** 본문 카드의 모양(공통 Card, 페이지 바탕색)과 배치. */
const cardClass = `${cardClassName({ tone: 'base' })} ${styles.card}`;

/** 자기소개서 본문 패널(옅은 점 격자 배경). 성향·취미·장점과 강점·단점과 약점 섹션이 함께 쓴다. */
function CoverPanel({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <Panel id={id} tabIndex={-1} padding="lg" className={styles.coverPanel}>
      <AboutDecorativeGrid />
      <div className={styles.coverBody}>
        {children}
      </div>
    </Panel>
  );
}

/** 꼬리표 색: join은 강조 색, warn은 옅은 주황 경고색, neutral은 중립 색. */
type TagTone = 'join' | 'warn' | 'neutral';

function Tag({ tone, placement, children }: { tone: TagTone; placement?: 'ownLine' | 'trailing'; children: React.ReactNode }) {
  return <span className={`${styles.tag} ${styles[tone]}${placement ? ` ${styles[placement]}` : ''}`}>{children}</span>;
}

/** 카드 맨 아래 「관련 기록」 줄. 카드 항목의 logs(공개 기록 slug·제목)를 그린다. */
function RelatedLogs({ logs }: { logs: readonly { slug: string; title: string }[] }) {
  return (
    <p className={`${styles.cardText} ${styles.related}`}>
      관련 기록:{' '}
      {logs.map((log, index) => (
        <React.Fragment key={log.slug}>
          {index > 0 ? ' · ' : null}
          <LogReadingLink slug={log.slug} className={styles.logLink}>「{log.title}」</LogReadingLink>
        </React.Fragment>
      ))}
    </p>
  );
}

/** 하위 묶음의 소제목과 리드(장점·강점·단점·약점). */
function Subheading({ title, lead }: { title: string; lead: string }) {
  return (
    <div className={styles.subheading}>
      <h4 className={styles.subheadingTitle}>{title}</h4>
      <p className={styles.lead}>{lead}</p>
    </div>
  );
}

interface TagCardItem {
  tag: string;
  tone: TagTone;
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
    <ul className={`${styles.cardText} ${styles.points}`}>
      {points.map((text) => <li key={text}>{text}</li>)}
    </ul>
  );
}

/**
 * 꼬리표(참여·가능·지양 등)가 붙은 카드 목록. 테스트 전형 안내와 술과 담배 섹션이 함께 쓴다.
 * headingLevel은 카드 제목의 문서 단계다. 섹션 제목(h3) 바로 아래면 4, 소제목(h4) 아래면 5다.
 * 딸린 작은 카드의 제목은 그 한 단계 아래로 둔다. 보이는 크기·굵기는 단계와 관계없이 같다.
 */
function TagCards({ items, headingLevel }: { items: readonly TagCardItem[]; headingLevel: 4 | 5 }) {
  const CardHeading = headingLevel === 4 ? 'h4' : 'h5';
  const SubCardHeading = headingLevel === 4 ? 'h5' : 'h6';
  return items.map((item) => (
    <li key={item.title} className={cardClass}>
      <CardHeading className={styles.cardTitle}>
        <Tag tone={item.tone}>{item.tag}</Tag>
        {item.title}
      </CardHeading>
      <p className={styles.cardText}>{item.body}</p>
      {item.detail?.map((text) => <p key={text} className={styles.cardText}>{text}</p>)}
      {item.points ? <CardPoints points={item.points} /> : null}
      {item.subCard ? (
        // 참여 꼬리표와 같은 강조색의 왼쪽 선으로, 바깥 카드와 다른 '딸린 설명'임을 드러낸다.
        <Callout tone="soft" bordered={false} className={styles.subCard}>
          <SubCardHeading className={styles.subCardTitle}>{item.subCard.title}</SubCardHeading>
          <p className={styles.cardText}>{item.subCard.lead}</p>
          <CardPoints points={item.subCard.points} />
          {item.subCard.after ? <p className={styles.cardText}>{item.subCard.after}</p> : null}
        </Callout>
      ) : null}
      {item.closing ? <p className={styles.cardText}>{item.closing}</p> : null}
    </li>
  ));
}

export const metadata = {
  title: '자기소개서 | Cover Letter',
  description: '가치관과 걸어온 길',
};

export default function CoverLetterPage() {
  return (
    <div className={styles.page}>

      {/* Hero Section */}
      <PageHero id="cover-letter-overview">
        <PageHeroTitle size="lg-steep">
          {COVER_LETTER_HEADLINE[0]}<br />{COVER_LETTER_HEADLINE[1]}
        </PageHeroTitle>
        <PageHeroLead size="lg-steep">
          {COVER_LETTER_LEAD}
        </PageHeroLead>
        <AskAiButton
          align="end"
          guidedTourTarget="cover-letter-overview-ask-ai"
          question={COVER_LETTER_OVERVIEW_QUESTION}
        />
      </PageHero>

      {/* Narrative Section (based on the markdown) */}
      <Panel id="cover-letter-story" tabIndex={-1} padding="lg" className={styles.storyPanel}>
        <AboutDecorativeGrid />

        <div className={styles.storyBody}>

          {COVER_LETTER_STORIES.map((story, index) => (
            <React.Fragment key={story.title}>
              {index > 0 ? <div className={styles.storyRule} /> : null}
              <div className={styles.story}>
                <div className={styles.storyNumber}>{String(index + 1).padStart(2, '0')}</div>
                <div>
                  <h3 className={styles.storyTitle}>{story.title}</h3>
                  {story.paragraphs.map((paragraph) => (
                    <p key={paragraph} className={styles.storyParagraph}>
                      {paragraph}
                    </p>
                  ))}
                  {'log' in story ? (
                    <p className={`${styles.cardText} ${styles.storyLog}`}>
                      관련 기록:{' '}
                      <LogReadingLink slug={story.log.slug} className={styles.logLink}>{`「${story.log.title}」`}</LogReadingLink>
                    </p>
                  ) : null}
                  <div className={styles.storyAsk}>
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
        <h3 className={styles.sectionTitle}>{COVER_LETTER_SECTIONS.coreValues.title}</h3>
        <div className={`${styles.cardGrid} ${styles.narrow}`}>
          {CORE_VALUES.map((item) => (
            <div key={item.title} className={`${cardClass} ${styles.valueCard}`}>
              <span aria-hidden="true" className={styles.valueBar} />
              <h4 className={`${styles.cardTitle} ${styles.large}`}>{item.title}</h4>
              <p className={styles.cardText}>{item.body}</p>
              <div className={styles.askBottom}>
                <AskAiButton align="end" question={item.question} />
              </div>
            </div>
          ))}
        </div>
      </CoverPanel>

      <CoverPanel id={COVER_LETTER_SECTIONS.personality.id}>
        <SectionHeading
          variant="stacked"
          title={COVER_LETTER_SECTIONS.personality.title}
          intro={COVER_LETTER_SECTIONS.personality.leads[0]}
        />
        <div className={styles.cardGrid}>
          {TRAITS.map((item) => (
            <div key={item.label} className={`${cardClass} ${styles.traitCard}`}>
              <span aria-hidden="true" className={styles.traitBar} />
              <Tag tone="join" placement="ownLine">{item.label}</Tag>
              <h4 className={styles.cardTitle}>{item.title}</h4>
              <p className={styles.cardText}>{item.body}</p>
              {item.bodyMore?.map((paragraph) => <p key={paragraph} className={styles.cardText}>{paragraph}</p>)}
            </div>
          ))}
        </div>
        <AskAiButton align="end" question="자기소개서의 「성향」에 적힌 성향이 실제 작업과 협업에서 어떻게 드러나는지 사례와 함께 설명해 주세요." />
      </CoverPanel>

      {/* Hobbies */}
      <CoverPanel id={COVER_LETTER_SECTIONS.hobbies.id}>
        <SectionHeading
          variant="stacked"
          title={COVER_LETTER_SECTIONS.hobbies.title}
          intro={COVER_LETTER_SECTIONS.hobbies.leads[0]}
        />
        <div className={styles.cardGrid}>
          {HOBBIES.map((item) => (
            <div key={item.title} className={cardClass}>
              <h4 className={styles.cardTitle}>{item.title}</h4>
              <p className={styles.cardText}>{item.body}</p>
              {item.logs ? <RelatedLogs logs={item.logs} /> : null}
            </div>
          ))}
        </div>
        <div className={styles.interests}>
          <span className={`${styles.cardText} ${styles.emphasis}`}>앞으로 탐구하고 싶은 분야</span>
          {NEXT_INTERESTS.map((name) => (
            <span key={name} className={styles.interest}>{name}</span>
          ))}
        </div>
        <AskAiButton align="end" question="자기소개서의 「취미와 관심사」가 개발 방식이나 지금의 작업과 어떻게 이어지는지 설명해 주세요." />
      </CoverPanel>

      {/* 구직 안내의 시작: 여기부터 아래(경력의 전환점·장점과 강점·단점과 약점·지원 분야·컬처 핏·채용 과제·포부)는 구직용으로만 덧붙인 내용임을 알린다. */}
      <CoverPanel id={COVER_LETTER_SECTIONS.jobGuide.id}>
        <SectionHeading
          variant="stacked"
          eyebrow={COVER_LETTER_SECTIONS.jobGuide.eyebrow}
          title={COVER_LETTER_SECTIONS.jobGuide.title}
          intro={COVER_LETTER_SECTIONS.jobGuide.leads[0]}
        />
      </CoverPanel>

      <CareerTurningPointPreview />

      {/* Merits and strengths: 좋은 면(장점은 성향과 태도, 강점은 역량). 아래 단점과 약점과 같은 순서(성향 → 역량·이력)로 둔다. */}
      <CoverPanel id={COVER_LETTER_SECTIONS.strengths.id}>
        <SectionHeading
          variant="stacked"
          title={COVER_LETTER_SECTIONS.strengths.title}
          intro={COVER_LETTER_SECTIONS.strengths.leads[0]}
        />
        <div className={styles.subsection}>
          <Subheading title={COVER_LETTER_SUBSECTIONS.merits.title} lead={COVER_LETTER_SUBSECTIONS.merits.lead} />
          <div className={styles.cardGrid}>
            {MERITS.map((item) => (
              <div key={item.title} className={cardClass}>
                <h5 className={styles.cardTitle}>{item.title}</h5>
                {item.paragraphs.map((paragraph) => <p key={paragraph} className={styles.cardText}>{paragraph}</p>)}
                {item.logs ? <RelatedLogs logs={item.logs} /> : null}
              </div>
            ))}
          </div>
        </div>
        <div className={styles.subsection}>
          <Subheading title={COVER_LETTER_SUBSECTIONS.strengths.title} lead={COVER_LETTER_SUBSECTIONS.strengths.lead} />
          <div className={styles.cardGrid}>
            {STRENGTHS.map((item) => (
              <div key={item.title} className={cardClass}>
                <h5 className={styles.cardTitle}>{item.title}</h5>
                {item.paragraphs.map((paragraph) => <p key={paragraph} className={styles.cardText}>{paragraph}</p>)}
              </div>
            ))}
          </div>
        </div>
        <AskAiButton align="end" question="자기소개서의 「장점과 강점」에 적힌 성향과 역량의 좋은 면을 실제 사례와 함께 설명해 주세요." />
      </CoverPanel>

      {/* Flaws and weaknesses: 아쉬운 면(단점은 성향과 태도, 약점은 이력). 서류 이야기인 약점을 맨 끝에 둔다. */}
      <CoverPanel id={COVER_LETTER_SECTIONS.weaknesses.id}>
        <SectionHeading
          variant="stacked"
          title={COVER_LETTER_SECTIONS.weaknesses.title}
          intro={COVER_LETTER_SECTIONS.weaknesses.leads[0]}
        />
        <div className={styles.subsection}>
          <Subheading title={COVER_LETTER_SUBSECTIONS.flaws.title} lead={COVER_LETTER_SUBSECTIONS.flaws.lead} />
          <div className={styles.cardGrid}>
            {FLAWS.map((item) => (
              <div key={item.title} className={cardClass}>
                <h5 className={styles.cardTitle}>{item.title}</h5>
                <p className={styles.cardText}>
                  <Tag tone="neutral">단점</Tag>
                  {item.weakness}
                </p>
                {'examples' in item && item.examples ? <CardPoints points={item.examples} /> : null}
                <div aria-hidden="true" className={styles.cardRule} />
                <p className={styles.cardText}>
                  <Tag tone="join">보완</Tag>
                  {item.remedy}
                </p>
                {item.logs ? <RelatedLogs logs={item.logs} /> : null}
              </div>
            ))}
          </div>
        </div>
        <div className={styles.subsection}>
          <Subheading title={COVER_LETTER_SUBSECTIONS.weaknesses.title} lead={COVER_LETTER_SUBSECTIONS.weaknesses.lead} />
          <div className={styles.cardGrid}>
            {WEAKNESSES.map((item) => (
              <div key={item.title} className={cardClass}>
                <h5 className={styles.cardTitle}>{item.title}</h5>
                <p className={styles.cardText}>
                  <Tag tone="neutral">약점</Tag>
                  {item.weakness}
                </p>
                <div aria-hidden="true" className={styles.cardRule} />
                <p className={styles.cardText}>
                  <Tag tone="join">생각</Tag>
                  {item.remedy}
                </p>
                {item.remedyMore?.map((paragraph) => <p key={paragraph} className={styles.cardText}>{paragraph}</p>)}
                {item.logs ? <RelatedLogs logs={item.logs} /> : null}
              </div>
            ))}
          </div>
        </div>
        <AskAiButton align="end" question="자기소개서의 「단점과 약점」에 적힌 단점을 보완하는 방식과 약점에 대한 생각을 실제 사례와 함께 설명해 주세요." />
      </CoverPanel>

      {/* Job scope: 컬처 핏 앞의 구직 안내 */}
      <CoverPanel id={COVER_LETTER_SECTIONS.jobScope.id}>
        <SectionHeading
          variant="stacked"
          eyebrow={COVER_LETTER_SECTIONS.jobScope.eyebrow}
          title={COVER_LETTER_SECTIONS.jobScope.title}
          intro={COVER_LETTER_SECTIONS.jobScope.leads}
        />
      </CoverPanel>

      {/* Culture fit: 구직 안내 묶음(함께 일할 때 중요하게 보는 것·술과 담배) */}
      <section id="cover-letter-culture-fit" tabIndex={-1} aria-labelledby="cover-letter-culture-fit-title" className={styles.cultureFit}>
        <CoverPanel id={COVER_LETTER_SECTIONS.cultureFit.id}>
          <SectionHeading
            variant="stacked"
            eyebrow={COVER_LETTER_SECTIONS.cultureFit.eyebrow}
            title={COVER_LETTER_SECTIONS.cultureFit.title}
            titleAs="h2"
            titleId="cover-letter-culture-fit-title"
            intro={COVER_LETTER_SECTIONS.cultureFit.leads[0]}
          />
        </CoverPanel>

      {/* Work priorities and conditions */}
      <CoverPanel id={COVER_LETTER_SECTIONS.values.id}>
        <SectionHeading
          variant="stacked"
          title={COVER_LETTER_SECTIONS.values.title}
          intro={COVER_LETTER_SECTIONS.values.leads[0]}
        />
        <ol className={styles.stackList}>
          {PRIORITIES.map((item, index) => (
            <li key={item.title} className={`${cardClass} ${styles.priorityCard}`}>
              <span aria-hidden="true" className={styles.priorityNumber}>
                {String(index + 1).padStart(2, '0')}
              </span>
              <div className={styles.priorityBody}>
                <h4 className={styles.cardTitle}>
                  {item.title}
                  {item.required ? <Tag tone="join" placement="trailing">필수</Tag> : null}
                </h4>
                <p className={styles.cardText}>{item.body}</p>
                {item.detail?.map((text) => <p key={text} className={styles.cardText}>{text}</p>)}
                {item.log ? (
                  <p className={`${styles.cardText} ${styles.small}`}>
                    {item.log.lead}:{' '}
                    <LogReadingLink slug={item.log.slug} className={styles.logLink}>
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
        <SectionHeading
          variant="stacked"
          title={COVER_LETTER_SECTIONS.drinkingSmoking.title}
          intro={COVER_LETTER_SECTIONS.drinkingSmoking.leads}
        />
        <div className={styles.topic}>
          <h4 className={styles.subheadingTitle}>술</h4>
          <ul className={styles.stackList}>
            <TagCards items={DRINKING} headingLevel={5} />
          </ul>
          <p className={`${styles.cardText} ${styles.small}`}>
            음주와 관련된 기록:{' '}
            {DRINKING_LOGS.map((log, index) => (
              <React.Fragment key={log.slug}>
                {index > 0 ? ' · ' : null}
                <LogReadingLink slug={log.slug} className={styles.logLink}>「{log.title}」</LogReadingLink>
              </React.Fragment>
            ))}
          </p>
        </div>
        <div className={styles.topic}>
          <h4 className={styles.subheadingTitle}>담배</h4>
          <ul className={styles.stackList}>
            <TagCards items={SMOKING} headingLevel={5} />
          </ul>
        </div>
        <AskAiButton align="end" question="자기소개서의 「술과 담배」에서 회식과 흡연에 대해 어디까지 괜찮고 어디부터 지양하는지 설명해 주세요." />
      </CoverPanel>
      </section>

      {/* Hiring tests: 컬처 핏 밖의 구직 안내 */}
      <CoverPanel id={COVER_LETTER_SECTIONS.hiringTests.id}>
        <SectionHeading
          variant="stacked"
          eyebrow={COVER_LETTER_SECTIONS.hiringTests.eyebrow}
          title={COVER_LETTER_SECTIONS.hiringTests.title}
          intro={COVER_LETTER_SECTIONS.hiringTests.leads[0]}
        />
        <ul className={styles.stackList}>
          <TagCards items={HIRING_TESTS} headingLevel={4} />
        </ul>
        <AskAiButton align="end" question="자기소개서의 「테스트 전형 안내」에서 과제 종류마다 어떻게 참여하는지 설명해 주세요." />
      </CoverPanel>

      {/* FAQ: 구직 안내 구간의 자주 묻는 질문. 문항은 features/profile/data/coverLetterFaq에서만 고친다. */}
      <CoverPanel id={COVER_LETTER_SECTIONS.faq.id}>
        <SectionHeading
          variant="stacked"
          eyebrow={COVER_LETTER_SECTIONS.faq.eyebrow}
          title={COVER_LETTER_SECTIONS.faq.title}
          intro={COVER_LETTER_SECTIONS.faq.leads[0]}
        />
        <FaqList categories={coverLetterFaqCategories} anchorPrefix="cover-letter-faq" />
      </CoverPanel>

      {/* Ambitions: 자기소개서 마무리 */}
      <CoverPanel id={COVER_LETTER_SECTIONS.ambitions.id}>
        <SectionHeading
          variant="stacked"
          title={COVER_LETTER_SECTIONS.ambitions.title}
          intro={COVER_LETTER_SECTIONS.ambitions.leads[0]}
        />
        <div className={`${styles.cardGrid} ${styles.narrow}`}>
          {AMBITIONS.map((item, index) => (
            <div key={item.title} className={cardClass}>
              <span aria-hidden="true" className={styles.ambitionNumber}>{String(index + 1).padStart(2, '0')}</span>
              <h4 className={styles.cardTitle}>{item.title}</h4>
              <p className={styles.cardText}>{item.body}</p>
            </div>
          ))}
        </div>
        <div className={styles.leadStack}>
          {COVER_LETTER_AMBITIONS_CLOSING.map((paragraph) => <p key={paragraph} className={styles.lead}>{paragraph}</p>)}
        </div>
      </CoverPanel>

      {/* 숨겨 둔 기록 깨기를 구직용 자기소개서에서만 알린다. 포부 패널과 나눈 따로 된 패널로 두고, 챗봇 지식에는 계속 넣지 않는다. */}
      <CoverPanel id="cover-letter-easter-egg">
        <div className={styles.easterEgg}>
          <p className={styles.cardText}>
            마지막으로, 이 페이지에서만 알려 드리는 것이 하나 있습니다. 연구 페이지에 숨겨 둔 이스터에그를 아래에 접어 두었습니다. 기록의 바탕이 된 실험은{' '}
            <Link href="/about-me/research#research-cpu-simd" className={styles.inlineLink}>연구 페이지의 연산 성능 최적화 실험</Link>에서 자세히 볼 수 있고,
            기준 코드가 AI·SI 활용 방식에 따라 단계별로 어떻게 다듬어졌는지는{' '}
            <Link href="/about-me/ai-workflow#ai-workflow-simd-case" className={styles.inlineLink}>AI·SI 활용 단계 페이지의 사례</Link>에서 볼 수 있습니다.
          </p>
          <SimdRecordChallenge context="cover-letter" />
        </div>
      </CoverPanel>

      <NextStepCta
        variant="spacious"
        title="연구 기간의 최적화 실험이 궁금하신가요?"
        description="CPU 명령 수준 최적화부터 AI·SI 에이전트 코딩 연구에 이르기까지, 다양한 실험과 도전 결과를 정리해 두었습니다."
        href="/about-me/research"
        label="연구 경험(Research) 보러 가기"
      />

    </div>
  );
}
