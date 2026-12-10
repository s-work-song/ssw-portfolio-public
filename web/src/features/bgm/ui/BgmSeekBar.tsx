'use client';

/**
 * 배경음악 패널의 재생 위치 막대다. 지금 시간·곡 길이를 보이고, 막대를 누르거나 끌어(휴대폰은 손가락으로) 자리를 옮긴다.
 *
 * - 끄는 동안은 막대와 시간만 따라 움직이고, 손을 뗄 때(change) 한 번만 옮긴다. 끄는 내내 옮기면 소리가 끊긴다.
 * - 키보드는 샘플 사이트 캐럴 재생기와 같다(←→↑↓ 조금, PageUp·PageDown 크게, Home 처음, End 끝 바로 앞).
 * - 아직 틀지 않았거나 곡을 불러오는 중이라 길이를 모르면 막대를 잠근다.
 * 재생 위치는 bgmPlayer가 따로 알린다(자주 바뀌어 패널 전체를 깨우지 않는다).
 */
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { BGM_SERVER_STATE, getBgmPosition, getBgmSnapshot, seek, subscribeBgm, subscribeBgmPosition } from '../bgmPlayer';
import { BGM_EMPTY_POSITION, bgmSeekTargetForKey, formatBgmTime, spokenBgmTime } from '../bgmPosition';
import styles from './BgmSeekBar.module.css';

interface Scrub {
  /** 끌기 시작한 곡이다. 그 사이 곡이 바뀌면 끌던 값은 버린다. */
  readonly trackId: string | null;
  readonly value: number;
}

export default function BgmSeekBar() {
  const bgm = useSyncExternalStore(subscribeBgm, getBgmSnapshot, () => BGM_SERVER_STATE);
  const position = useSyncExternalStore(subscribeBgmPosition, getBgmPosition, () => BGM_EMPTY_POSITION);
  const [scrub, setScrub] = useState<Scrub | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // React의 onChange는 끄는 동안(input)마다 불리므로, 손을 뗄 때의 change는 브라우저 이벤트로 듣는다.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const onCommit = () => {
      seek(Number(input.value));
      setScrub(null);
    };
    input.addEventListener('change', onCommit);
    return () => input.removeEventListener('change', onCommit);
  }, []);

  const { duration } = position;
  const known = duration !== null;
  const scrubbing = scrub !== null && scrub.trackId === bgm.trackId;
  const shown = known ? Math.min(scrubbing ? scrub.value : position.current, duration) : 0;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const target = bgmSeekTargetForKey(event.key, getBgmPosition().current, duration);
    if (target === null) return;
    event.preventDefault();
    setScrub(null);
    seek(target);
  };

  return (
    <div className={styles.seek}>
      <input
        ref={inputRef}
        type="range"
        className={styles.range}
        min={0}
        max={known ? duration : 1}
        step="any"
        value={shown}
        disabled={!known}
        onChange={(event) => setScrub({ trackId: bgm.trackId, value: Number(event.target.value) })}
        onKeyDown={onKeyDown}
        onBlur={() => setScrub(null)}
        aria-label="재생 위치"
        aria-valuetext={known ? `${spokenBgmTime(shown)} / 전체 ${spokenBgmTime(duration)}` : '곡 길이를 아직 모름'}
      />
      <div className={styles.times} aria-hidden="true">
        <span>{formatBgmTime(shown)}</span>
        <span>{known ? formatBgmTime(duration) : '-:--'}</span>
      </div>
    </div>
  );
}
