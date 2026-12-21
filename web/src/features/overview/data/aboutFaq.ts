/**
 * 소개 페이지 맨 아래 "자주 묻는 질문"의 분류와 문항을 보관하는 데이터 모듈이다.
 * 화면은 이 배열을 순회만 하므로 문항을 넣고 빼거나 순서를 바꿀 때는 이 파일만 고친다.
 */

export interface AboutFaqItem {
  /** 문항 고유 이름. 화면에서 `faq-<id>` 앵커로 쓰인다. */
  id: string;
  question: string;
  /** 한 문단이면 문자열, 여러 문단이면 배열로 쓴다. */
  answer: string | readonly string[];
  /** 답 아래에 붙는 기록 글 링크. */
  log?: { slug: string; title: string };
  /** 답 아래에 붙는 사이트 안 다른 화면 링크. */
  link?: { href: string; label: string };
}

export interface AboutFaqCategory {
  id: string;
  title: string;
  items: readonly AboutFaqItem[];
}

export const aboutFaqCategories: readonly AboutFaqCategory[] = [
  {
    id: 'values',
    title: '가치관',
    items: [
      {
        id: 'most-important-in-agent-era',
        question: '에이전트 시대에 가장 중요한 것은 무엇이라고 생각하나요?',
        answer:
          '필요한 정보를 골라 목적과 상황을 전달하는 능력처럼, 에이전트를 잘 다루는 활용 노하우도 중요합니다. 하지만 가장 중요한 것은 윤리 의식입니다. 에이전트의 성능이 좋아지면서 물리 법칙을 벗어나는 일이 아니라면 구현 자체는 어떻게든 해낼 수 있게 됐습니다. 그렇게 만든 것을 어떻게 사용할지, 법적인 문제는 없는지 검토하는 일은 별개의 이야기이고, 그 판단은 여전히 사람의 몫입니다.',
        log: { slug: 'developer-responsibility-does-not-disappear-in-gray-areas', title: '회색지대에서도 개발자의 책임은 사라지지 않습니다' },
      },
    ],
  },
  {
    id: 'engagement',
    title: '의뢰·프로젝트·합류',
    items: [
      {
        id: 'declined-work',
        question: '참여하지 않는 일이 있나요?',
        answer:
          '의뢰든 프로젝트든 조직 합류든, 불법적인 목적의 일이나 법적 위험이 명확한 업무에는 참여하지 않습니다. 법 조항에 걸리는지만 보지 않고, 그 일이 실제로 누군가에게 피해를 줄 수 있는지를 기준으로 판단합니다. 목적이나 법적 성격이 불분명하면 범위를 먼저 확인한 뒤 참여 여부를 정합니다.',
        log: { slug: 'developer-responsibility-does-not-disappear-in-gray-areas', title: '회색지대에서도 개발자의 책임은 사라지지 않습니다' },
      },
      {
        id: 'ai-si-disclosure',
        question: '결과물에 AI·SI를 사용한다는 사실을 미리 알리나요?',
        answer:
          '계약 전에 AI·SI 에이전트로 코드와 자산을 만드는 작업 방식임을 먼저 알립니다. AI·SI로 만든 코드를 쓸 수 없는 계약은 진행하지 않습니다.',
      },
      {
        id: 'work-without-agents',
        question: '에이전트 없이도 작업할 수 있나요?',
        answer:
          '에이전트를 쓰기 전부터 웹·백엔드·모바일 앱을 직접 개발해 왔고, 코드를 읽고 검증하는 일은 작성자가 누구든 같습니다. 다만 지금은 에이전트가 구현과 검증을 위한 개발 환경이라, 에이전트를 쓸 수 없는 조건의 계약이나 조직은 맞지 않는다고 미리 밝힙니다.',
        log: { slug: 'why-agent-written-code-does-not-worry-me', title: '에이전트의 코드가 걱정되지 않는 이유' },
      },
    ],
  },
  {
    id: 'agent-adoption',
    title: '에이전트·AI·SI 도입',
    items: [
      {
        id: 'ax-prerequisites',
        question: 'AX 전환을 위해 먼저 갖춰야 할 조건은 무엇인가요?',
        answer:
          '에이전트 하나를 더한다고 정리되지 않은 업무가 저절로 체계를 갖추지는 않습니다. 업무 정보가 디지털 데이터로 남고, 규칙으로 처리할 수 있는 일은 코드로 먼저 자동화해 뼈대를 만들어야 합니다. 에이전트는 그 위에서 규칙만으로는 정하기 어려운 문맥 판단을 맡는 마지막 조각에 가깝습니다.',
        log: { slug: 'prerequisites-for-ax-transformation', title: 'AX 전환을 위한 선행조건' },
      },
    ],
  },
];
