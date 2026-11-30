"use client";

/**
 * 챗봇 상태와 조작 함수를 화면 전체에 흘려보내는 컨텍스트 정의다.
 *
 * 값을 실제로 만들어 넣는 쪽은 ChatProvider이고 이 파일은 계약과 접근 훅만
 * 갖는다. 카드 버튼 하나가 챗봇을 열려면 위젯 구현까지 끌고 들어와야 하는
 * 상황을 피하려고 정의를 따로 떼어 두었다.
 *
 * 값은 바뀌는 빈도에 따라 다섯 갈래로 나눈다. 컨텍스트 하나에 모두 실으면 답변이
 * 스트리밍되는 동안 글자가 올 때마다 명령 하나만 쓰는 링크·버튼까지 다시 그려진다.
 * - 명령(useChatActions): 열기·닫기·전송·이동·도구 실행. 참조가 바뀌지 않는다.
 * - 대화(useChatConversation): 말풍선 목록. 스트리밍 중 프레임마다 바뀐다.
 * - 요청 상태(useChatRequestStatus): 연결 상태·답변 대기·재시도 대기. 턴 시작과 끝에만 바뀐다.
 * - 설정(useChatSettings): 스트리밍·연출 설정과 지금 화면 설정.
 * - 패널(useChatPanel): 패널 열림·닫힘 세대·둘러보기 상태.
 */
import { createContext, useContext, type Context } from "react";
import type {
  ActionId,
  AudienceChoice,
  ChatAnimation,
  ChatAvailability,
  ChatMessage,
  ChatStreamAnimation,
  ChatUiSettings,
} from "../types";
import type {
  GuidedTourState,
  GuidedTourStep,
  GuidedTourTargetId,
} from "../onboarding/guidedTour";
import type { PortfolioUiToolExecutor } from "../../portfolio-tools/portfolioUiToolExecutor";
import type { PortfolioChoiceSetting } from "../../portfolio-tools/schema";

/**
 * 조작 함수 묶음이다. Provider가 마운트되어 있는 동안 객체와 각 함수의 참조가 바뀌지 않는다.
 * 함수는 불릴 때 가장 최근에 반영된 상태로 동작한다.
 */
export interface ChatActions {
  /** reopenAfterClose는 카드 질문처럼 닫힘 중에도 열기 의도를 보존해야 할 때만 사용한다. */
  open: (options?: { focusInput?: boolean; checkAvailability?: boolean; reopenAfterClose?: boolean }) => void;
  close: () => void;
  /**
   * 닫힘 연출이 끝났음을 알린다. 이 호출로 isClosing이 풀리고 패널이 화면에서 빠진다.
   * epoch는 연출을 시작한 닫힘 세대(useChatPanel().closeAnimationEpoch)다. 이전 닫기의 늦은
   * 연출 종료가 새로 연 패널을 닫지 않도록, 처리기를 붙인 렌더의 세대를 넘긴다.
   */
  completeCloseAnimation: (epoch?: number) => void;
  toggle: () => void;
  selectAudience: (audience: AudienceChoice) => void;
  setStreamingEnabled: (enabled: boolean) => void;
  setChatAnimation: (animation: ChatAnimation) => void;
  setStreamAnimation: (animation: ChatStreamAnimation) => void;
  /** 이 브라우저에 저장한 사이트 설정(테마·채팅·시즌 효과·배경음악)을 모두 기본값으로 되돌린다. */
  resetAllSettings: () => void;
  /** `silent`를 주면 확인 중 표시 없이 배경에서만 상태를 갱신한다. */
  refreshAvailability: (options?: { silent?: boolean }) => Promise<void>;
  /** 대화를 첫 인사말 상태로 되돌린다. 진행 중인 요청도 함께 정리된다. */
  resetConversation: () => void;
  /** 설정 화면의 WebMCP 안내를 펼친 채로 이동시킨다. 투어 마무리에서 부른다. */
  showSettingsWebMcpGuide: () => void;
  /**
   * 질문을 보낸다. responseMode는 화면 쪽 힌트이며 서버로 보내지 않는다.
   * responseMode가 explanation이면 상태를 아직 확인하지 않은(idle) 카드 질문도 바로 보낸다.
   */
  sendMessage: (
    message: string,
    responseMode?: "default" | "explanation",
  ) => Promise<void>;
  /** 생성 중인 답변을 중단한다. 그 시점까지 받은 내용은 그대로 남는다. */
  stopGenerating: () => void;
  /** 답변 말풍선의 설정 선택지 버튼이다. 대화 턴 없이 그 값을 바로 적용한다. */
  chooseSetting: (setting: PortfolioChoiceSetting, value: string) => void;
  /** 마지막 질문을 다시 보낸다. 화면 도구를 실행하지 않은 일시적 실패에서만 쓸 수 있다. */
  retry: () => Promise<void>;
  /** 포트폴리오 내부의 탭·세부 앵커 이동 연출을 공통으로 실행한다. */
  navigateRoute: (route: string) => void;
  /** 챗봇 명령과 WebMCP가 함께 사용하는 포트폴리오 UI 도구 실행기다. */
  executePortfolioUiTool: PortfolioUiToolExecutor;
  /** 답변에 붙은 이동 버튼과 안내 투어가 함께 쓰는 액션 단위 이동이다. 식별자를 실제 경로로 푸는 일은 Provider가 맡는다. */
  navigateAction: (id: ActionId) => void;
  startGuidedTour: () => void;
  advanceGuidedTour: () => void;
  previousGuidedTourStep: () => void;
  skipGuidedTourInteraction: () => void;
  stopGuidedTour: () => void;
  dismissGuidedTourInvite: () => void;
  returnToGuidedTourStep: () => void;
  beginGuidedTourQuestion: (targetId: GuidedTourTargetId) => boolean;
  completeGuidedTourQuestion: (targetId: GuidedTourTargetId) => void;
}

/** 대화 내용이다. 답변이 스트리밍되는 동안 프레임마다 바뀐다. */
export interface ChatConversation {
  messages: ChatMessage[];
  audience: AudienceChoice | null;
}

/**
 * 질문을 보낼 수 있는지 판단하는 가벼운 상태다. 카드마다 놓인 질문 버튼이 이것만 읽어,
 * 스트리밍 중 글자가 올 때가 아니라 턴의 시작·끝과 연결 상태가 바뀔 때만 다시 그려진다.
 */
export interface ChatRequestStatus {
  availability: ChatAvailability;
  /** 답변을 기다리는 중이다. 입력과 질문 버튼을 잠그는 데 쓴다. */
  isLoading: boolean;
  /** 서버가 요청한 재시도 대기 시간 중 남은 초다. 0이면 바로 재시도할 수 있다. */
  retryWaitSeconds: number;
}

/**
 * 채팅 설정이다. 사용자가 고른 설정 값과 실제 재생 값을 따로 두는 항목이 몇 개 있는데,
 * 접근성 설정으로 모션을 줄인 경우 설정 화면에는 고른 값을 그대로 보여 주면서 재생만
 * 낮추기 위해서다.
 */
export interface ChatSettings {
  streamingEnabled: boolean;
  /** 사용자가 설정 화면에서 고른 값 그대로다. 설정 UI가 이 값을 표시한다. */
  chatAnimation: ChatAnimation;
  /** 모션 정책까지 반영한 실제 재생 값이다. 위젯은 이 값으로 연출을 고른다. */
  effectiveChatAnimation: ChatAnimation;
  /** 사용자가 설정 화면에서 고른 응답 텍스트 연출이다. */
  streamAnimation: ChatStreamAnimation;
  /** 모션 정책까지 반영한 실제 재생 값이다. */
  effectiveStreamAnimation: ChatStreamAnimation;
  /** 지금 화면 설정이다. 설정 선택지의 현재 값 표시에 쓴다. */
  uiSettings: ChatUiSettings;
}

/** 패널 열림과 둘러보기 상태다. */
export interface ChatPanelState {
  isOpen: boolean;
  /** 닫힘 연출이 재생되는 중이다. 연출이 끝나기 전에 패널을 지우지 않으려고 isOpen과 따로 둔다. */
  isClosing: boolean;
  /** 지금 재생 중인 닫힘 연출의 세대다. 연출 종료를 알릴 때 completeCloseAnimation에 넘긴다. */
  closeAnimationEpoch: number;
  /** 실제 열기마다 바뀌는 패널 DOM 수명이다. 이전 animationend를 새 패널과 분리한다. */
  panelGeneration: number;
  /** 패널이 열릴 때 입력창에 초점을 줄지다. 카드 버튼으로 열 때는 답변을 가리지 않도록 false로 연다. */
  focusInputOnOpen: boolean;
  guidedTour: GuidedTourState;
  guidedTourStep: GuidedTourStep | null;
  guidedTourInviteVisible: boolean;
  guidedTourNavigating: boolean;
}

/** Provider 바깥에서 읽었는지 구분하려고 기본값을 null로 둔다. 접근 훅이 이 값을 보고 오류를 낸다. */
export const ChatActionsContext = createContext<ChatActions | null>(null);
export const ChatConversationContext = createContext<ChatConversation | null>(null);
export const ChatRequestStatusContext = createContext<ChatRequestStatus | null>(null);
export const ChatSettingsContext = createContext<ChatSettings | null>(null);
export const ChatPanelContext = createContext<ChatPanelState | null>(null);

/**
 * ChatProvider 밖에서 부르면 값이 null이라 조용히 동작이 어긋나는 대신
 * 곧바로 예외를 던진다. 반환 타입에 null이 없으므로 호출부는 매번 확인하지 않아도 된다.
 */
function useRequiredContext<T>(context: Context<T | null>, hookName: string): T {
  const value = useContext(context);
  if (!value) {
    throw new Error(`${hookName}은 ChatProvider 안에서 사용해야 합니다.`);
  }
  return value;
}

/** 챗봇 조작 함수를 읽는다. 참조가 바뀌지 않으므로 이것만 쓰는 화면은 채팅 상태 때문에 다시 그려지지 않는다. */
export function useChatActions(): ChatActions {
  return useRequiredContext(ChatActionsContext, "useChatActions");
}

/** 대화 내용을 읽는다. 스트리밍 중 프레임마다 다시 그려지므로 말풍선을 그리는 곳에서만 쓴다. */
export function useChatConversation(): ChatConversation {
  return useRequiredContext(ChatConversationContext, "useChatConversation");
}

/** 질문 가능 여부(연결 상태·답변 대기·재시도 대기)만 읽는다. */
export function useChatRequestStatus(): ChatRequestStatus {
  return useRequiredContext(ChatRequestStatusContext, "useChatRequestStatus");
}

/** 채팅 설정을 읽는다. */
export function useChatSettings(): ChatSettings {
  return useRequiredContext(ChatSettingsContext, "useChatSettings");
}

/** 패널 열림과 둘러보기 상태를 읽는다. */
export function useChatPanel(): ChatPanelState {
  return useRequiredContext(ChatPanelContext, "useChatPanel");
}

/** 모든 갈래를 합친 옛 계약이다. 새 코드는 필요한 갈래의 훅만 쓴다. */
export type ChatContextValue = ChatActions & ChatConversation & ChatRequestStatus & ChatSettings & ChatPanelState;

/**
 * 모든 갈래를 한 객체로 합쳐 읽는 호환용 훅이다. 어느 갈래가 바뀌어도 다시 그려지므로
 * 새 코드에서는 쓰지 않는다.
 */
export function useChat(): ChatContextValue {
  return {
    ...useChatActions(),
    ...useChatConversation(),
    ...useChatRequestStatus(),
    ...useChatSettings(),
    ...useChatPanel(),
  };
}
