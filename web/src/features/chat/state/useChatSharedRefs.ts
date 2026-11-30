"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import type { ChatActionNavigationOptions } from "../navigation";
import type { ChatPanelOpenOptions, PendingActionRoute } from "./chatPanelLifecycle";

/**
 * 여러 수명 모듈(패널·화면 이동·질문)이 함께 읽고 쓰는 ref 묶음이다.
 * 한 모듈만 쓰는 ref는 그 모듈의 훅이 따로 갖는다.
 */
export interface ChatSharedRefs {
  /** Provider가 마운트돼 있는지다. 늦게 도착한 콜백이 사라진 화면에 setState하지 않게 한다. */
  mountedRef: RefObject<boolean>;
  isOpenRef: RefObject<boolean>;
  /** 모바일에서 열 때 넣은 히스토리 항목이 아직 남아 있는지다(패널·이동이 함께 본다). */
  mobileHistoryEntryRef: RefObject<boolean>;
  /** 모바일 패널을 닫은 뒤 이어 갈 이동이다. */
  pendingActionRouteRef: RefObject<PendingActionRoute | null>;
  /** 닫히는 중 들어온 명시 열기(카드 질문)다. 닫힘이 끝나면 한 번 이어 연다. */
  pendingOpenAfterCloseRef: RefObject<ChatPanelOpenOptions | null>;
  /** 도구 이동이 끝나면 입력창 포커스를 되돌릴지다. */
  pendingChatNavigationFocusRef: RefObject<boolean>;
  /** 이동 함수의 최신 구현이다. 도구와 컨텍스트에는 이 ref를 거치는 고정 래퍼만 내보낸다. */
  navigateRouteRef: RefObject<(route: string, options?: ChatActionNavigationOptions) => void>;
}

/**
 * 공유 ref를 만든다. 언마운트 때 mountedRef를 가장 먼저 내리도록 Provider의 맨 앞에서 부른다
 * (React는 언마운트 정리를 선언 순서대로 돈다).
 */
export function useChatSharedRefs(): ChatSharedRefs {
  const mountedRef = useRef(true);
  const isOpenRef = useRef(false);
  const mobileHistoryEntryRef = useRef(false);
  const pendingActionRouteRef = useRef<PendingActionRoute | null>(null);
  const pendingOpenAfterCloseRef = useRef<ChatPanelOpenOptions | null>(null);
  const pendingChatNavigationFocusRef = useRef(false);
  const navigateRouteRef = useRef<(route: string, options?: ChatActionNavigationOptions) => void>(() => undefined);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // 안의 ref는 마운트 동안 같은 객체라 묶음도 첫 렌더의 것을 그대로 쓴다.
  return useMemo(() => ({
    mountedRef, isOpenRef, mobileHistoryEntryRef, pendingActionRouteRef, pendingOpenAfterCloseRef,
    pendingChatNavigationFocusRef, navigateRouteRef,
  }), []);
}
