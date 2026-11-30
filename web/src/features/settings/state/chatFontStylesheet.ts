/**
 * 채팅 글꼴로 고를 때만 쓰는 Noto Sans KR 스타일시트의 주소와 붙이기다.
 *
 * Noto 글꼴 CSS(@font-face 약 80KB)는 기본 글꼴이 Pretendard인 대부분의 방문자에게 필요 없어 전역
 * CSS에 싣지 않는다. 대신 세 곳에서 필요할 때만 붙인다.
 * - 부트 스크립트(settingsDataset): 저장된 채팅 글꼴이 Noto면 첫 페인트 전에 붙인다.
 * - 설정 화면 레이아웃: 글꼴 미리보기 카드가 Noto로 그려지도록 머리에 싣는다.
 * - ThemeContext: 설정·도구로 Noto를 고르는 순간 붙인다.
 * 파일은 빌드 전 scripts/vendor-noto-stylesheet.mjs가 public/vendor/fonts/로 복사한다.
 */
import type { PortfolioChatFont } from "../../portfolio-tools/schema.ts";
import { getBasePath } from "../../../lib/env.ts";

/** 문서에 하나만 붙이도록 쓰는 요소 id다. 부트 스크립트도 같은 id를 쓴다. */
export const NOTO_SANS_KR_STYLESHEET_ID = "noto-sans-kr-stylesheet";

/** basePath를 뺀 스타일시트 경로다. */
export const NOTO_SANS_KR_STYLESHEET_PATH = "/vendor/fonts/noto-sans-kr.css";

/** 배포 하위 경로(basePath)를 붙인 스타일시트 주소다. */
export function notoSansKrStylesheetHref(
  basePath: string = getBasePath(),
): string {
  return `${basePath}${NOTO_SANS_KR_STYLESHEET_PATH}`;
}

/** 이 채팅 글꼴이 Noto 스타일시트를 필요로 하는지다. */
export function chatFontNeedsNotoStylesheet(font: PortfolioChatFont): boolean {
  return font === "noto-sans-kr";
}

/** Noto 스타일시트를 문서 머리에 한 번만 붙인다. 이미 있으면 아무 일도 하지 않는다. */
export function ensureNotoSansKrStylesheet(
  doc: Pick<Document, "getElementById" | "createElement" | "head"> = document,
): void {
  if (doc.getElementById(NOTO_SANS_KR_STYLESHEET_ID)) return;
  const link = doc.createElement("link");
  link.id = NOTO_SANS_KR_STYLESHEET_ID;
  link.rel = "stylesheet";
  link.href = notoSansKrStylesheetHref();
  doc.head.appendChild(link);
}
