/**
 * 자기소개서 구직 안내 구간의 "자주 묻는 질문" 분류와 문항을 보관하는 데이터 모듈이다.
 * 화면은 이 배열을 순회만 하므로 문항을 넣고 빼거나 순서를 바꿀 때는 이 파일만 고친다.
 * 문항 구조(FaqCategory·FaqItem)는 공용 FAQ 부품 components/faq/FaqList에 있다.
 */
import type { FaqCategory } from '@/components/faq/FaqList';

export const coverLetterFaqCategories: readonly FaqCategory[] = [
  {
    id: 'collaboration',
    title: '협업 방식',
    items: [
      {
        id: 'explaining-and-disagreeing',
        question: '기술 이야기를 하거나 의견이 다를 때는 어떻게 대화하나요?',
        answer:
          '먼저 상대가 어디까지 알고 있고 무엇을 알고 싶은지 확인해 설명 깊이를 맞춥니다. 다른 방식도 시험해 볼 수 있지만, 합의한 프로젝트 규칙과 어긋나거나 외부 표준의 의미를 잘못 설명하는 경우에는 범위와 개념을 다시 맞추려고 합니다.',
      },
    ],
  },
  {
    id: 'work-environment',
    title: '근무 환경',
    items: [
      {
        id: 'drinking-smoking-disclosure',
        question: '술·담배 같은 부분을 적어 두면 구직에 불리하지 않나요?',
        answer:
          '불리할 수 있다는 것은 알고 있습니다. 그래도 이 내용은 조직을 평가하는 기준이 아니라, 서로 잘 맞는지 미리 확인하기 위해 먼저 밝히는 안내입니다. 예전 현업에서 음주 문화가 업무 스트레스의 큰 부분을 차지했던 경험이 있어서, 합류한 뒤에 맞지 않는다는 걸 알게 되기보다 처음부터 알리는 편이 서로에게 낫다고 생각합니다.',
        log: { slug: 'when-drinking-becomes-a-workplace-problem', title: '음주가 개인의 선택을 넘어 문제가 되는 순간' },
      },
      {
        id: 'overtime',
        question: '야근이나 철야도 가능한가요?',
        answer:
          '출시나 장애 대응처럼 특수한 시기에 한시적으로 대응하는 것은 가능합니다. 다만 야근이 일상적으로 반복된다면 처우나 계약 형태를 다시 협의하자고 요청합니다.',
        log: { slug: 'recovery-after-alternate-all-nighters', title: '격일 밤샘 이후의 회복 기록' },
      },
      {
        id: 'hard-to-take-roles',
        question: '맡기 어려운 업무가 있나요?',
        answer:
          '고객을 직접 상대하는 영업, 기술을 부풀려야 하는 투자 영업, 전문 디자인 업무는 맡기 어렵다고 미리 밝힙니다. 디자인은 AI·SI로 시안을 만들 수는 있지만 심미적 판단의 전문성이 없어 품질을 보장하기 어렵기 때문입니다. 디자이너가 확정한 시안을 구현하는 개발 협업은 문제없습니다.',
      },
    ],
  },
  {
    id: 'career',
    title: '경력',
    items: [
      {
        id: 'skills-during-gap',
        question: '공백기 동안 실무 감각이 떨어지지는 않았나요?',
        answer:
          '회사에 다니지 않았을 뿐 개발은 계속했습니다. 개인 게임 개발에서 시작해 단위 테스트와 프로파일링, 데이터 지향 설계, 직렬화·압축, SIMD와 벤치마크까지 해마다 주제를 넓혀 왔습니다. 작은 부업에서는 반복 작업을 직접 만든 도구로 자동화해 처리 속도를 약 3~4배로 올리기도 했습니다. 지금은 이 포트폴리오를 비롯한 여러 프로젝트를 에이전트와 함께 만들고, 직접 배포하고 운영하고 있습니다.',
      },
    ],
  },
];
