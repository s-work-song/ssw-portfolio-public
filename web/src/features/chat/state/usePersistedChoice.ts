"use client";

import { useCallback, useState } from "react";
import { useIsomorphicLayoutEffect } from "../../settings/state/ThemeContext";

/**
 * 허용 목록 중 하나를 골라 localStorage에 남기는 설정 하나다.
 *
 * 서버 렌더와 하이드레이션은 기본값으로 그리고, 첫 페인트 전에(아이소모픽 레이아웃 이펙트)
 * 저장값을 복원한다. useEffect로 처리하면 하이드레이션이 그린 기본값이 한 번 화면에 나갔다가
 * 바뀌어, 설정 화면의 선택 표시가 새로고침마다 깜빡인다. 저장값이 허용 목록 밖이면 기본값으로
 * 덮어써 다음 방문부터는 정상 값이 읽히게 한다. 저장소를 쓸 수 없으면 기본값으로 계속 동작한다.
 *
 * 돌려주는 setter는 허용 목록 밖 값을 무시하고, 저장에 실패해도 지금 세션의 값은 바꾼다.
 * 키·허용 목록·기본값이 같으면 setter의 참조도 같다(허용 목록은 모듈 상수로 넘긴다).
 */
export function usePersistedChoice<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): readonly [T, (value: T) => void] {
  const [value, setValue] = useState<T>(fallback);

  useIsomorphicLayoutEffect(() => {
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null && allowed.includes(stored as T)) {
        setValue(stored as T);
      } else if (stored !== null) {
        window.localStorage.setItem(key, fallback);
      }
    } catch {
      // 저장소를 사용할 수 없어도 기본값으로 계속 동작한다.
    }
  }, []);

  const choose = useCallback((next: T) => {
    if (!allowed.includes(next)) return;
    setValue(next);
    try {
      window.localStorage.setItem(key, next);
    } catch {
      // 저장 실패가 현재 브라우저 세션의 설정 변경을 막지는 않는다.
    }
  }, [allowed, key]);

  return [value, choose] as const;
}
