/**
 * 자기소개서 구직 안내 구간의 "자주 묻는 질문" 분류와 문항을 보관하는 데이터 모듈이다.
 * 화면은 이 배열을 순회만 하므로 문항을 넣고 빼거나 순서를 바꿀 때는 이 파일만 고친다.
 * 문항 구조(FaqCategory·FaqItem)는 공용 FAQ 부품 components/faq/FaqList에 있다.
 */
import type { FaqCategory } from '@/components/faq/FaqList';

export const coverLetterFaqCategories: readonly FaqCategory[] = [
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
    ],
  },
];
