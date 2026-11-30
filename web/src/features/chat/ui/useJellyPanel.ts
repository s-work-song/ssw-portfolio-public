"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type ElasticJellyPanel from "../../../lib/ElasticJellyPanel";
import { connectJellyPanel } from "./chatPanelDom";

interface UseJellyPanelOptions {
  /** 지금 배치·설정이 젤리 연출을 원하는지다(PC 플로팅이고 연출이 젤리). */
  wanted: boolean;
  isOpen: boolean;
  isClosing: boolean;
  isDocked: boolean;
  panelGeneration: number;
  panelRef: RefObject<HTMLElement | null>;
  triggerRef: RefObject<HTMLElement | null>;
  /** 패널 밖 둘러보기 카드의 질문하기 버튼이다. 플로팅 버튼이 없을 때 젤리가 이 버튼에서 펼쳐진다. */
  externalTourChatButtonRef: RefObject<HTMLElement | null>;
  guidedTourExternal: boolean;
}

/**
 * 젤리 연출 엔진의 수명이다. 패널 DOM 세대마다 엔진을 붙이고, 닫기가 시작되면 수축을 지시한다.
 *
 * 엔진은 지연 로딩이라, 불러오지 못하면 젤리 표현을 포기하고 평범한 패널로 되돌린다(젤리
 * 클래스만 남으면 내용이 투명한 채로 굳는다). 고정 패널에서 플로팅으로 막 바뀐 경우에는 위치
 * 전환 애니메이션을 한 프레임 끄고 시작해 패널이 화면을 가로지르지 않게 한다.
 */
export function useJellyPanel({
  wanted, isOpen, isClosing, isDocked, panelGeneration, panelRef, triggerRef, externalTourChatButtonRef,
  guidedTourExternal,
}: UseJellyPanelOptions) {
  const [surfaceReady, setSurfaceReady] = useState(false);
  /** 젤리 엔진 모듈을 불러오지 못했거나 초기화에 실패했는지다. */
  const [unavailable, setUnavailable] = useState(false);
  const jellyRef = useRef<ElasticJellyPanel | null>(null);
  const wasDockedRef = useRef(isDocked);
  const isJelly = wanted && !unavailable;

  // 젤리 연출을 시작한다.
  useLayoutEffect(() => {
    const transitionedFromDock = wasDockedRef.current && !isDocked && isOpen;
    wasDockedRef.current = isDocked;
    if (!isOpen || !isJelly) return;

    const panel = panelRef.current;
    const trigger = triggerRef.current ?? externalTourChatButtonRef.current;
    if (!panel || !trigger) return;

    return connectJellyPanel({
      window, panel, trigger, transitionedFromDock, jellyRef,
      load: () => import("../../../lib/ElasticJellyPanel"),
      onSurfaceReadyChange: setSurfaceReady,
      onUnavailable: () => setUnavailable(true),
    });
  }, [externalTourChatButtonRef, isDocked, isJelly, isOpen, panelGeneration, panelRef, triggerRef]);

  // 닫기가 시작되면 젤리 엔진에 수축을 지시한다.
  useEffect(() => {
    if (!isClosing) return;
    const engine = jellyRef.current;
    if (!engine) return;

    // 수축이 재생되는 동안 패널은 화면에 남지만 조작은 받지 않게 한다.
    engine.panel.style.pointerEvents = "none";
    const collapseTarget = guidedTourExternal
      ? externalTourChatButtonRef.current
      : triggerRef.current;
    engine.close(collapseTarget ?? undefined);
  }, [externalTourChatButtonRef, guidedTourExternal, isClosing, triggerRef]);

  return { isJelly, surfaceReady };
}
