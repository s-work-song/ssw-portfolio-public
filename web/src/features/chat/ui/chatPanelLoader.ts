/**
 * 채팅 대화창 코드(ChatPanelDialog와 그 아래 말풍선·스트리밍·온보딩·입력 이력)를 첫 페이지 번들
 * 밖에서 불러온다.
 *
 * 채팅을 한 번도 열지 않는 방문자는 이 코드를 받지 않는다. 플로팅 버튼·빠른 메뉴·패널 수명·
 * 질문 수명·도구 실행은 첫 번들에 그대로 있어, 패널 없이도 AskAi 질문과 WebMCP 도구가 동작한다.
 * 위젯 셸은 유휴 시간이나 버튼을 가리키는 순간 이 모듈을 미리 받고, 패널 수명은 여는 순간에 받는다.
 */
type ChatPanelModule = typeof import("./ChatPanelDialog");

let request: Promise<ChatPanelModule> | null = null;

/** 대화창 모듈을 불러온다. 이미 불렀으면 같은 약속을 돌려주고, 실패하면 다음 호출이 다시 시도한다. */
export function loadChatPanelModule(): Promise<ChatPanelModule> {
  request ??= import("./ChatPanelDialog").catch((error: unknown) => {
    request = null;
    throw error;
  });
  return request;
}

/**
 * 패널을 여는 순간 대화창과 마크다운 렌더러를 함께 받는다. 첫 답변이 완성될 즈음에는 서식이
 * 바로 붙는다. 마크다운 렌더러의 지연 로딩 경계(MessageItem.loadMarkdownRenderer)는 그대로다.
 */
export function preloadChatPanelAndMarkdown(): Promise<unknown> {
  return loadChatPanelModule().then((module) => module.loadMarkdownRenderer());
}
