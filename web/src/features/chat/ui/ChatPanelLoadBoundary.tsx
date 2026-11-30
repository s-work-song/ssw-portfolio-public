"use client";

/**
 * 지연 로딩하는 채팅 대화창의 오류 경계다.
 *
 * 대화창 코드는 첫 번들 밖의 청크라, 배포로 청크 해시가 바뀐 뒤 예전 페이지에서 채팅을 열거나
 * 네트워크가 끊기면 불러오기가 실패할 수 있다. 경계가 없으면 그 실패가 페이지 전체를 오류
 * 화면으로 바꾸므로, 여기서 받아 대화창 자리만 안내로 바꾼다. React.lazy는 한 번 실패한 결과를
 * 그대로 쥐고 있어 같은 자리에서 다시 시도할 수 없으니, 다시 시도는 새로고침으로 한다.
 * 새로고침하면 지금 배포의 HTML과 청크를 함께 받는다.
 */
import { Component, type ReactNode } from "react";
import styles from "./ChatWidget.module.css";

type Props = Readonly<{
  /** 패널이 열려 있을 때만 안내를 보인다. 미리 받다 실패한 경우에는 아무것도 그리지 않는다. */
  isOpen: boolean;
  children: ReactNode;
}>;

type State = { failed: boolean };

export class ChatPanelLoadBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("[chat] 대화창을 불러오지 못했습니다.", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (!this.props.isOpen) return null;
    return (
      <section className={`${styles.panel} ${styles.panelLoadError}`} role="alert">
        <div className={styles.availabilityState}>
          <h3>채팅 화면을 불러오지 못했어요</h3>
          <p>사이트가 새로 배포됐거나 연결이 잠시 끊겼을 수 있어요. 새로고침하면 다시 불러옵니다.</p>
          <button
            type="button"
            className={styles.availabilityRetry}
            onClick={() => window.location.reload()}
          >
            새로고침
          </button>
        </div>
      </section>
    );
  }
}
