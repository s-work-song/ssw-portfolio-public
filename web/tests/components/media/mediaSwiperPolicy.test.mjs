import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { mediaSlideIndex, mediaSwiperSpeed } from '../../../src/components/media/mediaSwiperPolicy.ts';
import { clampImageTransform, fittedImageGeometry, MAX_IMAGE_ZOOM, wheelImageZoom, zoomImageAt } from '../../../src/components/media/imageZoom.ts';
import { ImageGestureController } from '../../../src/components/media/imageGestures.ts';
import { syncArchiveVideoPlayback } from '../../../src/components/media/archiveVideoPlayback.ts';
import { loadTsxModule } from '../../support/tsxModule.mjs';
import { Swiper, SwiperSlide } from '../../support/recordedRender.mjs';
import { fakeSwiper, renderArchive, renderCarousel } from './mediaRender.mjs';

const IMAGES = [1, 2, 3].map((number) => ({ src: `/images/sample-${number}.png`, alt: `사진 ${number}` }));
const VIDEOS = [1, 2].map((number) => ({ src: `/media/sample-${number}.mp4`, poster: `/media/sample-${number}.png`, title: `영상 ${number}` }));
const componentNamed = (name) => ({ type }) => typeof type === 'function' && type.name === name;

test('Swiper 버전은 workspace와 루트 lockfile에 고정하고 공개 MIT 고지를 배포한다', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../../package.json', import.meta.url), 'utf8'));
  const lock = JSON.parse(await readFile(new URL('../../../../package-lock.json', import.meta.url), 'utf8'));
  assert.equal(manifest.dependencies.swiper, '14.3.0');
  assert.equal(lock.packages.web.dependencies.swiper, manifest.dependencies.swiper);
  assert.equal(lock.packages['node_modules/swiper'].version, manifest.dependencies.swiper);
  assert.match(lock.packages['node_modules/swiper'].integrity, /^sha512-/);
  const license = await readFile(new URL('../../../public/licenses/swiper-LICENSE.txt', import.meta.url), 'utf8');
  assert.match(license, /The MIT License \(MIT\)/);
  assert.match(license, /Copyright \(c\) 2019 Vladimir Kharlampidi/);
  assert.match(license, /The above copyright notice and this permission notice shall be included/);
});

test('사이트 모션 설정과 OS reduced-motion의 모든 조합을 실제 전환 속도에 반영한다', () => {
  for (const reduced of [false, true]) {
    assert.equal(mediaSwiperSpeed('on', reduced), 380);
    assert.equal(mediaSwiperSpeed('off', reduced), 0);
    assert.equal(mediaSwiperSpeed('system', reduced), reduced ? 0 : 380);
  }
});

test('realIndex는 원본 데이터 범위의 정수만 허용한다', () => {
  assert.equal(mediaSlideIndex(0, 1), 0);
  assert.equal(mediaSlideIndex(2, 3), 2);
  for (const index of [-1, 3, 0.5, NaN, Infinity]) {
    assert.equal(mediaSlideIndex(index, 3), null);
  }
  assert.equal(mediaSlideIndex(0, 0), null);
});

test('프로젝트 이미지는 원본 슬라이드만 렌더하고 두 Swiper의 원본 인덱스를 동기화한다', (t) => {
  const changes = [];
  const props = { gallery: { images: IMAGES }, projectTitle: '작품', onActiveIndexChange: (index) => changes.push(index) };
  // 원본 사진만 슬라이드로 그리고(복제 없음), 여러 장일 때만 순환한다.
  const inline = renderCarousel(props);
  const [inlineSwiper] = inline.filter(({ type }) => type === Swiper);
  assert.equal(inlineSwiper.props.loop, true);
  assert.equal(inline.filter(({ type }) => type === SwiperSlide).length, IMAGES.length);
  assert.deepEqual(inline.filter(({ type }) => type === SwiperSlide).map(({ props: slide }) => slide.inert), [false, true, true]);
  assert.deepEqual(inline.filter(({ type, props: button }) => type === 'button' && button['aria-haspopup'] === 'dialog')
    .map(({ props: button }) => button.tabIndex), [0, -1, -1]);
  const single = renderCarousel({ ...props, gallery: { images: IMAGES.slice(0, 1) } });
  assert.equal(single.find(({ type }) => type === Swiper).props.loop, false);
  assert.equal(single.find(({ type }) => type === Swiper).props.allowTouchMove, false);

  // 확대 보기가 열린 화면: 두 Swiper가 같은 원본 인덱스를 따른다.
  const oldDocument = globalThis.document;
  const oldWindow = globalThis.window;
  t.after(() => { globalThis.document = oldDocument; globalThis.window = oldWindow; });
  globalThis.document = { activeElement: null };
  globalThis.window = { performance: { now: () => 0 }, cancelAnimationFrame() {}, requestAnimationFrame() {} };
  const opened = renderCarousel(props, { opened: true });
  const [main, lightbox] = opened.filter(({ type }) => type === Swiper);
  assert.equal(lightbox.props.initialSlide, 0);
  const inlineInstance = fakeSwiper();
  const expandedInstance = fakeSwiper();
  main.props.onSwiper(inlineInstance);
  lightbox.props.onSwiper(expandedInstance);
  // 처음 화면에서는 본문 Swiper가 기준이다. 넘김을 받아 다른 Swiper를 같은 원본 인덱스로 옮긴다.
  inlineInstance.realIndex = 2;
  main.props.onSlideChange(inlineInstance);
  assert.deepEqual(changes, [2]);
  assert.deepEqual(expandedInstance.calls, [['slideToLoop', 2, 0, false]]);
  // 기준이 아닌 Swiper의 넘김(동기화 메아리)과 범위 밖 인덱스는 받지 않는다.
  expandedInstance.realIndex = 1;
  lightbox.props.onSlideChange(expandedInstance);
  inlineInstance.realIndex = 7;
  main.props.onSlideChange(inlineInstance);
  assert.deepEqual(changes, [2]);
  // 닫기: 잠금을 풀고 본문만 손으로 넘기게 되돌린 뒤, 다시 본문 Swiper를 기준으로 삼는다.
  expandedInstance.allowSlideNext = false;
  inlineInstance.allowSlidePrev = false;
  opened.find(({ type, props: button }) => type === 'button' && button['aria-label'] === '크게 보기 닫기').props.onClick();
  assert.deepEqual([inlineInstance.allowTouchMove, inlineInstance.allowSlidePrev, expandedInstance.allowTouchMove, expandedInstance.allowSlideNext],
    [true, true, false, true]);
  inlineInstance.realIndex = 0;
  main.props.onSlideChange(inlineInstance);
  assert.deepEqual(changes, [2, 0]);
});

test('자동 높이 단계 안의 사진은 Swiper 전역 height:auto보다 구체적인 100% 높이를 유지한다', async () => {
  const vendor = await readFile(new URL('../../../../node_modules/swiper/swiper.css', import.meta.url), 'utf8');
  assert.match(vendor, /\.swiper-autoheight \.swiper-slide \{\s*height: auto;/);
  const css = await readFile(new URL('../../../src/features/projects/ui/ProjectMediaCarousel.module.css', import.meta.url), 'utf8');
  assert.match(css, /\.frame > \.swiper > :global\(\.swiper-wrapper\) > \.swiperSlide,\s*\.lightboxFrame > \.swiper > :global\(\.swiper-wrapper\) > \.lightboxSlide \{\s*height: 100%;/);
  const workflowCss = await readFile(new URL('../../../src/app/about-me/ai-workflow/AiWorkflow.module.css', import.meta.url), 'utf8');
  assert.match(workflowCss, /\.stageSwiper > :global\(\.swiper-wrapper\)/);
  assert.doesNotMatch(workflowCss, /\.stageSwiper :global\(\.swiper-wrapper\)/);
});

test('사진 캐러셀은 소수점 폭에서 이웃 사진이 비치지 않도록 간격·정수화·잘림을 함께 적용한다', async () => {
  const [swiper] = renderCarousel({ gallery: { images: IMAGES }, projectTitle: '작품' }).filter(({ type }) => type === Swiper);
  assert.equal(swiper.props.spaceBetween, 2);
  assert.equal(swiper.props.roundLengths, true);
  const css = await readFile(new URL('../../../src/features/projects/ui/ProjectMediaCarousel.module.css', import.meta.url), 'utf8');
  for (const selector of ['swiper', 'swiperSlide', 'lightboxSlide']) {
    assert.match(css, new RegExp(`\\.${selector} \\{[^}]*overflow: hidden;`));
  }
  for (const viewportWidth of [169.125, 320.25, 350.4, 353.75, 550.5, 799.875]) {
    assert.ok(Math.round(viewportWidth) + 2 > viewportWidth, `다음 사진의 시작점은 표시 폭 밖에 있어야 한다: ${viewportWidth}`);
  }
  assert.doesNotMatch(css, /swiperSlide[^}]*visibility: hidden/s, '전환 중 이전·다음 사진은 함께 이동해야 한다');
});

test('아카이브는 공통 미디어 대화창·비순환 경계·기본 영상 컨트롤·누른 위치 재오픈·pause 계약을 유지한다', (t) => {
  const props = { videos: VIDEOS, images: [], projectTitle: '작품' };
  // 열지 않았으면 보기를 그리지 않고, 열면 공통 미디어 대화창 안에 누른 항목부터 그린다.
  const closed = renderArchive(props);
  assert.equal(closed.filter(({ type }) => type === Swiper).length, 0);
  assert.equal(closed.filter(componentNamed('MediaDialog')).length, 0);
  assert.deepEqual(closed.filter(({ type, props: button }) => type === 'button' && button['aria-haspopup'] === 'dialog').length, VIDEOS.length);
  const opened = renderArchive(props, { opened: true });
  const dialog = opened.find(componentNamed('MediaDialog'));
  assert.equal(dialog.props.open, true);
  assert.equal(dialog.props.title, VIDEOS[0].title);
  assert.equal(typeof dialog.props.initialFocusRef, 'object');
  assert.equal(typeof dialog.props.returnFocus, 'function');
  const swiper = opened.find(({ type }) => type === Swiper);
  assert.equal(swiper.props.initialSlide, 0);
  assert.equal(swiper.props.loop, false);
  assert.equal(swiper.props.rewind, false);
  assert.equal(swiper.props.noSwipingSelector, 'button, [data-swiper-native-controls], [data-image-zoom-root]');
  // 바깥 누름은 평소엔 닫고, 두 손가락 핀치 중에는 닫지 않는다.
  const oldWindow = globalThis.window;
  const oldElement = globalThis.Element;
  t.after(() => { globalThis.window = oldWindow; globalThis.Element = oldElement; });
  globalThis.Element = class {};
  globalThis.window = { performance: { now: () => 10_000 }, cancelAnimationFrame() {}, requestAnimationFrame: () => 1, setTimeout: () => 0, clearTimeout() {} };
  assert.equal(dialog.props.canCloseFromOutside(), true);
  const viewport = opened.filter(({ props: element }) => typeof element.onPointerDownCapture === 'function').at(-1);
  const touch = (pointerId) => ({ pointerType: 'touch', pointerId, clientX: 0, clientY: 0, target: {} });
  viewport.props.onPointerDownCapture(touch(1));
  viewport.props.onPointerDownCapture(touch(2));
  assert.equal(dialog.props.canCloseFromOutside(), false);
  const previous = opened.find(({ type, props: button }) => type === 'button' && /이전/u.test(button['aria-label'] ?? ''));
  const next = opened.find(({ type, props: button }) => type === 'button' && /다음/u.test(button['aria-label'] ?? ''));
  assert.equal(previous.props.disabled, true);
  assert.equal(next.props.disabled, false);
  // 영상은 기본 컨트롤로 두고, 보이는 영상만 재생한다.
  const players = opened.filter(({ type }) => type === 'video');
  assert.equal(players.length, VIDEOS.length);
  for (const player of players) assert.equal(player.props.controls, true);
  // 미리 받기는 지금 항목과 바로 옆 항목의 영상만 한다(사진 셋 뒤 영상 둘이면 첫 사진을 열 때 영상은 받지 않는다).
  const preloadOf = (view) => view.filter(({ type }) => type === 'video').map(({ props: player }) => player.preload);
  assert.deepEqual(preloadOf(opened), ['auto', 'auto']);
  const mixed = renderArchive({ videos: VIDEOS, images: IMAGES, projectTitle: '작품' }, { opened: true });
  assert.deepEqual(preloadOf(mixed), ['none', 'none']);
  assert.ok(mixed.filter(({ type }) => type === 'source').length === VIDEOS.length, '영상 주소는 그대로 두고 미리 받기만 미룬다');
  const log = [];
  const video = (name) => ({ play: () => { log.push(['play', name]); return Promise.resolve(); }, pause: () => log.push(['pause', name]) });
  const items = [{ kind: 'video', src: 'a' }, { kind: 'image', src: 'b' }, { kind: 'video', src: 'c' }, { kind: 'video', src: 'missing' }];
  const videos = new Map([['a', video('a')], ['c', video('c')]]);
  syncArchiveVideoPlayback(items, videos, { isOpen: true, activeIndex: 2 });
  assert.deepEqual(log, [['pause', 'a'], ['play', 'c']]);
  log.length = 0;
  syncArchiveVideoPlayback(items, videos, { isOpen: false, activeIndex: 2 });
  assert.deepEqual(log, [['pause', 'a'], ['pause', 'c']]);
  // 자동 재생 거절은 조용히 넘긴다.
  assert.doesNotThrow(() => syncArchiveVideoPlayback([{ kind: 'video', src: 'x' }],
    new Map([['x', { play: () => Promise.reject(new Error('NotAllowedError')), pause() {} }]]), { isOpen: true, activeIndex: 0 }));
});

test('핀치 보호는 공개 이동 잠금만 사용하고 CSS·OS 구독은 공유 진입점에 둔다', (t) => {
  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  const oldElement = globalThis.Element;
  t.after(() => { globalThis.window = oldWindow; globalThis.document = oldDocument; globalThis.Element = oldElement; });
  globalThis.Element = class {};
  const frames = [];
  globalThis.window = { performance: { now: () => 0 }, cancelAnimationFrame() {}, requestAnimationFrame: (callback) => frames.push(callback), setTimeout: () => 0, clearTimeout() {} };
  globalThis.document = { activeElement: null };
  const touch = (pointerId) => ({ pointerType: 'touch', pointerId, clientX: 0, clientY: 0, target: {} });
  // 두 손가락이 닿으면 Swiper의 공개 잠금(allowSlideNext·allowSlidePrev·allowTouchMove)만 건다.
  const carousel = renderCarousel({ gallery: { images: IMAGES }, projectTitle: '작품' });
  const instance = fakeSwiper();
  carousel.find(({ type }) => type === Swiper).props.onSwiper(instance);
  const frame = carousel.find(({ props: element }) => typeof element.onPointerDownCapture === 'function');
  frame.props.onPointerDownCapture(touch(1));
  assert.equal(instance.allowSlideNext, true);
  frame.props.onPointerDownCapture(touch(2));
  assert.deepEqual([instance.allowSlideNext, instance.allowSlidePrev, instance.allowTouchMove], [false, false, false]);
  // 손을 모두 떼면 다음 프레임에 풀고 지금 사진으로 되돌린다.
  frame.props.onPointerUpCapture(touch(1));
  frame.props.onPointerUpCapture(touch(2));
  frames.splice(0).forEach((callback) => callback());
  assert.deepEqual([instance.allowSlideNext, instance.allowSlidePrev, instance.allowTouchMove], [true, true, true]);
  assert.deepEqual(instance.calls, [['slideToLoop', 0, 0, false]]);

  const archive = renderArchive({ videos: VIDEOS, images: [], projectTitle: '작품' }, { opened: true });
  const archiveInstance = fakeSwiper();
  archive.find(({ type }) => type === Swiper).props.onSwiper(archiveInstance);
  const capture = archive.filter(({ props: element }) => typeof element.onPointerDownCapture === 'function').at(-1);
  capture.props.onPointerDownCapture(touch(1));
  capture.props.onPointerDownCapture(touch(2));
  assert.deepEqual([archiveInstance.allowSlideNext, archiveInstance.allowSlidePrev, archiveInstance.allowTouchMove], [false, false, false]);

  // 넘김 속도는 사이트 모션 설정을 따른다(공유 훅).
  for (const motion of ['on', 'off']) {
    const [swiper] = renderCarousel({ gallery: { images: IMAGES }, projectTitle: '작품' }, { motion }).filter(({ type }) => type === Swiper);
    assert.equal(swiper.props.speed, mediaSwiperSpeed(motion, false), motion);
  }
  // Swiper CSS는 공유 진입점(훅 모듈)이 기본·접근성 묶음만 불러온다.
  const styles = [];
  const stubs = {};
  for (const name of ['swiper/css', 'swiper/css/a11y', 'swiper/css/bundle']) {
    Object.defineProperty(stubs, name, { enumerable: true, get: () => { styles.push(name); return {}; } });
  }
  loadTsxModule('components/media/useMediaSwiperMotion.ts', { stubs });
  assert.deepEqual(styles.sort(), ['swiper/css', 'swiper/css/a11y']);
});

test('긴 캡처와 가로 사진 모두 처음에는 전체가 보이는 비율로 맞춘다', () => {
  const portrait = fittedImageGeometry(1200, 600, 834, 1706);
  assert.equal(portrait.fittedHeight, 600);
  assert.ok(portrait.fittedWidth < 300);
  const landscape = fittedImageGeometry(1000, 600, 2000, 1000);
  assert.equal(landscape.fittedWidth, 1000);
  assert.equal(landscape.fittedHeight, 500);
  assert.deepEqual(clampImageTransform({ scale: 1, x: 100, y: -100 }, portrait), { scale: 1, x: 0, y: 0 });
});

test('이미지 휠 확대는 방향·델타 단위와 1~8배 경계를 지킨다', () => {
  assert.ok(wheelImageZoom(1, -100, 0, 600) > 1);
  assert.ok(wheelImageZoom(2, 100, 0, 600) < 2);
  assert.equal(wheelImageZoom(1, 100, 0, 600), 1);
  assert.equal(wheelImageZoom(8, -100, 0, 600), MAX_IMAGE_ZOOM);
  assert.equal(wheelImageZoom(2, 1, 1, 600), wheelImageZoom(2, 16, 0, 600));
  assert.equal(wheelImageZoom(2, .1, 2, 100), wheelImageZoom(2, 10, 0, 100));
  assert.equal(wheelImageZoom(NaN, 0, 0, 600), 1);
});

test('확대할 때 커서 아래의 지점을 유지하고 이동은 실제 이미지 경계에서 제한한다', () => {
  const geometry = fittedImageGeometry(1200, 600, 2000, 1000);
  const zoomed = zoomImageAt({ scale: 1, x: 0, y: 0 }, 2, { x: 200, y: -100 }, geometry);
  assert.deepEqual(zoomed, { scale: 2, x: -200, y: 100 });
  assert.deepEqual(clampImageTransform({ scale: 2, x: 9999, y: -9999 }, geometry), { scale: 2, x: 600, y: -300 });
  const portrait = fittedImageGeometry(1200, 600, 834, 1706);
  const panned = clampImageTransform({ scale: 3, x: 9999, y: -9999 }, portrait);
  assert.equal(Math.abs(panned.x), 0, '가로 여백은 이미지가 뷰포트보다 작으면 이동하지 않는다');
  assert.equal(panned.y, -600);
});

test('확대창은 휠·버튼·키보드·드래그를 제공하고 슬라이드 변경 시 확대 상태를 초기화한다', async () => {
  const zoom = await readFile(new URL('../../../src/components/media/ZoomableImage.tsx', import.meta.url), 'utf8');
  assert.match(zoom, /addEventListener\('wheel', wheel, \{ passive: false \}\)/);
  assert.match(zoom, /removeEventListener\('wheel', wheel\)/);
  assert.match(zoom, /event\.metaKey \|\| !event\.deltaY/);
  assert.match(zoom, /setPointerCapture\(event\.pointerId\)/);
  assert.match(zoom, /ResizeObserver\(measure\)/);
  assert.match(zoom, /data-image-zoom=\{transform\.scale\}/);
  // 확대 보기에서는 지금 사진만 확대 부품으로 그리고, 손 넘김 대신 확대 부품의 넘김 요청으로 옮긴다.
  for (const images of [IMAGES, IMAGES.slice(0, 1)]) {
    const opened = renderCarousel({ gallery: { images }, projectTitle: '작품' }, { opened: true });
    const zoomable = opened.filter(componentNamed('ZoomableImage'));
    assert.deepEqual(zoomable.map(({ key }) => key), [images[0].src]);
    assert.equal(typeof zoomable[0].props.onNavigate, images.length > 1 ? 'function' : 'undefined');
    const lightbox = opened.filter(({ type }) => type === Swiper).at(-1);
    assert.equal(lightbox.props.initialSlide, 0);
    assert.equal(lightbox.props.allowTouchMove, false);
    assert.equal(lightbox.props.noSwipingSelector, '[data-image-zoom-root]');
  }
  const css = await readFile(new URL('../../../src/components/media/ZoomableImage.module.css', import.meta.url), 'utf8');
  assert.match(css, /grid-template-rows: auto minmax\(0, 1fr\) auto/);
  assert.match(css, /\.viewport \{[^}]*grid-row: 2/);
  assert.match(css, /\.controls \{[^}]*grid-row: 1/);
  assert.match(css, /\.hint \{[^}]*grid-row: 3/);
  assert.match(css, /\.viewport \{[^}]*touch-action: none/);
});

test('캠프파이어 혼합 갤러리는 사진 확대만 공유하고 영상 컨트롤·일시정지·경계를 유지한다', async () => {
  // 사진이 보이면 확대 부품을 쓰고 손 넘김은 막는다. 영상이 보이면(사진 없이 영상만) 손 넘김을 허용한다.
  const pictures = renderArchive({ videos: [], images: IMAGES, projectTitle: '작품' }, { opened: true });
  const zoomable = pictures.filter(componentNamed('ZoomableImage'));
  assert.deepEqual(zoomable.map(({ key }) => key), [IMAGES[0].src]);
  assert.equal(typeof zoomable[0].props.onNavigate, 'function');
  assert.equal(typeof zoomable[0].props.onDragEnd, 'function');
  assert.equal(pictures.find(({ type }) => type === Swiper).props.allowTouchMove, false);
  // 사진이 먼저 오고 영상이 뒤에 오며, 사진이 보이는 동안에는 섞여 있어도 손 넘김을 막는다.
  const mixed = renderArchive({ videos: VIDEOS, images: IMAGES, projectTitle: '작품' }, { opened: true });
  const mixedSwiper = mixed.find(({ type }) => type === Swiper);
  assert.equal(mixedSwiper.props.allowTouchMove, false);
  assert.equal(mixedSwiper.props.loop, false);
  assert.equal(mixed.filter(componentNamed('ZoomableImage')).length, 1);
  assert.equal(mixed.filter(({ type }) => type === 'video').length, VIDEOS.length);
  const videosOnly = renderArchive({ videos: VIDEOS, images: [], projectTitle: '작품' }, { opened: true });
  assert.equal(videosOnly.find(({ type }) => type === Swiper).props.allowTouchMove, true);
  assert.equal(videosOnly.filter(componentNamed('ZoomableImage')).length, 0);
  const css = await readFile(new URL('../../../src/components/media/ArchiveVideoGallery.module.css', import.meta.url), 'utf8');
  assert.match(css, /\.mediaViewport\.imageViewport/);
});

const gestureGeometry = fittedImageGeometry(300, 200, 900, 600);
function gestures(initial = { scale: 2, x: 0, y: 0 }, geometry = gestureGeometry) {
  const controller = new ImageGestureController();
  let transform = initial;
  return {
    controller,
    get transform() { return transform; },
    down(id, x, y) { controller.down(id, { x, y }, transform, geometry); },
    move(id, x, y) { transform = controller.move(id, { x, y }, transform, geometry); return transform; },
    up(id, x, y, cancelled = false) {
      const result = controller.up(id, { x, y }, transform, geometry, cancelled);
      transform = result.transform;
      return result.navigate;
    },
  };
}

test('중간에서 끝까지 밀고 계속 밀어도 넘기지 않고, 손을 뗀 뒤 끝에서 새로 밀어야 넘긴다', () => {
  for (const sign of [-1, 1]) {
    const g = gestures();
    g.down(1, 0, 0);
    g.move(1, sign * 200, 0);
    g.move(1, sign * 400, 0);
    assert.equal(g.transform.x, sign * 150);
    assert.equal(g.up(1, sign * 400, 0), null);
    g.down(2, 0, 0);
    assert.equal(g.up(2, sign * 80, 0), -sign);
    assert.equal(g.controller.active, false);
  }
});

test('끝에서 안쪽으로 시작한 이동은 반대로 끝까지 밀어도 같은 접촉에서 넘기지 않는다', () => {
  const g = gestures({ scale: 2, x: -150, y: 0 });
  g.down(1, 0, 0);
  g.move(1, 30, 0);
  assert.equal(g.transform.x, -120);
  g.move(1, -300, 0);
  assert.equal(g.up(1, -300, 0), null);
});

test('100%와 가로 이동 여지가 없는 세로 이미지도 한 번의 가로 스와이프로 넘긴다', () => {
  for (const g of [gestures({ scale: 1, x: 0, y: 0 }), gestures({ scale: 2, x: 0, y: 0 }, fittedImageGeometry(600, 400, 100, 1000))]) {
    g.down(1, 0, 0);
    assert.equal(g.up(1, -80, 0), 1);
    g.down(2, 0, 0);
    assert.equal(g.up(2, 80, 0), -1);
  }
});

test('경계 소수점 오차는 2px까지만 허용하며 중간 위치를 끝으로 취급하지 않는다', () => {
  for (const [x, expected] of [[-148, 1], [-147.9, null], [-150, 1]]) {
    const g = gestures({ scale: 2, x, y: 0 });
    g.down(1, 0, 0);
    assert.equal(g.up(1, -80, 0), expected);
  }
});

test('짧은 흔들림·세로·대각선·방향 반전·중간 세로 이동은 사진 넘김이 아니다', () => {
  for (const path of [
    [[-47, 0]], [[-60, 100]], [[0, 20], [-100, 20]],
    [[-10, 0], [80, 0]], [[-10, 0], [-50, 150], [-80, 0]],
  ]) {
    const g = gestures({ scale: 2, x: -150, y: 0 });
    g.down(1, 0, 0);
    for (const [x, y] of path) g.move(1, x, y);
    assert.equal(g.up(1, ...path.at(-1)), null);
  }
});

test('핀치 거리를 배율로 바꾸고 두 손가락 중심 이동을 이미지 좌표에 반영한다', () => {
  const g = gestures({ scale: 1, x: 0, y: 0 });
  g.down(1, -50, 0); g.down(2, 50, 0);
  g.move(1, -100, 0); g.move(2, 100, 0);
  assert.deepEqual(g.transform, { scale: 2, x: 0, y: 0 });
  g.move(1, -80, 20); g.move(2, 120, 20);
  assert.deepEqual(g.transform, { scale: 2, x: 20, y: 20 });
});

test('핀치의 시작 중심 아래 이미지 지점을 유지한다', () => {
  const g = gestures();
  g.down(1, -20, 10); g.down(2, 80, 10);
  g.move(1, -70, 10); g.move(2, 130, 10);
  assert.deepEqual(g.transform, { scale: 4, x: -30, y: -10 });
});

test('핀치로 100~800%를 벗어나지 않고 닿아 있는 두 손가락 거리도 안전하게 처리한다', () => {
  const g = gestures({ scale: 1, x: 0, y: 0 });
  g.down(1, 0, 0); g.down(2, 0, 0);
  g.move(2, 10, 0);
  g.move(2, 10000, 0);
  assert.equal(g.transform.scale, 8);
  g.move(2, .1, 0);
  assert.deepEqual(g.transform, { scale: 1, x: 0, y: 0 });
});

test('핀치 후 한 손가락만 남거나 새 손가락이 추가되어도 모두 떼기 전에는 넘기지 않는다', () => {
  const g = gestures({ scale: 1, x: 0, y: 0 });
  g.down(1, -50, 0); g.down(2, 50, 0);
  assert.equal(g.up(2, 50, 0), null);
  assert.equal(g.move(1, -300, 0).scale, 1);
  g.down(3, -200, 0);
  assert.equal(g.up(3, -200, 0), null);
  assert.equal(g.up(1, -400, 0), null);
  g.down(4, 0, 0);
  assert.equal(g.up(4, -80, 0), 1);
});

test('드래그 중 두 번째 손가락이 오면 넘김 후보를 취소하고 핀치로 전환한다', () => {
  const g = gestures({ scale: 1, x: 0, y: 0 });
  g.down(1, 0, 0); g.move(1, -70, 0);
  g.down(2, 30, 0);
  g.move(2, 130, 0);
  assert.equal(g.transform.scale, 2);
  assert.equal(g.up(1, -70, 0), null);
  assert.equal(g.up(2, 130, 0), null);
});

test('pointercancel·lost capture·reset·중복 종료 뒤에는 잘못된 넘김이나 잠금이 남지 않는다', () => {
  const g = gestures({ scale: 1, x: 0, y: 0 });
  g.down(1, 0, 0); g.move(1, -100, 0);
  assert.equal(g.up(1, -100, 0, true), null);
  assert.equal(g.up(1, -100, 0), null);
  assert.equal(g.controller.active, false);
  g.down(2, 0, 0); g.move(2, -100, 0); g.controller.reset();
  assert.equal(g.up(2, -100, 0), null);
  g.down(3, 0, 0);
  assert.equal(g.up(3, -100, 0), 1);
});
