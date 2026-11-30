"use client";

import {
  useInsertionEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "../../settings/state/ThemeContext";
import {
  ChatActionsContext,
  ChatConversationContext,
  ChatPanelContext,
  ChatRequestStatusContext,
  ChatSettingsContext,
  type ChatActions,
  type ChatConversation,
  type ChatPanelState,
  type ChatRequestStatus,
  type ChatSettings,
} from "./ChatContext";
import { ChatWidget } from "../ui/ChatWidget";
import { useChatAvailability } from "../transport/useChatAvailability";
import { useChatSharedRefs } from "./useChatSharedRefs";
import { useChatSettingsState } from "./useChatSettingsState";
import { usePortfolioUiToolRuntime } from "./usePortfolioUiToolRuntime";
import { useChatActionNavigation, useChatRouteCommands } from "./useChatActionNavigation";
import { useChatPanelLifecycle } from "./useChatPanelLifecycle";
import { useChatSessionTurn } from "./useChatSessionTurn";
import { useChatGuidedTour } from "./useChatGuidedTour";

/**
 * 챗봇의 상태와 부작용을 조립해 전역에 공급하는 Provider다.
 *
 * 각 책임은 훅이 맡고 이 컴포넌트는 그 훅들을 잇고 컨텍스트에 싣기만 한다.
 * - 저장 설정과 지금 화면 설정: useChatSettingsState
 * - UI 도구 실행기(챗봇·WebMCP 공용): usePortfolioUiToolRuntime
 * - 화면 이동·앵커 스크롤·강조 연출: useChatActionNavigation, 바깥 이동 명령: useChatRouteCommands
 * - 패널 열기·닫기와 모바일 뒤로가기: useChatPanelLifecycle
 * - 서버 세션과 질문 수명(전송·스트리밍·중단·재시도·쿨다운): useChatSessionTurn
 * - 둘러보기: useChatGuidedTour
 *
 * 여러 훅이 함께 쓰는 ref는 useChatSharedRefs가 쥔다. 언마운트 정리는 선언 순서대로 돌므로
 * 공유 ref(마운트 표시)를 가장 먼저, 질문 수명(요청 중단)을 이동·패널 정리 뒤에 둔다.
 */
export function ChatProvider({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const router = useRouter();
  const { motion, pageTransition } = useTheme();
  const shared = useChatSharedRefs();
  const { availability, refreshAvailability, reportAvailability } = useChatAvailability();
  const chatSettings = useChatSettingsState();
  const {
    streamingEnabled, chatAnimation, effectiveChatAnimation, streamAnimation, effectiveStreamAnimation,
    uiSettings, motionSuppressed, setStreamingEnabled, setChatAnimation, setStreamAnimation, resetAllSettings,
  } = chatSettings;
  const { executePortfolioUiTool, uiSettingsRef } = usePortfolioUiToolRuntime({
    shared, uiSettings, setStreamAnimation, resetAllSettings,
  });
  const { actionNavigation, navigateToActionTarget, clearActionTargetHighlight } = useChatActionNavigation({
    shared, motionSuppressed, pageTransition, pathname, router,
  });
  const panelLifecycle = useChatPanelLifecycle({
    shared, availability, refreshAvailability, motion, effectiveChatAnimation, navigateToActionTarget,
  });
  const { isOpen, isClosing, closeAnimationEpoch, panelGeneration, focusInputOnOpen } = panelLifecycle;
  const { stableNavigateRoute, navigateAction, navigateGuidedTourAction } = useChatRouteCommands({
    shared, actionNavigation, navigateToActionTarget, beginMobileClose: panelLifecycle.beginMobileClose,
  });
  const turns = useChatSessionTurn({
    shared, availability, reportAvailability, streamingEnabled, executePortfolioUiTool, uiSettingsRef,
  });
  const { messages, audience, isLoading, retryWaitSeconds } = turns;
  const {
    state: guidedTour,
    step: guidedTourStep,
    inviteVisible: guidedTourInviteVisible,
    isNavigating: guidedTourNavigating,
    start: startGuidedTour,
    advance: advanceGuidedTour,
    previous: previousGuidedTourStep,
    skip: skipGuidedTourInteraction,
    stop: stopGuidedTour,
    dismissInvite: dismissGuidedTourInvite,
    returnToCurrentStep: returnToGuidedTourStep,
    beginQuestion: beginGuidedTourQuestion,
    completeQuestion: completeGuidedTourQuestion,
  } = useChatGuidedTour({ pathname, availability, navigateGuidedTourAction, clearActionTargetHighlight });

  /**
   * 조작 함수의 지금 구현이다. 렌더마다 그 렌더의 상태를 잡고 새로 만들어진다.
   * 바깥에는 아래 고정 전달 함수(actions)만 내보내고, 전달 함수는 불릴 때 이 묶음의
   * 가장 최근 반영본을 찾아 넘긴다.
   */
  const latestActions: ChatActions = {
    open: panelLifecycle.open,
    close: panelLifecycle.close,
    completeCloseAnimation: panelLifecycle.completeCloseAnimation,
    toggle: panelLifecycle.toggle,
    selectAudience: turns.selectAudience,
    setStreamingEnabled,
    setChatAnimation,
    setStreamAnimation,
    resetAllSettings,
    refreshAvailability,
    resetConversation: turns.resetConversation,
    showSettingsWebMcpGuide: turns.showSettingsWebMcpGuide,
    sendMessage: turns.sendMessage,
    stopGenerating: turns.stopGenerating,
    chooseSetting: turns.chooseSetting,
    retry: turns.retry,
    navigateRoute: stableNavigateRoute,
    executePortfolioUiTool,
    navigateAction,
    startGuidedTour,
    advanceGuidedTour,
    previousGuidedTourStep,
    skipGuidedTourInteraction,
    stopGuidedTour,
    dismissGuidedTourInvite,
    returnToGuidedTourStep,
    beginGuidedTourQuestion,
    completeGuidedTourQuestion,
  };
  const latestActionsRef = useRef(latestActions);
  // 삽입 이펙트는 커밋 때 모든 레이아웃·패시브 이펙트보다 먼저 돈다. 그래서 자식 위젯의
  // 이펙트나 그 뒤의 이벤트가 명령을 불러도 방금 반영된 렌더의 구현을 만난다.
  useInsertionEffect(() => {
    latestActionsRef.current = latestActions;
  });
  /**
   * 마운트 동안 객체와 각 함수의 참조가 바뀌지 않는 명령 묶음이다. 각 함수는 불릴 때
   * 지금 구현(latestActions의 최근 반영본)을 찾아 넘긴다. 이벤트 처리기에서 동기로 부르면
   * 그 처리기가 붙은 렌더의 구현과 같은 구현이 불린다. 렌더에 묶인 값을 지켜야 하는
   * 명령(닫힘 연출의 세대)은 부르는 쪽이 그 값을 인자로 넘긴다.
   */
  const [actions] = useState<ChatActions>(() => {
    const latest = () => latestActionsRef.current;
    return {
      open: (options) => latest().open(options),
      close: () => latest().close(),
      completeCloseAnimation: (epoch) => latest().completeCloseAnimation(epoch),
      toggle: () => latest().toggle(),
      selectAudience: (choice) => latest().selectAudience(choice),
      setStreamingEnabled: (enabled) => latest().setStreamingEnabled(enabled),
      setChatAnimation: (animation) => latest().setChatAnimation(animation),
      setStreamAnimation: (animation) => latest().setStreamAnimation(animation),
      resetAllSettings: () => latest().resetAllSettings(),
      refreshAvailability: (options) => latest().refreshAvailability(options),
      resetConversation: () => latest().resetConversation(),
      showSettingsWebMcpGuide: () => latest().showSettingsWebMcpGuide(),
      sendMessage: (content, responseMode) => latest().sendMessage(content, responseMode),
      stopGenerating: () => latest().stopGenerating(),
      chooseSetting: (setting, value) => latest().chooseSetting(setting, value),
      retry: () => latest().retry(),
      navigateRoute: (route) => latest().navigateRoute(route),
      executePortfolioUiTool: (command) => latest().executePortfolioUiTool(command),
      navigateAction: (id) => latest().navigateAction(id),
      startGuidedTour: () => latest().startGuidedTour(),
      advanceGuidedTour: () => latest().advanceGuidedTour(),
      previousGuidedTourStep: () => latest().previousGuidedTourStep(),
      skipGuidedTourInteraction: () => latest().skipGuidedTourInteraction(),
      stopGuidedTour: () => latest().stopGuidedTour(),
      dismissGuidedTourInvite: () => latest().dismissGuidedTourInvite(),
      returnToGuidedTourStep: () => latest().returnToGuidedTourStep(),
      beginGuidedTourQuestion: (targetId) => latest().beginGuidedTourQuestion(targetId),
      completeGuidedTourQuestion: (targetId) => latest().completeGuidedTourQuestion(targetId),
    };
  });

  // 아래 값들은 바뀌는 빈도에 따라 갈래를 나눠 내려보낸다. 한 갈래가 바뀌어도 다른 갈래만
  // 읽는 소비자는 다시 그려지지 않는다.
  const conversation = useMemo<ChatConversation>(
    () => ({ messages, audience }),
    [audience, messages],
  );
  const requestStatus = useMemo<ChatRequestStatus>(
    () => ({ availability, isLoading, retryWaitSeconds }),
    [availability, isLoading, retryWaitSeconds],
  );
  const settings = useMemo<ChatSettings>(
    () => ({
      streamingEnabled,
      chatAnimation,
      effectiveChatAnimation,
      streamAnimation,
      effectiveStreamAnimation,
      uiSettings,
    }),
    [chatAnimation, effectiveChatAnimation, effectiveStreamAnimation, streamAnimation, streamingEnabled, uiSettings],
  );
  const panel = useMemo<ChatPanelState>(
    () => ({
      isOpen,
      isClosing,
      closeAnimationEpoch,
      panelGeneration,
      focusInputOnOpen,
      guidedTour,
      guidedTourStep,
      guidedTourInviteVisible,
      guidedTourNavigating,
    }),
    [
      closeAnimationEpoch, focusInputOnOpen, guidedTour, guidedTourInviteVisible, guidedTourNavigating,
      guidedTourStep, isClosing, isOpen, panelGeneration,
    ],
  );

  return (
    <ChatActionsContext.Provider value={actions}>
      <ChatSettingsContext.Provider value={settings}>
        <ChatRequestStatusContext.Provider value={requestStatus}>
          <ChatPanelContext.Provider value={panel}>
            <ChatConversationContext.Provider value={conversation}>
              {children}
              <ChatWidget />
            </ChatConversationContext.Provider>
          </ChatPanelContext.Provider>
        </ChatRequestStatusContext.Provider>
      </ChatSettingsContext.Provider>
    </ChatActionsContext.Provider>
  );
}
