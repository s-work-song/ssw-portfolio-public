"use client";

/**
 * 채팅 위젯의 셸이다. 플로팅 버튼·빠른 메뉴·둘러보기 초대와 패널 밖 둘러보기 카드, 모바일
 * 뷰포트 대응과 본문 레이아웃 신호(data 속성)를 맡고, 실제 대화창은 ChatPanelDialog가 그린다.
 *
 * 대화 상태는 모두 ChatProvider가 쥐고, 이 셸은 그 상태를 화면 배치와 브라우저 환경에 맞춰
 * 옮긴다. 셸은 말풍선 목록을 읽지 않아 답변이 스트리밍되는 동안 다시 그려지지 않는다.
 *
 * 렌더 자체에 부작용은 없고, 문서 루트의 data 속성(레이아웃 신호)만 effect로 다룬 뒤 정리한다.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useTheme, type Mode } from "../../settings/state/ThemeContext";
import {
  useChatActions,
  useChatPanel,
  useChatRequestStatus,
} from "../state/ChatContext";
import { GuidedTourCard, GuidedTourInvite } from "../onboarding/GuidedTourCard";
import { ChatFabTrigger } from "./ChatFabTrigger";
import { ChatPanelDialog } from "./ChatPanelDialog";
import { QuickMenu } from "./QuickMenu";
import { observeExternalGuideHeight } from "./chatPanelDom";
import { useChatDockViewport } from "./useChatDockViewport";
import { useGuidedTourControls, useQuickDestination } from "./useGuidedTourControls";
import { useMobileViewport } from "./useMobileViewport";
import { useQuickMenu } from "./useQuickMenu";
import { useVisualViewportStyle } from "./useVisualViewportStyle";
import styles from "./ChatWidget.module.css";

/** 둘러보기 카드가 화면에 나타나기까지의 지연이다. */
const MOBILE_TOUR_REVEAL_DELAY_MS = 500;

/**
 * 포트폴리오 챗봇의 플로팅 버튼과 대화창 자리를 그린다.
 *
 * 맡는 일은 (1) 플로팅 버튼과 빠른 메뉴, (2) 둘러보기 카드를 패널 안·밖 어디에 둘지와 카드가
 * 나타나는 시점, (3) 고정 패널·플로팅·모바일 배치를 본문에 알리는 data 속성이다.
 * 대화창의 열림·닫힘 연출, 스크롤 고정, 포커스 관리는 ChatPanelDialog가 맡는다.
 */
export function ChatWidget() {
  const pathname = usePathname();
  const { fabMode, fabAnim, chatLayout, motion, mode, setMode } = useTheme();
  const {
    isOpen,
    isClosing,
    guidedTour,
    guidedTourStep,
    guidedTourInviteVisible,
    guidedTourNavigating,
  } = useChatPanel();
  const { isLoading, availability } = useChatRequestStatus();
  const {
    open,
    close,
    stopGuidedTour,
    dismissGuidedTourInvite,
    returnToGuidedTourStep,
  } = useChatActions();
  const [tourCardReady, setTourCardReady] = useState(false);
  const isMobile = useMobileViewport();
  const isWideDesktop = useChatDockViewport();
  const isDocked = chatLayout === "dock" && isWideDesktop;
  const visualViewportStyle = useVisualViewportStyle(isMobile);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const externalTourRef = useRef<HTMLDivElement>(null);
  const externalTourChatButtonRef = useRef<HTMLButtonElement>(null);
  const quickMenu = useQuickMenu({
    enabled: fabMode === "quick-menu",
    canCoexistWithChat: !isOpen || isDocked,
    fabAnim, motion, rootRef, triggerRef,
  });
  const [activeQuickDestination, setActiveQuickDestination] = useQuickDestination(pathname);
  const tourControls = useGuidedTourControls({ isOpen, isMobile, availability, setActiveQuickDestination });
  const guidedTourVisible =
    guidedTour.status === "active" || guidedTour.status === "completed";
  const responseInProgress =
    isLoading || guidedTour.interaction === "answering";
  const tourSuppressed =
    (responseInProgress && (isMobile || isDocked)) ||
    (isMobile && isOpen);
  const guidedTourInternal =
    guidedTourVisible && tourCardReady && !tourSuppressed && isOpen && isDocked;
  const guidedTourExternal =
    guidedTourVisible && tourCardReady && !tourSuppressed && !guidedTourInternal;
  const mobileTourDocked =
    isMobile &&
    !isOpen &&
    !isClosing &&
    guidedTourExternal;

  // 둘러보기 카드는 잠깐 뜸을 들였다가 나타난다. 페이지 전환과 동시에
  // 나타나면 이동 자체가 카드에 가려 보이지 않는다.
  useEffect(() => {
    if (!guidedTourVisible || tourSuppressed) {
      const hideTimer = window.setTimeout(
        () => setTourCardReady(false),
        0,
      );
      return () => window.clearTimeout(hideTimer);
    }

    const revealTimer = window.setTimeout(
      () => setTourCardReady(true),
      MOBILE_TOUR_REVEAL_DELAY_MS,
    );
    return () => window.clearTimeout(revealTimer);
  }, [guidedTourVisible, tourSuppressed]);

  // 패널 밖 둘러보기 카드의 높이를 CSS 변수로 알려, 본문이 카드에 가리지
  // 않게 한다. ResizeObserver가 없는 환경에서는 한 번만 재고 만다.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const guide = externalTourRef.current;
    if (!root || !guide || !guidedTourExternal) {
      root?.style.removeProperty("--guided-tour-external-height");
      return;
    }

    return observeExternalGuideHeight({ window, root, guide });
  }, [guidedTourExternal]);

  // 패널 배치 상태를 문서 루트의 data 속성으로 알린다. 본문 레이아웃(고정
  // 패널만큼 좁아지기 등)이 이 신호를 보고 스스로 자리를 내준다.
  useEffect(() => {
    const root = document.documentElement;

    if (
      isDocked &&
      ((isOpen && !isClosing) || guidedTourExternal)
    ) {
      root.dataset.chatDockOpen = "true";
    } else {
      delete root.dataset.chatDockOpen;
    }

    if (
      !isDocked &&
      isWideDesktop &&
      ((isOpen && !isClosing) || guidedTourExternal)
    ) {
      root.dataset.chatFloatingOpen = "true";
    } else {
      delete root.dataset.chatFloatingOpen;
    }

    if (mobileTourDocked) {
      root.dataset.guidedTourDockOpen = "true";
    } else {
      delete root.dataset.guidedTourDockOpen;
    }

    return () => {
      delete root.dataset.chatDockOpen;
      delete root.dataset.chatFloatingOpen;
      delete root.dataset.guidedTourDockOpen;
    };
  }, [
    guidedTourExternal,
    isClosing,
    isDocked,
    isOpen,
    isWideDesktop,
    mobileTourDocked,
  ]);

  /** 빠른 메뉴에서 채팅을 연다. 메뉴는 연출 없이 즉시 닫는다. */
  const openChatFromQuickMenu = () => {
    quickMenu.dismissImmediately();
    open();
  };

  /** 빠른 메뉴에서 라이트·다크를 전환하고 포커스를 버튼으로 되돌린다. */
  const cycleThemeMode = (nextMode: Mode) => {
    setMode(nextMode);
    quickMenu.close();
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  /**
   * 플로팅 버튼을 눌렀을 때의 동작이다.
   * 빠른 메뉴 모드면 메뉴를 열고 닫고, 채팅 모드면 패널을 열고 닫는다.
   */
  const handleTriggerClick = () => {
    if (quickMenu.controlsTrigger) {
      if (quickMenu.expanded) {
        quickMenu.close();
      } else {
        quickMenu.open();
      }
      return;
    }
    if (isOpen) {
      close();
      return;
    }
    quickMenu.dismissImmediately();
    open();
  };

  const rootClassName = `${styles.root} ${isOpen ? styles.rootOpen : ""}`;

  return (
    <div ref={rootRef} className={rootClassName} style={visualViewportStyle}>
      <ChatPanelDialog
        isMobile={isMobile}
        isDocked={isDocked}
        guidedTourInternal={guidedTourInternal}
        guidedTourExternal={guidedTourExternal}
        triggerRef={triggerRef}
        externalTourChatButtonRef={externalTourChatButtonRef}
        tourControls={tourControls}
        activeQuickDestination={activeQuickDestination}
        setActiveQuickDestination={setActiveQuickDestination}
      />

      {!isOpen &&
        !isClosing &&
        guidedTour.status === "idle" &&
        guidedTourInviteVisible && (
        <GuidedTourInvite
          onStart={tourControls.startFromInvite}
          onDismiss={dismissGuidedTourInvite}
        />
      )}

      {guidedTourExternal && (
        <div ref={externalTourRef} className={styles.externalTourHost}>
          <GuidedTourCard
            state={guidedTour}
            step={guidedTourStep}
            isNavigating={guidedTourNavigating}
            placement="external"
            animateEntrance
            externalChatOpen={isOpen}
            externalChatButtonRef={externalTourChatButtonRef}
            aiAvailable={availability === "online"}
            onPrevious={tourControls.previous}
            onNext={tourControls.next}
            onSkip={tourControls.skipInteraction}
            onStop={stopGuidedTour}
            onReturnToCurrentStep={returnToGuidedTourStep}
            onRestart={tourControls.restart}
            onShowSettingsGuide={tourControls.showSettingsGuideAfterTour}
            onToggleExternalChat={tourControls.toggleChat}
          />
        </div>
      )}

      {quickMenu.rendered && !guidedTourExternal && (
        <QuickMenu
          closing={quickMenu.closing}
          fabAnim={fabAnim}
          mode={mode}
          onDismiss={quickMenu.dismissImmediately}
          onCycleTheme={cycleThemeMode}
          onOpenChat={openChatFromQuickMenu}
        />
      )}

      {!guidedTourExternal && (
        <ChatFabTrigger
          triggerRef={triggerRef}
          isOpen={isOpen}
          quickMenuEnabled={quickMenu.enabled}
          quickMenuExpanded={quickMenu.expanded}
          controlsQuickMenu={quickMenu.controlsTrigger}
          onClick={handleTriggerClick}
        />
      )}
    </div>
  );
}
