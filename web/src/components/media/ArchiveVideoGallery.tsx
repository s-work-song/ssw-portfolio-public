'use client';

import Image from 'next/image';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { Swiper as SwiperInstance } from 'swiper';
import { A11y } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import type {
  AboutArchiveProjectVideo,
  AboutProjectImage,
} from '@/features/overview/data/about';
import { useMediaSwiperSpeed } from './useMediaSwiperMotion';
import ZoomableImage from './ZoomableImage';
import { FILL_IMAGE_FRAME_STYLE } from './fillImageFrame';
import { syncArchiveVideoPlayback } from './archiveVideoPlayback';
import MediaDialog from './MediaDialog';
import { mediaDialogOutsideCloseAllowed } from './mediaDialogPolicy';
import { useSwiperPinchGuard } from './useSwiperPinchGuard';
import styles from './ArchiveVideoGallery.module.css';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const dragActivationDistance = 8;
const videoControlExclusionHeight = 64;

type ArchiveMediaItem =
  | ({ kind: 'video' } & AboutArchiveProjectVideo)
  | ({ kind: 'image' } & AboutProjectImage);

export default function ArchiveVideoGallery({
  videos,
  images = [],
  projectTitle,
  slotCount = videos.length + images.length,
}: {
  videos: AboutArchiveProjectVideo[];
  images?: AboutProjectImage[];
  projectTitle: string;
  slotCount?: number;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const swiperRef = useRef<SwiperInstance | null>(null);
  const activeIndexRef = useRef(0);
  const isOpenRef = useRef(false);
  const dragMoved = useRef(false);
  const suppressOverlayClose = useRef(false);
  const suppressOverlayCloseTimer = useRef<number | null>(null);
  const lastDragFinishedAt = useRef<number | null>(null);
  const videoElements = useRef(new Map<string, HTMLVideoElement>());
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const speed = useMediaSwiperSpeed();
  const mediaItems = useMemo<ArchiveMediaItem[]>(() => [
    ...images.map((image) => ({ kind: 'image' as const, ...image })),
    ...videos.map((video) => ({ kind: 'video' as const, ...video })),
  ], [images, videos]);
  const activeMedia = mediaItems[activeIndex] ?? null;
  const slots = Array.from(
    { length: Math.max(mediaItems.length, slotCount) },
    (_, index) => mediaItems[index] ?? null,
  );

  const blockAccidentalClicks = useCallback(() => {
    if (suppressOverlayCloseTimer.current !== null) {
      window.clearTimeout(suppressOverlayCloseTimer.current);
      suppressOverlayCloseTimer.current = null;
    }
    suppressOverlayClose.current = true;
  }, []);

  const suppressOverlayCloseBriefly = useCallback(() => {
    blockAccidentalClicks();
    lastDragFinishedAt.current = window.performance.now();
    suppressOverlayCloseTimer.current = window.setTimeout(() => {
      suppressOverlayClose.current = false;
      suppressOverlayCloseTimer.current = null;
    }, 500);
  }, [blockAccidentalClicks]);

  // 사진의 핀치·경계 스와이프는 공통 이미지 뷰어가 단독으로 처리한다.
  const pinch = useSwiperPinchGuard({
    swipers: () => [swiperRef.current],
    ignoreTarget: (target) => Boolean(target.closest('[data-image-zoom-root]')),
    onLock: () => {
      dragMoved.current = false;
      setIsDragging(false);
      blockAccidentalClicks();
    },
    onRelease: suppressOverlayCloseBriefly,
    restore: (swiper) => {
      swiper.slideTo(activeIndexRef.current, 0);
      swiper.allowTouchMove = isOpenRef.current && mediaItems.length > 1 && mediaItems[activeIndexRef.current]?.kind === 'video';
    },
  });
  const resetPinch = pinch.reset;

  // 닫으면 보기 전체를 내린다. 다시 열면 누른 항목에서 시작하고, 영상은 내려가면서 멈춘다.
  const closeViewer = useCallback(() => {
    isOpenRef.current = false;
    setIsOpen(false);
    dragMoved.current = false;
    setIsDragging(false);
    resetPinch();
    suppressOverlayClose.current = false;
    lastDragFinishedAt.current = null;
    if (suppressOverlayCloseTimer.current !== null) {
      window.clearTimeout(suppressOverlayCloseTimer.current);
      suppressOverlayCloseTimer.current = null;
    }
    const swiper = swiperRef.current;
    if (swiper && !swiper.destroyed) {
      swiper.allowTouchMove = false;
      swiper.allowSlideNext = true;
      swiper.allowSlidePrev = true;
    }
  }, [resetPinch]);

  const openViewer = (
    index: number,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => {
    lastTriggerRef.current = event.currentTarget;
    activeIndexRef.current = index;
    isOpenRef.current = true;
    setActiveIndex(index);
    setIsOpen(true);
  };

  const moveViewer = (direction: -1 | 1) => {
    const swiper = swiperRef.current;
    if (!swiper || swiper.destroyed || swiper.animating || pinch.isLocked()) return;
    if (direction === -1) swiper.slidePrev();
    else swiper.slideNext();
  };

  const handlePointerDownCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('[data-image-zoom-root]')) return;
    const video = target?.closest('video');
    if (video) {
      const isVideoControlArea = event.clientY
        >= video.getBoundingClientRect().bottom - videoControlExclusionHeight;
      // Swiper의 gesture/click 차단을 재생 컨트롤에 적용하지 않는다.
      // 영상 본문에서 시작한 다음 드래그는 이 표식을 제거해 정상 처리한다.
      video.toggleAttribute('data-swiper-native-controls', isVideoControlArea);
      if (isVideoControlArea && swiperRef.current) {
        swiperRef.current.allowTouchMove = false;
      }
    }
    pinch.handlers.onPointerDownCapture(event);
  };

  const handleSwiperTouchStart = (
    swiper: SwiperInstance,
    event: PointerEvent | MouseEvent | TouchEvent,
  ) => {
    const target = event.target instanceof Element ? event.target : null;
    const video = target?.closest('video');
    const clientY = 'clientY' in event ? event.clientY : event.touches[0]?.clientY;
    const isVideoControlArea = video && clientY !== undefined
      ? clientY >= video.getBoundingClientRect().bottom - videoControlExclusionHeight
      : false;
    dragMoved.current = false;
    swiper.allowTouchMove = isOpenRef.current
      && mediaItems.length > 1
      && !pinch.isLocked()
      && mediaItems[activeIndexRef.current]?.kind === 'video'
      && !target?.closest('button')
      && !isVideoControlArea;
  };

  useEffect(() => {
    if (!isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      const swiper = swiperRef.current;
      if (!swiper || swiper.destroyed) return;
      // 열린 크기로 Swiper를 갱신하고 누른 항목에 맞춘다.
      const requestedIndex = activeIndexRef.current;
      swiper.update();
      swiper.slideTo(requestedIndex, 0);
      swiper.allowTouchMove = mediaItems.length > 1 && mediaItems[requestedIndex]?.kind === 'video';
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, mediaItems]);

  useEffect(() => () => {
    if (suppressOverlayCloseTimer.current !== null) {
      window.clearTimeout(suppressOverlayCloseTimer.current);
    }
  }, []);

  useEffect(() => {
    syncArchiveVideoPlayback(mediaItems, videoElements.current, { isOpen, activeIndex });
    if (!isOpen) return;
    // 대화창은 포털이라 연 직후의 커밋보다 한 박자 늦게 영상이 붙는다. 다음 프레임에 한 번 더 맞춘다.
    const frame = window.requestAnimationFrame(() => {
      syncArchiveVideoPlayback(mediaItems, videoElements.current, { isOpen, activeIndex });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeIndex, isOpen, mediaItems]);

  return (
    <>
      <div className={styles.grid} aria-label={`${projectTitle} 시연 미디어`}>
        {slots.map((media, index) => media ? (
            <figure key={`${media.kind}-${media.src}`} className={styles.figure}>
              <button
                type="button"
                className={styles.posterButton}
                style={FILL_IMAGE_FRAME_STYLE}
                onClick={(event) => openViewer(index, event)}
                aria-haspopup="dialog"
                aria-label={media.kind === 'video'
                  ? `${media.title} 크게 보기 및 재생`
                  : `${media.alt} 크게 보기`}
              >
                <Image
                  src={`${basePath}${media.kind === 'video' ? media.poster : media.src}`}
                  alt={media.kind === 'video' ? media.title : media.alt}
                  fill
                  sizes="(max-width: 960px) 42vw, 260px"
                  className={styles.poster}
                />
                {media.kind === 'video' && (
                  <span className={styles.playIcon} aria-hidden="true">▶</span>
                )}
              </button>
              <figcaption>{media.caption}</figcaption>
            </figure>
          ) : (
            <div
              key={`media-slot-${index}`}
              className={styles.pendingSlot}
              aria-label={`${index + 1}번째 미디어 준비 중`}
            >
              <span className={styles.pendingNumber}>{index + 1}</span>
              <strong>미디어 준비 중</strong>
            </div>
          ))}
      </div>

      {isOpen && activeMedia && (
        <MediaDialog
          open={isOpen}
          onOpenChange={(open) => { if (!open) closeViewer(); }}
          title={activeMedia.kind === 'video' ? activeMedia.title : projectTitle}
          overlayClassName={styles.overlay}
          contentClassName={`${styles.dialog} ${activeMedia.kind === 'image' ? styles.imageDialog : ''}`}
          initialFocusRef={closeButtonRef}
          returnFocus={() => lastTriggerRef.current}
          // 드래그·핀치 직후의 바깥 누름은 닫기로 보지 않는다.
          canCloseFromOutside={() => !suppressOverlayClose.current && mediaDialogOutsideCloseAllowed(
            pinch.isLocked(), lastDragFinishedAt.current, window.performance.now(),
          )}
        >
            <header className={styles.header}>
              <div>
                <span className={styles.eyebrow}>
                  {activeMedia.kind === 'video' ? 'VIDEO ARCHIVE' : 'IMAGE ARCHIVE'}
                </span>
                <h2>
                  {activeMedia.kind === 'video' ? activeMedia.title : projectTitle}
                </h2>
                <p>{activeMedia.caption}</p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                className={styles.closeButton}
                onClick={closeViewer}
                aria-label="크게보기 닫기"
              />
            </header>
            <div
              className={`${styles.mediaViewport} ${isDragging ? styles.dragging : ''} ${activeMedia.kind === 'video' ? styles.videoViewport : styles.imageViewport}`}
              onPointerDownCapture={handlePointerDownCapture}
              onPointerUpCapture={pinch.handlers.onPointerUpCapture}
              onPointerCancelCapture={pinch.handlers.onPointerCancelCapture}
              onDragStart={(event) => event.preventDefault()}
            >
              <Swiper
                className={styles.mediaSwiper}
                modules={[A11y]}
                slidesPerView={1}
                loop={false}
                rewind={false}
                initialSlide={activeIndex}
                speed={speed}
                threshold={dragActivationDistance}
                longSwipesRatio={0.15}
                allowTouchMove={isOpen && mediaItems.length > 1 && activeMedia.kind === 'video'}
                touchStartPreventDefault={false}
                focusableElements="input, select, option, textarea, button, label"
                noSwipingSelector="button, [data-swiper-native-controls], [data-image-zoom-root]"
                a11y={{
                  wrapperLiveRegion: false,
                  scrollOnFocus: false,
                  slideLabelMessage: '{{index}} / {{slidesLength}}',
                }}
                role="region"
                aria-roledescription="carousel"
                aria-label={`${projectTitle} 미디어`}
                onSwiper={(swiper) => { swiperRef.current = swiper; }}
                onSlideChange={(swiper) => {
                  if (pinch.isLocked()) return;
                  activeIndexRef.current = swiper.realIndex;
                  swiper.allowTouchMove = isOpenRef.current && mediaItems.length > 1 && mediaItems[swiper.realIndex]?.kind === 'video';
                  setActiveIndex(swiper.realIndex);
                }}
                onTouchStart={handleSwiperTouchStart}
                onSliderFirstMove={(swiper) => {
                  if (!swiper.allowTouchMove || pinch.isLocked()) return;
                  dragMoved.current = true;
                  blockAccidentalClicks();
                  setIsDragging(true);
                }}
                onTouchEnd={(swiper) => {
                  if (pinch.isLocked()) swiper.slideTo(activeIndexRef.current, 0);
                  if (dragMoved.current) suppressOverlayCloseBriefly();
                  dragMoved.current = false;
                  setIsDragging(false);
                }}
                onBeforeDestroy={(swiper) => {
                  if (swiperRef.current === swiper) swiperRef.current = null;
                }}
              >
                {mediaItems.map((media, index) => (
                  <SwiperSlide
                    key={`viewer-${media.kind}-${media.src}`}
                    className={`${styles.mediaSlide} ${media.kind === 'video' ? styles.videoSlide : styles.imageSlide}`}
                    style={FILL_IMAGE_FRAME_STYLE}
                    aria-hidden={index !== activeIndex}
                    inert={index !== activeIndex}
                  >
                    {media.kind === 'video' ? (
                      <video
                        ref={(node) => {
                          if (node) videoElements.current.set(media.src, node);
                          else videoElements.current.delete(media.src);
                        }}
                        className={styles.video}
                        controls
                        playsInline
                        // 지금 보는 항목과 바로 옆 항목의 영상만 미리 받는다. 손 넘김·이전·다음은 한 칸씩이라
                        // 영상에 닿기 전에 이미 옆 항목으로 받아 두고, 멀리 있는 영상은 받지 않는다.
                        preload={Math.abs(index - activeIndex) <= 1 ? 'auto' : 'none'}
                        poster={`${basePath}${media.poster}`}
                        aria-label={media.title}
                        onClickCapture={(event) => {
                          if (!suppressOverlayClose.current) return;
                          event.preventDefault();
                          event.stopPropagation();
                        }}
                      >
                        <source src={`${basePath}${media.src}`} type="video/mp4" />
                        브라우저에서 MP4 영상을 재생할 수 없습니다.
                      </video>
                    ) : index === activeIndex ? (
                      <ZoomableImage key={media.src} src={`${basePath}${media.src}`} alt={media.alt}
                        onNavigate={mediaItems.length > 1 ? moveViewer : undefined} onDragEnd={suppressOverlayCloseBriefly} />
                    ) : (
                      <Image
                        src={`${basePath}${media.src}`}
                        alt={index === activeIndex ? media.alt : ''}
                        fill
                        draggable={false}
                        sizes="(max-width: 720px) calc(100vw - 16px), 440px"
                        className={styles.expandedImage}
                      />
                    )}
                  </SwiperSlide>
                ))}
              </Swiper>
              {mediaItems.length > 1 && (
                <>
                  <button
                    type="button"
                    className={`${styles.navButton} ${styles.previous}`}
                    onClick={() => moveViewer(-1)}
                    onPointerDown={(event) => event.stopPropagation()}
                    disabled={activeIndex === 0}
                    aria-label="이전 미디어"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className={`${styles.navButton} ${styles.next}`}
                    onClick={() => moveViewer(1)}
                    onPointerDown={(event) => event.stopPropagation()}
                    disabled={activeIndex === mediaItems.length - 1}
                    aria-label="다음 미디어"
                  >
                    ›
                  </button>
                  <span
                    className={`${styles.counter} ${styles.videoCounter}`}
                    aria-live="polite"
                  >
                    {activeIndex + 1} / {mediaItems.length}
                  </span>
                </>
              )}
            </div>
        </MediaDialog>
      )}
    </>
  );
}
