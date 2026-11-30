"use client";

import { useEffect, useState } from "react";
import { MOBILE_QUERY } from "../constants";

/**
 * 지금이 모바일 취급 환경인지 구독한다.
 *
 * 서버 렌더에는 미디어쿼리가 없으므로 false로 시작해 마운트 뒤에 맞춘다.
 * 회전·창 크기 변경에도 계속 따라간다.
 */
export function useMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return isMobile;
}
