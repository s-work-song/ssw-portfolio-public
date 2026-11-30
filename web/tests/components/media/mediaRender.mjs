import { createRequire } from 'node:module';
import { loadSiteModule, renderRecorded } from '../../support/recordedRender.mjs';

const React = createRequire(import.meta.url)('react');

/** 열림 상태(useState(false))를 처음부터 연 값으로 시작하게 한 React다. 확대 보기·아카이브 보기가 열린 첫 화면을 그릴 때 쓴다. */
const openedReact = { ...React, useState: (value) => React.useState(value === false ? true : value) };

const loaded = new Map();
const component = (entry, { opened = false, motion = 'off' } = {}) => {
  const key = `${entry}:${opened}:${motion}`;
  if (!loaded.has(key)) loaded.set(key, loadSiteModule(entry, { motion, react: opened ? openedReact : undefined }).default);
  return loaded.get(key);
};

/** 실제 ProjectMediaCarousel을 그린다. opened면 확대 보기가 열린 화면이다. */
export const renderCarousel = (props, options) => renderRecorded(component('features/projects/ui/ProjectMediaCarousel.tsx', options), props);
/** 실제 ArchiveVideoGallery를 그린다. opened면 보기가 열린 화면이다. */
export const renderArchive = (props, options) => renderRecorded(component('components/media/ArchiveVideoGallery.tsx', options), props);

/** 처리기가 부르는 Swiper 인스턴스 흉내다. 부른 이동을 calls에 남긴다. */
export function fakeSwiper(overrides = {}) {
  const swiper = {
    initialized: true, destroyed: false, animating: false, realIndex: 0, allowClick: true,
    allowTouchMove: true, allowSlideNext: true, allowSlidePrev: true, calls: [],
    slideToLoop: (...args) => swiper.calls.push(['slideToLoop', ...args]),
    slideTo: (...args) => swiper.calls.push(['slideTo', ...args]),
    slideNext: () => swiper.calls.push(['slideNext']),
    slidePrev: () => swiper.calls.push(['slidePrev']),
    update: () => swiper.calls.push(['update']),
    ...overrides,
  };
  return swiper;
}
