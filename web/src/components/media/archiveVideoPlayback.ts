/**
 * 아카이브 보기가 열려 있으면 지금 보이는 영상만 재생하고, 그 밖의 영상은 모두 멈춘다.
 * 사진 항목과 아직 그려지지 않은 영상은 건너뛴다. 재생 거절(자동 재생 정책)은 조용히 넘긴다.
 */
export function syncArchiveVideoPlayback(
  mediaItems: readonly { kind: 'video' | 'image'; src: string }[],
  videos: ReadonlyMap<string, Pick<HTMLVideoElement, 'play' | 'pause'>>,
  { isOpen, activeIndex }: { isOpen: boolean; activeIndex: number },
): void {
  mediaItems.forEach((media, index) => {
    if (media.kind !== 'video') return;
    const video = videos.get(media.src);
    if (!video) return;
    if (isOpen && activeIndex === index) {
      void video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  });
}
