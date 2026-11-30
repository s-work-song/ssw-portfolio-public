'use client';

/**
 * 포트폴리오 UI 도구를 실제로 실행하는 단일 진입점이다.
 *
 * 챗봇 작업 세션이 요청한 브라우저 도구와 WebMCP 호출은 출발지가 다르지만 여기로
 * 모여 같은 검증과 같은 부작용을 거친다. 여러 설정을 차례로 적용할 때도
 * 각 setter 호출을 같은 실행기로 보낸다. 두 경로가 각자 화면을 만지면
 * "챗봇으로는 되는데 WebMCP로는 안 되는" 종류의 어긋남이 생기기 때문이다.
 *
 * 실행에 필요한 setter는 런타임 객체로 주입받는다(DIP). 덕분에 이 모듈은
 * React 컨텍스트를 알지 않아도 되고, ChatProvider가 최신 setter를 쥔
 * 런타임만 갈아 끼우면 된다.
 */
import type {
  Accent,
  ChatFont,
  ChatFontSize,
  ChatLayout,
  Mode,
} from '@/features/settings/state/ThemeContext';
import type {
  ChatStreamAnimation,
  ChatUiSettings,
} from '@/features/chat/types';
import {
  CHAT_DOCK_NARROW_NOTICE,
  PORTFOLIO_UI_TOOLS,
  PORTFOLIO_UI_TOOL_NAMES,
  assertInputObject,
  chatDockFitsViewport,
  type PortfolioSeasonEffect,
  type PortfolioSeasonEffectAmount,
  type PortfolioSeasonTheme,
  type PortfolioUiToolName,
} from './schema.ts';
import {
  readPortfolioViewState,
  runPortfolioViewAction,
} from '../webmcp/portfolioView.ts';
import { runPortfolioResearchDetailsControl } from './researchDetailsControl.ts';
import type { ChatActionNavigationOptions } from '../chat/navigation.ts';

export { PORTFOLIO_UI_TOOL_NAMES };
export type { PortfolioUiToolName };

/** 실행기가 받는 도구 호출 하나다. 입력은 아직 검증되지 않은 원본이다. */
export interface PortfolioUiToolCommand {
  name: PortfolioUiToolName;
  input: Record<string, unknown>;
  signal?: AbortSignal;
}

/** 도구 실행 결과다. WebMCP는 이 객체를 그대로 JSON으로 돌려준다. */
export type PortfolioUiToolResult = Record<string, unknown>;

/** 명령 하나를 실행하는 함수 타입이다. 컨텍스트가 이 형태로 노출한다. */
export type PortfolioUiToolExecutor = (
  command: PortfolioUiToolCommand,
) => PortfolioUiToolResult | Promise<PortfolioUiToolResult>;

/**
 * 도구가 화면을 바꾸기 위해 필요한 최소 능력 집합이다.
 *
 * 실행기는 이 인터페이스만 알고 React·next-themes·라우터를 직접 알지 않는다.
 */
export interface PortfolioUiToolRuntime {
  getSettings: () => ChatUiSettings;
  setMode: (mode: Mode) => void;
  setAccent: (accent: Accent) => void;
  setChatLayout: (layout: ChatLayout) => void;
  setChatFont: (font: ChatFont) => void;
  setChatFontSize: (size: ChatFontSize) => void;
  setStreamAnimation: (animation: ChatStreamAnimation) => void;
  setSeasonTheme: (theme: PortfolioSeasonTheme) => void;
  setSeasonEffect: (effect: PortfolioSeasonEffect, enabled: boolean) => void;
  setSeasonEffectAmount: (amount: PortfolioSeasonEffectAmount) => void;
  setSeasonEffectsBehindCards: (behindCards: boolean) => void;
  /** 설정 화면의 "설정 초기화"와 같은 동작이다. */
  resetSettings: () => void;
  navigateRoute: (route: string, options?: ChatActionNavigationOptions) => void;
}

/**
 * 검증을 통과한 도구 명령을 실행하고 호출자에게 돌려줄 결과를 만든다.
 *
 * 입력은 먼저 객체인지 확인한 뒤 도구별 `parse`(schema)가 허용값까지
 * 좁힌다. 어긋나면 TypeError를 던지고, 호출한 쪽(WebMCP 어댑터나
 * ChatProvider의 도구 큐)이 그 실패를 오류 응답이나 경고로 감싼다.
 *
 * 반환 객체의 `message`는 모델에게 결과를 설명하는 문장이라 사람이 읽는
 * 안내 문구와 같은 톤을 유지한다. 상세 제어는 실제 DOM 관측이 끝날 때까지
 * Promise로 기다린다. 다른 동기 도구의 완료 관측은 호출자의 도구 큐가 맡는다.
 */
export function executePortfolioUiTool(
  command: PortfolioUiToolCommand,
  runtime: PortfolioUiToolRuntime,
): PortfolioUiToolResult | Promise<PortfolioUiToolResult> {
  if (command.signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
  assertInputObject(command.input);
  const { input } = command;

  switch (command.name) {
    case 'get_portfolio_ui_settings': {
      PORTFOLIO_UI_TOOLS['get_portfolio_ui_settings'].parse(input);
      return { ok: true, uiSettings: runtime.getSettings() };
    }
    case 'set_portfolio_theme': {
      const { theme } = PORTFOLIO_UI_TOOLS['set_portfolio_theme'].parse(input);
      runtime.setMode(theme);
      return { ok: true, theme, message: `화면 모드를 ${theme}(으)로 변경했습니다.` };
    }
    case 'set_portfolio_accent': {
      const { accent } = PORTFOLIO_UI_TOOLS['set_portfolio_accent'].parse(input);
      runtime.setAccent(accent);
      return { ok: true, accent, message: `포인트 색상을 ${accent}(으)로 변경했습니다.` };
    }
    case 'set_portfolio_chat_layout': {
      const { layout } =
        PORTFOLIO_UI_TOOLS['set_portfolio_chat_layout'].parse(input);
      runtime.setChatLayout(layout);
      // 좁은 화면은 dock을 저장해도 플로팅 창으로 그리므로 실제 모습을 함께 알린다.
      if (layout === 'dock' && !chatDockFitsViewport()) {
        return {
          ok: true, layout, displayed: 'floating',
          message: `채팅 레이아웃을 dock(으)로 저장했습니다. ${CHAT_DOCK_NARROW_NOTICE}`,
        };
      }
      return { ok: true, layout, message: `채팅 레이아웃을 ${layout}(으)로 변경했습니다.` };
    }
    case 'set_portfolio_chat_font': {
      const { font } =
        PORTFOLIO_UI_TOOLS['set_portfolio_chat_font'].parse(input);
      runtime.setChatFont(font);
      return { ok: true, font, message: `채팅 글꼴을 ${font}(으)로 변경했습니다.` };
    }
    case 'set_portfolio_chat_font_size': {
      const { size } =
        PORTFOLIO_UI_TOOLS['set_portfolio_chat_font_size'].parse(input);
      runtime.setChatFontSize(size);
      return { ok: true, size, message: `채팅 글자 크기를 ${size}(으)로 변경했습니다.` };
    }
    case 'set_portfolio_stream_animation': {
      const { animation } =
        PORTFOLIO_UI_TOOLS['set_portfolio_stream_animation'].parse(input);
      runtime.setStreamAnimation(animation);
      return {
        ok: true,
        animation,
        message: `채팅 스트리밍 연출을 ${animation}(으)로 변경했습니다.`,
      };
    }
    case 'set_portfolio_season_theme': {
      const { theme } = PORTFOLIO_UI_TOOLS['set_portfolio_season_theme'].parse(input);
      runtime.setSeasonTheme(theme);
      return { ok: true, theme, message: `시즌 테마를 ${theme}(으)로 변경했습니다.` };
    }
    case 'set_portfolio_season_effect': {
      const { effect, state } = PORTFOLIO_UI_TOOLS['set_portfolio_season_effect'].parse(input);
      runtime.setSeasonEffect(effect, state === 'on');
      return {
        ok: true, effect, state,
        message: `계절 효과 ${effect}을(를) ${state === 'on' ? '켰' : '껐'}습니다. 효과는 그 효과의 계절 테마일 때만 보입니다.`,
      };
    }
    case 'set_portfolio_season_effect_amount': {
      const { amount } = PORTFOLIO_UI_TOOLS['set_portfolio_season_effect_amount'].parse(input);
      runtime.setSeasonEffectAmount(amount);
      return { ok: true, amount, message: `계절 효과 양을 ${amount}(으)로 변경했습니다.` };
    }
    case 'set_portfolio_season_effect_layer': {
      const { layer } = PORTFOLIO_UI_TOOLS['set_portfolio_season_effect_layer'].parse(input);
      runtime.setSeasonEffectsBehindCards(layer === 'behind');
      return { ok: true, layer, message: `계절 효과 위치를 ${layer}(으)로 변경했습니다.` };
    }
    case 'reset_portfolio_settings': {
      PORTFOLIO_UI_TOOLS['reset_portfolio_settings'].parse(input);
      runtime.resetSettings();
      return { ok: true, message: '사이트 설정을 모두 기본값으로 되돌렸습니다.' };
    }
    case 'get_portfolio_view_state': {
      PORTFOLIO_UI_TOOLS['get_portfolio_view_state'].parse(input);
      return {
        ok: true,
        viewState: readPortfolioViewState(window.location.pathname),
      };
    }
    case 'control_portfolio_view': {
      const { action } =
        PORTFOLIO_UI_TOOLS['control_portfolio_view'].parse(input);
      const target = runPortfolioViewAction(action, route => runtime.navigateRoute(
        route, command.signal ? { signal: command.signal } : undefined,
      ));
      return {
        ok: true,
        action: target.action,
        route: target.route,
        label: target.label,
        message: target.message,
      };
    }
    case 'control_portfolio_research_details': {
      const details = PORTFOLIO_UI_TOOLS.control_portfolio_research_details.parse(input);
      return runPortfolioResearchDetailsControl(details, runtime.navigateRoute, command.signal);
    }
    case 'open_portfolio_settings': {
      PORTFOLIO_UI_TOOLS['open_portfolio_settings'].parse(input);
      runtime.navigateRoute('/settings', command.signal ? { signal: command.signal } : undefined);
      return {
        ok: true,
        route: '/settings',
        label: '포트폴리오 설정 페이지',
        message: '포트폴리오 설정 페이지로 이동을 시작했습니다.',
      };
    }
    default: {
      // 도구 이름을 더하고 여기서 처리하지 않으면 타입 검사가 실패한다. 실행 중 모르는 이름은 거절한다.
      const unhandled: never = command.name;
      throw new TypeError('지원하지 않는 포트폴리오 UI 도구입니다.', { cause: unhandled });
    }
  }
}
