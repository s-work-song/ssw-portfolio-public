/**
 * 공개 환경 변수(NEXT_PUBLIC_*)는 이 모듈에서만 읽는다.
 *
 * Next는 빌드 때 `process.env.NEXT_PUBLIC_*` 글자를 값으로 그대로 바꿔 넣으므로, 구조 분해나 동적 열쇠 없이
 * 아래처럼 정적 접근으로만 쓴다. 값은 부를 때마다 읽어 테스트가 실행 중에 바꾼 값도 따른다.
 * 비공개 저장소가 Node에서 바로 불러오는 모듈(webmcp/portfolioView 등)도 이 파일을 쓰므로 다른 import를 두지 않는다.
 */

/** GitHub Pages처럼 하위 경로에 배포할 때의 앞 경로다. 없으면 빈 문자열이다. */
export function getBasePath(): string {
  return process.env.NEXT_PUBLIC_BASE_PATH ?? '';
}

/** 사이트 안 절대 경로(`/images/...`) 앞에 배포 앞 경로를 붙인다. */
export function withBasePath(path: string): string {
  return `${getBasePath()}${path}`;
}

/** 채팅·기록 API 주소다. 비어 있거나 공백뿐이면 이 배포에 서버 기능이 없다는 뜻이라 undefined를 돌려준다. */
export function getRagApiBaseUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_RAG_API_BASE_URL?.trim() || undefined;
}
