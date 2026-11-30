import type { ReactNode } from "react";
import { notoSansKrStylesheetHref } from "../../features/settings/state/chatFontStylesheet";

/** 설정 화면이 클라이언트 컴포넌트라 제목과 설명은 레이아웃에서 내보낸다. */
export const metadata = {
  title: "설정",
  description: "테마와 포인트 컬러, 챗봇 표시 방식을 바꾸는 화면",
};

/**
 * 채팅 글꼴 미리보기 카드가 Noto Sans KR로 그려지도록 그 글꼴 CSS를 이 화면에서만 싣는다.
 * React가 머리로 올려 첫 페인트(클라이언트 이동이면 화면 교체) 전에 불러온다.
 */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <link rel="stylesheet" href={notoSansKrStylesheetHref()} precedence="default" />
      {children}
    </>
  );
}
