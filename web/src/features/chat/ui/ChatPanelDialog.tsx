"use client";

/**
 * 채팅 대화창이다. 패널 머리·말풍선 목록·온보딩·패널 안 둘러보기 카드·입력창과, 그 DOM에 붙는
 * 일(바닥 고정 스크롤·포커스 관리·젤리 연출·고정 패널 너비 조절)을 맡는다.
 *
 * 위젯 셸(ChatWidget)이 패널을 한 번 원하면 그 뒤로는 늘 마운트해 둔다. 닫혀 있는 동안에는
 * 아무것도 그리지 않지만 입력 중이던 글·사용한 추천 질문·포커스 기록은 그대로 남아, 닫았다
 * 다시 열어도 이어진다. 셸이 정한 배치(모바일·고정 패널·둘러보기 카드 위치)와 플로팅 버튼
 * 참조는 props로 받고, 대화 상태는 채팅 컨텍스트에서 직접 읽는다.
 */
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useTheme } from "../../settings/state/ThemeContext";
import {
  CHAT_QUICK_START_OPTION_BY_ACTION_ID,
  GUIDED_TOUR_CHAT_GUIDE,
} from "../constants";
import {
  useChatActions,
  useChatConversation,
  useChatPanel,
  useChatRequestStatus,
  useChatSettings,
} from "../state/ChatContext";
import { GuidedTourCard } from "../onboarding/GuidedTourCard";
import { ChatOnboarding } from "../onboarding/ChatOnboarding";
import { projectChatViewModel, suggestedQuestionKey } from "../view-model/chatViewModel.ts";
import {
  ChatAvailabilityCheckingScreen,
  ChatOfflineBanner,
  ChatOfflineScreen,
} from "./ChatOfflineNotice";
import { MessageItem } from "./MessageItem";
import { ChatPanelHeader } from "./ChatPanelHeader";
import { useChatInputHistory } from "../history/useChatInputHistory";
import { CHAT_ACTION_RESTORE_CHAT_INPUT_EVENT } from "../navigation";
import type { ActionId, AudienceChoice } from "../types";
import {
  chooseAudience as chooseAudienceFor,
  composerSubmitDisabled,
  listenChatInputRestore,
  scheduleOpenFocus,
  startQuickAction as startQuickActionFor,
  submitChatDraft,
  trackResponseFocusRestore,
} from "./chatPanelDom";
import { useBottomPinnedScroll } from "./useBottomPinnedScroll";
import { useDockResize } from "./useDockResize";
import { useJellyPanel } from "./useJellyPanel";
import type { GuidedTourControls } from "./useGuidedTourControls";
import styles from "./ChatWidget.module.css";

// 패널 수명이 여는 순간 이 모듈과 함께 마크다운 렌더러를 미리 부르도록 다시 내보낸다(chatPanelLoader).
export { loadMarkdownRenderer } from "./MessageItem";

/** 이 시간 동안 새 텍스트가 오지 않으면 "오래 걸리는 중" 안내로 바꾼다. */
const SLOW_RESPONSE_NOTICE_MS = 20_000;
/** 젤리 엔진이 콘텐츠 래퍼를 찾을 때 쓰는 전역 클래스명(엔진 계약)이다. */
const JELLY_CONTENT_CLASS = "chat-content-wrapper";

export interface ChatPanelDialogProps {
  isMobile: boolean;
  isDocked: boolean;
  /** 둘러보기 카드를 패널 안에 붙이는지다. */
  guidedTourInternal: boolean;
  /** 둘러보기 카드가 패널 밖(셸)에 떠 있는지다. */
  guidedTourExternal: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  externalTourChatButtonRef: RefObject<HTMLButtonElement | null>;
  tourControls: GuidedTourControls;
  activeQuickDestination: ActionId | null;
  setActiveQuickDestination: (destination: ActionId | null) => void;
}

/** 채팅 대화창을 그린다. 닫혀 있으면 아무것도 그리지 않지만 상태와 effect는 유지한다. */
export function ChatPanelDialog({
  isMobile, isDocked, guidedTourInternal, guidedTourExternal, triggerRef, externalTourChatButtonRef,
  tourControls, activeQuickDestination, setActiveQuickDestination,
}: Readonly<ChatPanelDialogProps>) {
  const { motion } = useTheme();
  const {
    isOpen,
    isClosing,
    closeAnimationEpoch,
    panelGeneration,
    guidedTour,
    guidedTourStep,
    guidedTourNavigating,
    focusInputOnOpen,
  } = useChatPanel();
  const { isLoading, availability, retryWaitSeconds } = useChatRequestStatus();
  const { messages, audience } = useChatConversation();
  const {
    streamingEnabled,
    effectiveChatAnimation,
    effectiveStreamAnimation,
    uiSettings,
  } = useChatSettings();
  const {
    close,
    completeCloseAnimation,
    selectAudience,
    refreshAvailability,
    resetConversation,
    sendMessage,
    stopGenerating,
    chooseSetting,
    retry,
    navigateAction,
    stopGuidedTour,
    returnToGuidedTourStep,
  } = useChatActions();
  const [draft, setDraft] = useState("");
  const [usedSuggestedQuestionKeys, setUsedSuggestedQuestionKeys] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const panelRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const wasLoadingRef = useRef(isLoading);
  const focusWasInsidePanelDuringLoadingRef = useRef(false);
  const wasOpenRef = useRef(false);
  const focusPanelGenerationRef = useRef(panelGeneration);
  const chatVm = useMemo(() => projectChatViewModel({
    messages, availability, guidedTourStatus: guidedTour.status, isLoading, retryWaitSeconds,
    usedSuggestedQuestionKeys,
  }), [messages, availability, guidedTour.status, isLoading, retryWaitSeconds,
    usedSuggestedQuestionKeys]);
  const { canSend, inputHistory, onboarding, lastMessageLength, streamingContentLength } = chatVm;
  const userMessageCount = inputHistory.length;
  const { showCheckingScreen, showOfflineScreen, showOfflineBanner, composerVisible } = chatVm.availability;
  const {
    changeValue: changeDraft,
    handleHistoryKeyDown,
    resetNavigation: resetInputHistoryNavigation,
  } = useChatInputHistory({
    entries: inputHistory,
    value: draft,
    inputRef,
    onValueChange: setDraft,
  });
  const dockResizeHandle = useDockResize();
  const [slowResponse, setSlowResponse] = useState(false);

  // 새 텍스트가 도착할 때마다 안내를 되돌리고 타이머를 다시 건다.
  useEffect(() => {
    const reset = window.setTimeout(() => setSlowResponse(false), 0);
    if (!isLoading) return () => window.clearTimeout(reset);
    const notice = window.setTimeout(
      () => setSlowResponse(true),
      SLOW_RESPONSE_NOTICE_MS,
    );
    return () => {
      window.clearTimeout(reset);
      window.clearTimeout(notice);
    };
  }, [isLoading, streamingContentLength]);

  /**
   * 빠른 시작을 실행한다. 질문 전송과 콘텐츠 이동을 함께 시작한다.
   *
   * 이동은 다음 프레임으로 미룬다. 같은 프레임에 라우팅까지 밀어 넣으면
   * 방금 추가한 사용자 말풍선이 그려지기 전에 화면이 흔들리기 때문이다.
   */
  const startQuickAction = useCallback(
    (prompt: string, actionId: ActionId) => startQuickActionFor({
      canSend, setActiveQuickDestination, sendMessage, navigateAction,
      requestAnimationFrame: (callback) => window.requestAnimationFrame(callback),
    }, prompt, actionId),
    [canSend, navigateAction, sendMessage, setActiveQuickDestination],
  );

  /** 온보딩에서 관점을 고르면 저장하고 그 관점의 첫 질문을 바로 보낸다. */
  const chooseAudience = useCallback(
    (choice: AudienceChoice, prompt: string) => chooseAudienceFor({ canSend, selectAudience, sendMessage }, choice, prompt),
    [canSend, selectAudience, sendMessage],
  );

  /** 연결 상태를 다시 확인한다(오프라인 안내의 "다시 확인"). */
  const checkAvailabilityAgain = useCallback(() => {
    void refreshAvailability();
  }, [refreshAvailability]);

  /**
   * 답변 아래 액션 버튼을 눌렀을 때의 동작이다.
   *
   * 빠른 시작 목적지면 온보딩과 똑같이 질문 전송과 이동을 함께 시작하고,
   * 그 밖의 액션은 이동만 한다. 이동만 하는 경우에는 현재 목적지 표시를
   * 비워 다음 답변에서 액션이 다시 노출되게 한다.
   */
  const activateResponseAction = useCallback(
    (actionId: ActionId) => {
      const quickStartOption = CHAT_QUICK_START_OPTION_BY_ACTION_ID.get(actionId);
      if (quickStartOption) {
        startQuickAction(quickStartOption.prompt, quickStartOption.actionId);
        return;
      }
      setActiveQuickDestination(null);
      navigateAction(actionId);
    },
    [navigateAction, setActiveQuickDestination, startQuickAction],
  );

  /**
   * 추천 질문을 눌러 그대로 보낸다.
   * 같은 질문이 다시 제안되지 않도록 사용한 질문의 키를 기록해 둔다.
   * 누른 버튼은 전송과 함께 비활성화되며 사라져 포커스가 본문으로 빠진다. 그러면 응답 뒤
   * 입력창 복원도 건너뛰므로 PC에서는 보내기 전에 입력창으로 옮겨 둔다. 모바일은 키보드가
   * 답변을 가리지 않도록 옮기지 않는다.
   */
  const askSuggestedQuestion = useCallback(
    (question: string) => {
      if (!canSend) return;
      const key = suggestedQuestionKey(question);
      if (key) {
        setUsedSuggestedQuestionKeys((current) => {
          const next = new Set(current);
          next.add(key);
          return next;
        });
      }
      if (!isMobile) inputRef.current?.focus({ preventScroll: true });
      void sendMessage(question, "explanation");
    },
    [canSend, isMobile, sendMessage],
  );

  /** 실패한 답변을 다시 시도한다. */
  const handleRetry = useCallback(() => {
    void retry();
  }, [retry]);

  /** 응답 중 패널 안에 포커스가 있었는지 기록한다(응답 후 복원 판단용). */
  const handlePanelFocusCapture = useCallback(() => {
    if (isLoading) focusWasInsidePanelDuringLoadingRef.current = true;
  }, [isLoading]);

  /**
   * 포커스가 패널 밖으로 나가면 복원 대상에서 제외한다.
   * 사용자가 다른 곳을 보러 나갔다면 응답이 끝났다고 끌어오지 않는다.
   */
  const handlePanelBlurCapture = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      if (!isLoading) return;
      const nextTarget = event.relatedTarget;
      if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
        focusWasInsidePanelDuringLoadingRef.current = false;
      }
    },
    [isLoading],
  );

  // 응답이 끝나면 입력창으로 포커스를 되돌린다. 다만 응답 중에 사용자가
  // 패널 밖으로 나갔다면 끌어오지 않는다. 읽던 자리를 뺏는 셈이 된다.
  useEffect(() => trackResponseFocusRestore({
    window, document, panelGeneration, isLoading, isOpen, isClosing, availability,
    focusPanelGenerationRef, focusWasInsidePanelDuringLoadingRef, wasLoadingRef, panelRef, inputRef,
  }), [availability, isClosing, isLoading, isOpen, panelGeneration]);

  // 도구가 화면을 옮긴 뒤 보내는 복원 신호를 받아 입력창을 다시 잡는다.
  useEffect(() => listenChatInputRestore({
    window, eventName: CHAT_ACTION_RESTORE_CHAT_INPUT_EVENT,
    canRestore: isOpen && !isClosing && availability === "online", inputRef,
  }), [availability, isClosing, isOpen, panelGeneration]);

  const { messageListRef, listHandlers, handleInputFocus, handleInputBlur } = useBottomPinnedScroll({
    isOpen, isClosing, isMobile, isDocked, motion, panelGeneration, guidedTourInternal, guidedTourExternal,
    isLoading, userMessageCount, messageCount: messages.length, lastMessageLength,
  });

  // 닫히기 시작하면 입력창 포커스를 놓아 모바일 키보드가 먼저 내려가게 한다.
  useEffect(() => {
    if (isClosing) inputRef.current?.blur();
  }, [isClosing]);

  // 열면 입력창으로, 닫으면 플로팅 버튼으로 포커스를 옮긴다. 모바일에서는
  // 요청한 경우에만 입력창을 잡는다. 여는 즉시 키보드가 올라오면 패널이 가려진다.
  useEffect(() => scheduleOpenFocus({
    window, isOpen, isClosing, availability, isMobile, focusInputOnOpen, wasOpenRef, inputRef, triggerRef,
  }), [availability, focusInputOnOpen, isClosing, isMobile, isOpen, panelGeneration, triggerRef]);

  // 연출 옵션은 PC 패널에만 적용하고, 모바일은 기존 미디어쿼리 동작을 그대로 둔다.
  const { isJelly, surfaceReady: jellySurfaceReady } = useJellyPanel({
    wanted: !isMobile && !isDocked && effectiveChatAnimation === "jelly",
    isOpen, isClosing, isDocked, panelGeneration, panelRef, triggerRef, externalTourChatButtonRef,
    guidedTourExternal,
  });
  const isSlide =
    !isMobile && !isDocked && effectiveChatAnimation === "slide";
  // 텍스트 연출은 모바일에도 적용하되, 스트리밍이 꺼져 있으면 재생할 대상이 없다.
  const streamAnimation = streamingEnabled ? effectiveStreamAnimation : "none";
  const revealCompletionControls = streamAnimation !== "none";

  /**
   * 입력창의 질문을 보낸다.
   * 공백만 있거나 응답 중이거나 온라인이 아니면 보내지 않는다. 입력값은 전송
   * 직전에 비워, 답변을 기다리는 동안 같은 질문을 다시 보내지 않게 한다.
   */
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await submitChatDraft({ draft, canSend, resetInputHistoryNavigation, setDraft, sendMessage });
  };

  /**
   * 입력창 키 입력을 해석한다.
   * 히스토리 탐색(위·아래)이 먼저 처리하고, 남은 Enter는 전송으로 본다.
   * Shift+Enter는 줄바꿈이다.
   */
  const handleInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (handleHistoryKeyDown(event)) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  /**
   * 패널 전체의 키 입력을 처리한다.
   *
   * PC에서 Escape는 닫기다. 모바일에서는 패널이 화면을 덮는 모달이라 Tab이
   * 패널 밖으로 나가지 않도록 첫·마지막 요소를 이어 붙인다.
   */
  const handleDialogKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape" && !isMobile) {
      event.preventDefault();
      close();
      return;
    }

    if (event.key !== "Tab" || !isMobile || !panelRef.current) return;
    const focusable = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ),
    );
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  /** 새 대화를 시작한다. 입력 중이던 글과 사용한 추천 질문 기록도 비운다. */
  const startNewConversation = () => {
    resetInputHistoryNavigation("");
    setDraft("");
    setUsedSuggestedQuestionKeys(new Set());
    resetConversation();
  };

  if (!isOpen) return null;

  const backdropClassName = `${styles.backdrop} ${
    isClosing ? styles.backdropClosing : ""
  }`;
  const panelClassName = [
    styles.panel,
    isClosing ? styles.panelClosing : "",
    isDocked ? styles.panelDocked : "",
    guidedTourExternal && isOpen ? styles.panelTourExternal : "",
    isSlide ? styles.panelSlide : "",
    isJelly ? styles.panelJelly : "",
    isJelly && jellySurfaceReady ? styles.panelJellySettled : "",
  ]
    .filter(Boolean)
    .join(" ");
  const contentWrapperClassName = `${styles.contentWrapper}${
    isJelly ? ` ${JELLY_CONTENT_CLASS}` : ""
  }`;

  return (
    <>
      <button
        className={backdropClassName}
        type="button"
        aria-label="채팅 닫기"
        onClick={close}
      />
      <section
        key={panelGeneration}
        id="portfolio-chat-dialog"
        ref={panelRef}
        className={panelClassName}
        role="dialog"
        aria-modal={isMobile}
        aria-labelledby="portfolio-chat-title"
        onKeyDown={handleDialogKeyDown}
        onFocusCapture={handlePanelFocusCapture}
        onBlurCapture={handlePanelBlurCapture}
        onAnimationEnd={(event) => {
          // 이 렌더의 닫힘 세대를 넘긴다. 명령은 늘 최신 상태로 동작하므로, 세대를 넘기지
          // 않으면 이전 닫기의 늦은 animationend가 새로 연 패널을 닫을 수 있다.
          if (isClosing && event.target === event.currentTarget) {
            completeCloseAnimation(closeAnimationEpoch);
          }
        }}
      >
        {isDocked && (
          <div className={styles.dockResizeHandle} {...dockResizeHandle} />
        )}
        {/* 젤리 캔버스가 패널 밖까지 그려지도록 콘텐츠 클리핑은 이 래퍼가 맡는다. */}
        <div className={contentWrapperClassName}>
          <ChatPanelHeader
            availability={availability}
            resetDisabled={
              messages.length === 1 &&
              messages[0]?.kind === "greeting" &&
              audience === null
            }
            onResetConversation={startNewConversation}
            onClose={close}
          />

          <div
            ref={messageListRef}
            className={styles.body}
            aria-busy={availability === "checking"}
            {...listHandlers}
          >
            {showCheckingScreen ? (
              <ChatAvailabilityCheckingScreen onStartGuidedTour={tourControls.startFromChat} />
            ) : showOfflineScreen ? (
              <ChatOfflineScreen onRetry={checkAvailabilityAgain} onStartGuidedTour={tourControls.startFromChat} />
            ) : (
              <div className={styles.messages}>
              {showOfflineBanner && (
                <ChatOfflineBanner
                  onRetry={checkAvailabilityAgain}
                  onStartGuidedTour={guidedTour.status === "active" ? undefined : tourControls.startFromChat}
                />
              )}
              {chatVm.rows.map((row) => (
                <Fragment key={row.message.id}>
                  <MessageItem
                    message={row.message}
                    activeQuickDestination={activeQuickDestination}
                    streamAnimation={streamAnimation}
                    includeComplement={row.includeComplement}
                    suggestedQuestions={row.suggestedQuestions}
                    revealCompletionControls={revealCompletionControls}
                    slowResponse={slowResponse}
                    canRetry={row.canRetry}
                    retryWaitSeconds={row.retryWaitSeconds}
                    canSend={canSend}
                    onActivateAction={activateResponseAction}
                    onAskSuggestedQuestion={askSuggestedQuestion}
                    onRetry={handleRetry}
                    uiSettings={row.message.settingChoice ? uiSettings : undefined}
                    onChooseSetting={chooseSetting}
                  />
                  {row.showTourIntro && onboarding.tourIntroVisible && (
                    <article
                      className={`${styles.message} ${styles.assistantMessage}`}
                      aria-label="둘러보기 진행 안내"
                    >
                      <p className={styles.messageText}>{GUIDED_TOUR_CHAT_GUIDE}</p>
                    </article>
                  )}
                  {row.showOnboarding && onboarding.visible && (
                    <ChatOnboarding
                      disabled={onboarding.disabled}
                      audience={audience}
                      onStartGuidedTour={tourControls.startFromChat}
                      onShowSettingsGuide={tourControls.showSettingsGuideFromOnboarding}
                      onStartQuickAction={startQuickAction}
                      onSelectAudience={chooseAudience}
                    />
                  )}
                </Fragment>
              ))}
              </div>
            )}
            {guidedTourInternal && (
              <GuidedTourCard
                state={guidedTour}
                step={guidedTourStep}
                isNavigating={guidedTourNavigating}
                placement="panel"
                animateEntrance
                aiAvailable={availability === "online"}
                onPrevious={tourControls.previous}
                onNext={tourControls.next}
                onSkip={tourControls.skipInteraction}
                onStop={stopGuidedTour}
                onReturnToCurrentStep={returnToGuidedTourStep}
                onRestart={tourControls.restart}
                onShowSettingsGuide={tourControls.showSettingsGuideAfterTour}
              />
            )}
          </div>

          {composerVisible && (
            <>
              <form className={styles.composer} onSubmit={submit}>
                <label
                  className={styles.visuallyHidden}
                  htmlFor="chat-message"
                >
                  포트폴리오 질문
                </label>
                <textarea
                  id="chat-message"
                  ref={inputRef}
                  rows={2}
                  value={draft}
                  onChange={(event) =>
                    changeDraft(event.currentTarget.value)
                  }
                  onFocus={handleInputFocus}
                  onBlur={handleInputBlur}
                  onKeyDown={handleInputKeyDown}
                  aria-keyshortcuts="ArrowUp ArrowDown"
                  placeholder="경력, 기술, 프로젝트를 질문해 보세요"
                />
                {chatVm.composer.showStop ? (
                  <button
                    type="button"
                    className={styles.stopButton}
                    onClick={stopGenerating}
                    aria-label={chatVm.composer.stopAriaLabel}
                  >
                    {chatVm.composer.stopLabel}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={composerSubmitDisabled(chatVm.composer.canSend, draft)}
                  >
                    {chatVm.composer.sendLabel}
                  </button>
                )}
              </form>
              <p className={styles.disclaimer}>
                <span>
                  챗봇은 실수할 수 있습니다.
                  <br />
                  중요한 내용은 포트폴리오·공개 연락처로 확인해 주세요.
                </span>
              </p>
            </>
          )}
        </div>
      </section>
    </>
  );
}
