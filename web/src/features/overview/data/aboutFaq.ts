/**
 * 소개 페이지 맨 아래 "자주 묻는 질문"의 분류와 문항을 보관하는 데이터 모듈이다.
 * 화면은 이 배열을 순회만 하므로 문항을 넣고 빼거나 순서를 바꿀 때는 이 파일만 고친다.
 * 문항 구조(FaqCategory·FaqItem)는 공용 FAQ 부품 components/faq/FaqList에 있다.
 */
import type { FaqCategory } from '@/components/faq/FaqList';

export const aboutFaqCategories: readonly FaqCategory[] = [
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
        id: 'scope-of-work',
        question: '어디까지 맡길 수 있나요?',
        answer: [
          '에이전트를 기반으로 하는 개발 업무를 주로 하지만, 지인과의 협업을 통해 기획, 디자인, 웹 접근성을 고려한 퍼블리싱, 에이전트를 사용하지 않는 개발까지 IT 업무 전반을 함께 진행할 수 있습니다.',
          '또 개인사업자로 임가공 공장을 운영하는 가족과 거래처 인맥을 통해, 목업·금형 제작과 플라스틱 사출 같은 제조 단계까지 연계해 드릴 수 있습니다.',
          '다만 협업과 연계로 진행하는 업무는 참여하는 분들의 일정과 상황에 따라 진행이 어려울 수 있으며, 가능 여부는 상담 단계에서 확인해 안내드립니다.',
        ],
      },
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
          '계약 전에 AI·SI 에이전트로 코드와 자산을 만드는 작업 방식임을 먼저 알립니다. AI·SI로 만든 코드를 쓸 수 없는 계약은 직접 진행하지 않는 대신, 필요하면 에이전트를 사용하지 않는 지인 개발자와 연결해 드립니다. 연결 가능 여부는 상담 단계에서 확인해 안내드립니다.',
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
