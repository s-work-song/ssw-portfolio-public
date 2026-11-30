/**
 * 채팅 패널의 열기·닫기 수명(퇴장 연출·모바일 히스토리·닫히는 중 다시 열기)을 맡는다.
 *
 * React를 모르는 순수 모듈이다. ChatProvider가 ref·상태 setter·브라우저를 넘겨 만들고,
 * 렌더마다 달라지는 값(연결 상태·닫힘 세대·모션 설정·연출·이동 함수)은 호출할 때 넘긴다.
 * Provider의 각 콜백은 원래 의존성과 같은 값만 넘기므로 아이덴티티가 바뀌는 시점도 같다.
 *
 * 닫힘 연출의 끝(타이머·animationend)은 `closeAnimationEpochRef`로 거른다. 닫기마다 세대를
 * 올리므로 이전 닫기의 늦은 콜백은 다음 패널을 닫거나 다음 닫기를 앞당기지 못한다.
 */
import { MOBILE_QUERY } from "../constants.ts";
import type { ChatActionNavigationOptions } from "../navigation.ts";
import type { MotionSetting } from "../../settings/state/motionPreference.ts";
import type { ChatAnimation, ChatAvailability } from "../types";

/**
 * 모바일에서 채팅을 열 때 밀어 넣는 히스토리 항목의 표식이다.
 * 이 표식이 있는 항목에서 뒤로가기가 오면 페이지 이동 대신 패널만 닫는다.
 */
export const MOBILE_HISTORY_MARKER = "__portfolioChatOpen";
/** 모바일 패널이 화면 밖으로 빠져나가는 연출 길이다. */
export const MOBILE_EXIT_DURATION_MS = 260;
/**
 * PC 패널이 퇴장 연출을 끝낼 때까지 DOM을 유지할 시간이다.
 * 슬라이드는 CSS 퇴장 애니메이션 길이에 맞추고, 젤리는 스프링이 수렴하며
 * 캔버스를 정리하는 시간까지 감안해 넉넉히 잡는다.
 */
export const DESKTOP_EXIT_DURATION_MS: Readonly<
  Record<Exclude<ChatAnimation, "none">, number>
> = {
  slide: 240,
  jelly: 620,
};

/** 패널을 여는 방식이다. reopenAfterClose는 닫히는 중이면 닫힘이 끝난 뒤 한 번 이어 연다. */
export interface ChatPanelOpenOptions {
  focusInput?: boolean;
  checkAvailability?: boolean;
  reopenAfterClose?: boolean;
}

interface Ref<T> {
  current: T;
}

/** 패널을 닫은 뒤 이어 갈 이동이다(모바일에서 패널부터 닫고 이동할 때). */
export interface PendingActionRoute {
  route: string;
  options?: ChatActionNavigationOptions;
}

export interface ChatPanelRefs {
  mountedRef: Ref<boolean>;
  isOpenRef: Ref<boolean>;
  isClosingRef: Ref<boolean>;
  mobileHistoryEntryRef: Ref<boolean>;
  /** 우리가 history.back()으로 되돌린 히스토리의 popstate를 기다리는 중인지다. */
  cleanupHistoryPopRef: Ref<boolean>;
  consumeHistoryOnCloseRef: Ref<boolean>;
  closeTimerRef: Ref<number | null>;
  closeAnimationEpochRef: Ref<number>;
  pendingOpenAfterCloseRef: Ref<ChatPanelOpenOptions | null>;
  pendingActionRouteRef: Ref<PendingActionRoute | null>;
}

export interface ChatPanelState {
  setIsOpen(open: boolean): void;
  setIsClosing(closing: boolean): void;
  setCloseAnimationEpoch(epoch: number): void;
  setPanelGeneration(update: (generation: number) => number): void;
  setFocusInputOnOpen(focus: boolean): void;
}

export interface ChatPanelEnvironment {
  window: Pick<Window, "matchMedia" | "setTimeout" | "clearTimeout" | "requestAnimationFrame"> & {
    history: Pick<History, "state" | "pushState" | "back">;
    location: Pick<Location, "href">;
  };
  /** 여는 순간 마크다운 렌더러를 미리 불러 첫 답변이 완성될 때 서식이 바로 붙게 한다. */
  loadMarkdownRenderer(): Promise<unknown>;
  /** 사이트 모션 설정이 운영체제 설정보다 앞선다(motionPreference.shouldReduceMotion). */
  shouldReduceMotion(motion: MotionSetting): boolean;
}

/** 여는 콜백이 그 렌더에서 보는 값이다. */
export interface ChatPanelOpenSnapshot {
  availability: ChatAvailability;
  refreshAvailability(): Promise<unknown>;
}

/** 닫힘을 마무리하는 콜백이 그 렌더에서 보는 값이다. */
export interface ChatPanelCompleteSnapshot extends ChatPanelOpenSnapshot {
  /** 그 렌더의 닫힘 세대다. 세대 없이 부른 마무리(animationend)는 이 세대의 닫기만 끝낸다. */
  closeAnimationEpoch: number;
  navigateToActionTarget(route: string, options?: ChatActionNavigationOptions): void;
}

/** 모바일 닫기·뒤로가기가 그 렌더에서 보는 값이다. */
export interface ChatPanelMobileSnapshot extends ChatPanelCompleteSnapshot {
  motion: MotionSetting;
}

/** 닫기·열고 닫기가 그 렌더에서 보는 값이다. */
export interface ChatPanelCloseSnapshot extends ChatPanelMobileSnapshot {
  effectiveChatAnimation: ChatAnimation;
}

export interface ChatPanelLifecycleDeps {
  refs: ChatPanelRefs;
  state: ChatPanelState;
  env: ChatPanelEnvironment;
}

export function createChatPanelLifecycle({ refs, state, env }: ChatPanelLifecycleDeps) {
  const {
    mountedRef, isOpenRef, isClosingRef, mobileHistoryEntryRef, cleanupHistoryPopRef,
    consumeHistoryOnCloseRef, closeTimerRef, closeAnimationEpochRef, pendingOpenAfterCloseRef,
    pendingActionRouteRef,
  } = refs;
  const { window } = env;

  /**
   * 채팅 패널을 연다.
   *
   * 이미 열려 있으면 아무 일도 하지 않는다. 카드 질문의 명시 열기는 닫힘·
   * 모바일 history 정리가 끝난 뒤 한 번 이어 연다. 그 외 열기는 기존대로 무시한다.
   * 모바일에서는 히스토리 항목을 하나 밀어 넣어 뒤로가기로 패널만 닫히게 하고, 온라인이
   * 아니면 상태를 다시 확인한다.
   */
  const open = (options: ChatPanelOpenOptions | undefined, snapshot: ChatPanelOpenSnapshot) => {
    if (!mountedRef.current) return;
    if (isClosingRef.current || cleanupHistoryPopRef.current) {
      if (options?.reopenAfterClose) pendingOpenAfterCloseRef.current = { ...options };
      return;
    }
    if (isOpenRef.current) return;
    void env.loadMarkdownRenderer().catch(() => undefined);
    state.setFocusInputOnOpen(options?.focusInput !== false);
    if (
      window.matchMedia(MOBILE_QUERY).matches &&
      !mobileHistoryEntryRef.current
    ) {
      window.history.pushState(
        {
          ...(window.history.state ?? {}),
          [MOBILE_HISTORY_MARKER]: true,
        },
        "",
        window.location.href,
      );
      mobileHistoryEntryRef.current = true;
    }
    isOpenRef.current = true;
    state.setPanelGeneration(generation => generation + 1);
    state.setIsOpen(true);
    if (options?.checkAvailability !== false && snapshot.availability !== "online") {
      void snapshot.refreshAvailability();
    }
  };

  /** 질문을 다시 보내지 않고, 예약된 패널 열기만 실행한다. */
  const reopenAfterClose = (snapshot: ChatPanelOpenSnapshot) => {
    const options = pendingOpenAfterCloseRef.current;
    pendingOpenAfterCloseRef.current = null;
    if (options && mountedRef.current) open(options, snapshot);
  };

  /**
   * 퇴장 연출이 끝난 시점에 패널을 실제로 내린다.
   *
   * 모바일에서 히스토리 항목을 밀어 넣었다면 그것을 되돌린 뒤, popstate
   * 처리에서 예약된 이동을 이어 간다. 닫히는 중이 아니거나 다른 닫기의 세대면 아무 일도
   * 하지 않아 애니메이션 끝 이벤트와 타이머가 겹쳐도 두 번 실행되지 않는다.
   */
  const completeCloseAnimation = (epoch: number | undefined, snapshot: ChatPanelCompleteSnapshot) => {
    if (!mountedRef.current || !isClosingRef.current
      || (epoch ?? snapshot.closeAnimationEpoch) !== closeAnimationEpochRef.current) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    const consumeHistoryEntry = consumeHistoryOnCloseRef.current;
    consumeHistoryOnCloseRef.current = false;
    isOpenRef.current = false;
    isClosingRef.current = false;
    state.setIsOpen(false);
    state.setIsClosing(false);

    if (
      consumeHistoryEntry &&
      mobileHistoryEntryRef.current &&
      window.history.state?.[MOBILE_HISTORY_MARKER] === true
    ) {
      cleanupHistoryPopRef.current = true;
      window.history.back();
      return;
    }

    const pendingRoute = pendingActionRouteRef.current;
    pendingActionRouteRef.current = null;
    if (pendingRoute) snapshot.navigateToActionTarget(pendingRoute.route, pendingRoute.options);
    reopenAfterClose(snapshot);
  };

  /**
   * 모바일 패널의 닫힘을 시작한다.
   *
   * 연출이 끝날 때까지 DOM을 남겨 두고 타이머로 마무리한다. 모션이 억제된
   * 환경에서는 기다리지 않는다. consumeHistoryEntry는 열 때 밀어 넣은
   * 히스토리 항목을 닫으면서 되돌릴지 여부다(뒤로가기로 닫을 때는 이미
   * 소비됐으므로 false).
   */
  const beginMobileClose = (consumeHistoryEntry: boolean, snapshot: ChatPanelMobileSnapshot) => {
    if (!isOpenRef.current || isClosingRef.current) return;

    consumeHistoryOnCloseRef.current = consumeHistoryEntry;
    const epoch = ++closeAnimationEpochRef.current;
    state.setCloseAnimationEpoch(epoch);
    isClosingRef.current = true;
    state.setIsClosing(true);
    // 사이트 모션 설정이 운영체제 설정보다 앞선다. 연출을 줄이면 기다리지 않고 바로 닫는다.
    closeTimerRef.current = window.setTimeout(
      () => completeCloseAnimation(epoch, snapshot),
      env.shouldReduceMotion(snapshot.motion) ? 0 : MOBILE_EXIT_DURATION_MS + 300,
    );
  };

  /**
   * PC 패널의 퇴장 연출이 재생되는 동안 패널 DOM을 유지한다.
   * 슬라이드는 CSS animationend가 먼저 도착해 타이머보다 빨리 마무리한다.
   */
  const beginDesktopClose = (durationMs: number, snapshot: ChatPanelCompleteSnapshot) => {
    if (!isOpenRef.current || isClosingRef.current) return;

    consumeHistoryOnCloseRef.current = false;
    const epoch = ++closeAnimationEpochRef.current;
    state.setCloseAnimationEpoch(epoch);
    isClosingRef.current = true;
    state.setIsClosing(true);
    closeTimerRef.current = window.setTimeout(
      () => completeCloseAnimation(epoch, snapshot),
      durationMs,
    );
  };

  /**
   * 채팅 패널을 닫는다. 환경에 따라 닫는 방식이 다르다.
   *
   * 모바일은 히스토리 항목을 되돌리며 닫고, PC는 선택한 연출 길이만큼 DOM을
   * 남겼다가 닫는다. 연출이 없으면 즉시 닫는다. 닫기 요청은 예약된 이동과 예약된
   * 다시 열기를 취소한다. 사용자가 스스로 닫았다면 그 일은 더 이상 원한 것이 아니다.
   */
  const close = (snapshot: ChatPanelCloseSnapshot) => {
    pendingOpenAfterCloseRef.current = null;
    pendingActionRouteRef.current = null;
    if (window.matchMedia(MOBILE_QUERY).matches) {
      beginMobileClose(true, snapshot);
      return;
    }
    if (snapshot.effectiveChatAnimation !== "none") {
      beginDesktopClose(DESKTOP_EXIT_DURATION_MS[snapshot.effectiveChatAnimation], snapshot);
      return;
    }

    isOpenRef.current = false;
    isClosingRef.current = false;
    state.setIsOpen(false);
    state.setIsClosing(false);
  };

  /** 열려 있으면 닫고, 닫혀 있으면 연다. */
  const toggle = (snapshot: ChatPanelCloseSnapshot) => {
    if (isOpenRef.current) close(snapshot);
    else open(undefined, snapshot);
  };

  /**
   * 모바일 뒤로가기를 패널 닫기로 해석한다. 우리가 되돌린 히스토리라면
   * 닫기 대신 예약해 둔 이동과 다시 열기를 이어 간다.
   */
  const handlePopState = (snapshot: ChatPanelMobileSnapshot) => {
    if (cleanupHistoryPopRef.current) {
      cleanupHistoryPopRef.current = false;
      mobileHistoryEntryRef.current = false;
      const pendingRoute = pendingActionRouteRef.current;
      pendingActionRouteRef.current = null;
      if (pendingRoute) {
        window.requestAnimationFrame(() =>
          snapshot.navigateToActionTarget(pendingRoute.route, pendingRoute.options),
        );
      }
      reopenAfterClose(snapshot);
      return;
    }

    if (!mobileHistoryEntryRef.current) return;
    pendingOpenAfterCloseRef.current = null;
    mobileHistoryEntryRef.current = false;
    beginMobileClose(false, snapshot);
  };

  return {
    open,
    reopenAfterClose,
    completeCloseAnimation,
    beginMobileClose,
    beginDesktopClose,
    close,
    toggle,
    handlePopState,
  };
}

export type ChatPanelLifecycle = ReturnType<typeof createChatPanelLifecycle>;
