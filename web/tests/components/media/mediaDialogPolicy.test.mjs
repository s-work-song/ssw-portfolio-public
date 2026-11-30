// 실제 클라이언트 렌더 틀은 전역 window·document를 깔므로 다른 모듈보다 먼저 불러온다.
import { act, browserDocument, browserWindow, mountClient } from '../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { mediaDialogOutsideCloseAllowed } from '../../../src/components/media/mediaDialogPolicy.ts';
import { aboutArchiveProjects } from '../../../src/features/overview/data/about.ts';
import { loadSiteModule, renderRecorded, Swiper } from '../../support/recordedRender.mjs';
import { fakeSwiper, renderCarousel } from './mediaRender.mjs';

const React = createRequire(import.meta.url)('react');

const IMAGES = [1, 2, 3].map((number) => ({ src: `/images/sample-${number}.png`, alt: `사진 ${number}`, caption: `캡션 ${number}` }));
const componentNamed = (name) => ({ type }) => typeof type === 'function' && type.name === name;
const named = (name) => ({ __esModule: true, default: Object.defineProperty(() => null, 'name', { value: name }) });
/** 게임 팝업만 보도록 사진·영상 부품은 이름만 남긴 틀로 둔다. */
const GALLERY_STUBS = {
  'components/media/ArchiveVideoGallery': named('ArchiveVideoGallery'),
  'features/projects/ui/ProjectMediaCarousel': named('ProjectMediaCarousel'),
};
const demoProject = aboutArchiveProjects.find((project) => project.demo);

/** preventDefault 호출 여부만 남기는 이벤트 흉내다. */
const fakeEvent = () => {
  const event = { prevented: false, preventDefault: () => { event.prevented = true; } };
  return event;
};
/** focus 인자를 남기는 요소 흉내다. */
const focusTarget = () => {
  const node = { calls: [], focus: (options) => node.calls.push(options) };
  return node;
};
const withBasePath = (t, basePath) => {
  const previous = process.env.NEXT_PUBLIC_BASE_PATH;
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_BASE_PATH;
    else process.env.NEXT_PUBLIC_BASE_PATH = previous;
  });
  process.env.NEXT_PUBLIC_BASE_PATH = basePath;
};

/** 가짜 DOM 노드를 깊이 우선으로 훑는다. */
function* walk(node) {
  yield node;
  for (const child of node.childNodes) yield* walk(child);
}
const findNode = (root, predicate) => [...walk(root)].find(predicate);
/** React가 노드에 붙인 실제 props(핸들러 포함)다. 가짜 DOM에는 이벤트 전파가 없어 핸들러를 직접 부른다. */
const reactProps = (node) => node[Object.keys(node).find((key) => key.startsWith('__reactProps$'))];
/** 마운트하는 동안 window·document·body에 붙는 리스너 종류를 모은다. */
function spyListeners(t) {
  const added = [];
  for (const target of [browserWindow, browserDocument, browserDocument.body]) {
    const original = target.addEventListener;
    target.addEventListener = function (type, ...rest) { added.push(type); return original.call(this, type, ...rest); };
    t.after(() => { target.addEventListener = original; });
  }
  return added;
}

test('핀치와 드래그 후 250ms 경계에서 우발적인 바깥 클릭만 차단한다', () => {
  assert.equal(mediaDialogOutsideCloseAllowed(false, null, 100), true);
  assert.equal(mediaDialogOutsideCloseAllowed(true, null, 100), false);
  assert.equal(mediaDialogOutsideCloseAllowed(true, 0, 1000), false);
  assert.equal(mediaDialogOutsideCloseAllowed(false, 100, 349.99), false);
  assert.equal(mediaDialogOutsideCloseAllowed(false, 100, 350), true);
  assert.equal(mediaDialogOutsideCloseAllowed(false, 100, 1000), true);
});

test('공유 래퍼는 controlled Radix modal/Portal과 초기·복귀 포커스만 담당한다', () => {
  const MediaDialog = loadSiteModule('components/media/MediaDialog.tsx').default;
  const onOpenChange = () => {};
  const initial = focusTarget();
  const trigger = focusTarget();
  let outsideAllowed = true;
  const view = renderRecorded(MediaDialog, {
    open: true, onOpenChange, title: '대화창 제목', overlayClassName: 'overlay-class', contentClassName: 'content-class',
    initialFocusRef: { current: initial }, returnFocus: () => trigger, canCloseFromOutside: () => outsideAllowed,
    children: React.createElement('p', { id: 'dialog-body' }, '본문'),
  });

  // 열림 상태는 호출부가 쥐고(controlled), Portal·Overlay·Content를 거쳐 그린다. 강제 마운트는 하지 않는다.
  const root = view.find(componentNamed('DialogRoot'));
  assert.equal(root.props.open, true);
  assert.equal(root.props.onOpenChange, onOpenChange);
  for (const part of ['DialogPortal', 'DialogOverlay', 'DialogContent', 'DialogTitle']) {
    const element = view.find(componentNamed(part));
    assert.ok(element, part);
    assert.equal(element.props.forceMount, undefined, part);
  }
  assert.equal(view.find(componentNamed('DialogOverlay')).props.className, 'overlay-class');
  const content = view.find(componentNamed('DialogContent'));
  assert.equal(content.props.asChild, true);
  // Content의 자식(asChild)이 곧 모달 DOM이다.
  const section = view.find(({ type }) => type === 'section');
  assert.equal(section.props.role, 'dialog');
  assert.equal(section.props['aria-modal'], 'true');
  assert.equal(section.props.className, 'content-class');
  assert.equal(view.find(componentNamed('DialogTitle')).props.children, '대화창 제목');
  assert.match(view.html, /<section[^>]*role="dialog"[^>]*>.*id="dialog-body"/su);

  // 열릴 때: 지정한 초기 대상에 스크롤 없이 초점을 주고 Radix 기본 초점은 막는다.
  const open = fakeEvent();
  content.props.onOpenAutoFocus(open);
  assert.equal(open.prevented, true);
  assert.deepEqual(initial.calls, [{ preventScroll: true }]);
  // 닫힐 때: 기본 복귀 대신 호출부가 준 요소로 스크롤 없이 돌아간다.
  const close = fakeEvent();
  content.props.onCloseAutoFocus(close);
  assert.equal(close.prevented, true);
  assert.deepEqual(trigger.calls, [{ preventScroll: true }]);
  // 바깥 누름은 호출부가 허락할 때만 닫는다.
  const allowed = fakeEvent();
  content.props.onPointerDownOutside(allowed);
  assert.equal(allowed.prevented, false);
  outsideAllowed = false;
  const blocked = fakeEvent();
  content.props.onPointerDownOutside(blocked);
  assert.equal(blocked.prevented, true);

  // 초기 대상·복귀 대상·바깥 판정이 없으면 Radix 기본 동작에 맡기고 실패하지 않는다.
  const bare = renderRecorded(MediaDialog, {
    open: true, onOpenChange, title: '제목', overlayClassName: '', contentClassName: '', initialFocusRef: { current: null }, children: null,
  }).find(componentNamed('DialogContent'));
  const bareOpen = fakeEvent();
  bare.props.onOpenAutoFocus(bareOpen);
  assert.equal(bareOpen.prevented, false);
  assert.doesNotThrow(() => bare.props.onCloseAutoFocus(fakeEvent()));
  const bareOutside = fakeEvent();
  bare.props.onPointerDownOutside(bareOutside);
  assert.equal(bareOutside.prevented, false);
});

test('게임 팝업은 공통 래퍼에 닫기 단추 초점과 누른 단추 복귀를 넘긴다', () => {
  const Showcase = loadSiteModule('features/projects/ui/ArchiveProjectShowcase.tsx', { stubs: GALLERY_STUBS }).default;
  const closed = renderRecorded(Showcase, { projects: aboutArchiveProjects });
  assert.equal(closed.filter(componentNamed('MediaDialog')).length, 0);
  const playButtons = closed.filter(({ type, props }) => type === 'button' && props['aria-haspopup'] === 'dialog');
  assert.equal(playButtons.length, aboutArchiveProjects.filter((project) => project.demo).length);

  // 게임 하나를 고른 상태(activeProjectId)로 첫 화면을 그린다.
  const openedReact = { ...React, useState: (value) => React.useState(value === null ? demoProject.id : value) };
  const Opened = loadSiteModule('features/projects/ui/ArchiveProjectShowcase.tsx', { react: openedReact, stubs: GALLERY_STUBS }).default;
  const opened = renderRecorded(Opened, { projects: aboutArchiveProjects });
  const dialog = opened.find(componentNamed('MediaDialog'));
  assert.equal(dialog.props.open, true);
  assert.equal(dialog.props.title, demoProject.title);
  assert.equal(typeof dialog.props.onOpenChange, 'function');
  const closeButton = opened.find(({ type, props }) => type === 'button' && props.ref === dialog.props.initialFocusRef);
  assert.ok(closeButton, '초기 초점은 대화창 안의 닫기 단추다');
  assert.ok(closeButton.props['aria-label']);
  // 실행 단추를 누르면 그 단추가 닫은 뒤 돌아갈 곳이 된다.
  const trigger = focusTarget();
  opened.find(({ type, props }) => type === 'button' && props['aria-haspopup'] === 'dialog').props.onClick({ currentTarget: trigger });
  assert.equal(dialog.props.returnFocus(), trigger);
});

test('사진 확대 보기는 공통 래퍼에 닫기 초점·지금 사진 복귀·바깥 누름 판정과 같은 닫기 정리를 넘긴다', () => {
  const props = { gallery: { images: IMAGES }, projectTitle: '작품' };
  const opened = renderCarousel(props, { opened: true });
  const dialog = opened.find(componentNamed('MediaDialog'));
  assert.equal(dialog.props.open, true);
  assert.ok(dialog.props.title.includes(props.projectTitle));
  const closeButton = opened.find(({ type, props: button }) => type === 'button' && button.ref === dialog.props.initialFocusRef);
  assert.ok(closeButton, '초기 초점은 확대 보기의 닫기 단추다');
  // 돌아갈 곳은 지금 사진의 본문 슬라이드 단추다.
  const slideButtons = opened.filter(({ type, props: button }) => type === 'button' && button['aria-haspopup'] === 'dialog');
  const nodes = slideButtons.map(() => focusTarget());
  slideButtons.forEach(({ props: button }, index) => button.ref(nodes[index]));
  assert.equal(dialog.props.returnFocus(), nodes[0]);
  // 손을 대지 않았으면 바깥 누름으로 닫을 수 있다(핀치·드래그 직후의 차단은 mediaDialogOutsideCloseAllowed와 Swiper 테스트가 본다).
  assert.equal(dialog.props.canCloseFromOutside(), true);

  // Escape·바깥 누름으로 닫혀도(onOpenChange(false)) 닫기 단추와 같이 잠금을 풀고 본문만 손으로 넘기게 되돌린다.
  const [main, lightbox] = opened.filter(({ type }) => type === Swiper);
  const inlineInstance = fakeSwiper({ allowTouchMove: false, allowSlidePrev: false });
  const expandedInstance = fakeSwiper({ allowSlideNext: false });
  main.props.onSwiper(inlineInstance);
  lightbox.props.onSwiper(expandedInstance);
  dialog.props.onOpenChange(true);
  assert.deepEqual([inlineInstance.allowTouchMove, inlineInstance.allowSlidePrev, expandedInstance.allowSlideNext], [false, false, false]);
  dialog.props.onOpenChange(false);
  assert.deepEqual([inlineInstance.allowTouchMove, inlineInstance.allowSlidePrev, expandedInstance.allowTouchMove, expandedInstance.allowSlideNext],
    [true, true, false, true]);

  // 확대 보기 Swiper는 지금 보던 사진에서 시작한다.
  const secondPhotoReact = { ...React, useState: (value) => React.useState(value === false ? true : value === 0 ? 1 : value) };
  const Carousel = loadSiteModule('features/projects/ui/ProjectMediaCarousel.tsx', { react: secondPhotoReact }).default;
  const fromSecond = renderRecorded(Carousel, props);
  assert.equal(fromSecond.filter(({ type }) => type === Swiper)[1].props.initialSlide, 1);
});

test('게임 iframe의 격리·경로·닫기 계약은 라이브러리 전환과 별개로 보존한다', (t) => {
  withBasePath(t, '/base-test');
  const openedReact = { ...React, useState: (value) => React.useState(value === null ? demoProject.id : value) };
  const Opened = loadSiteModule('features/projects/ui/ArchiveProjectShowcase.tsx', { react: openedReact, stubs: GALLERY_STUBS }).default;
  const view = renderRecorded(Opened, { projects: aboutArchiveProjects });
  const frames = view.filter(({ type }) => type === 'iframe');
  assert.equal(frames.length, 1);
  const [frame] = frames;
  assert.deepEqual(frame.props.sandbox.split(/\s+/u).toSorted(), ['allow-modals', 'allow-scripts']);
  assert.equal(frame.props.referrerPolicy, 'no-referrer');
  assert.equal(frame.props.src, `/base-test${demoProject.demo.src}`);
  assert.equal(frame.props.title, demoProject.demo.title);
  // 게임을 바꾸면 iframe을 새로 만든다(이전 게임 상태를 넘기지 않는다).
  assert.equal(frame.key, demoProject.id);
  assert.match(view.html, /<iframe[^>]*sandbox="allow-scripts allow-modals"/u);
  assert.doesNotMatch(view.html, /allow-same-origin|allow-popups/u);
});

test('게임·이미지 팝업은 열고 닫을 때 전역 Escape 처리나 body 잠금을 따로 두지 않는다', async (t) => {
  const previousObserver = globalThis.ResizeObserver;
  t.after(() => { globalThis.ResizeObserver = previousObserver; });
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  const added = spyListeners(t);
  const bodyStyle = () => Object.entries(browserDocument.body.style).filter(([, value]) => typeof value !== 'function');

  // 게임: 실행 단추로 열고 닫기 단추로 닫는다.
  const Showcase = loadSiteModule('features/projects/ui/ArchiveProjectShowcase.tsx', { stubs: GALLERY_STUBS }).default;
  const game = await mountClient(React.createElement(Showcase, { projects: aboutArchiveProjects }));
  t.after(() => game.unmount());
  const play = findNode(game.container, (node) => node.getAttribute?.('aria-haspopup') === 'dialog');
  await act(() => reactProps(play).onClick({ currentTarget: play }));
  assert.ok(findNode(game.container, (node) => node.nodeName === 'IFRAME'));
  const gameDialog = findNode(game.container, (node) => node.getAttribute?.('role') === 'dialog');
  assert.ok(gameDialog);
  const close = findNode(gameDialog, (node) => node.nodeName === 'BUTTON');
  await act(() => reactProps(close).onClick());
  assert.equal(findNode(game.container, (node) => node.nodeName === 'IFRAME'), undefined);

  // 사진: 슬라이드를 눌러 확대 보기를 연다.
  const Carousel = loadSiteModule('features/projects/ui/ProjectMediaCarousel.tsx').default;
  const photos = await mountClient(React.createElement(Carousel, { gallery: { images: IMAGES }, projectTitle: '작품' }));
  t.after(() => photos.unmount());
  const slide = findNode(photos.container, (node) => node.getAttribute?.('aria-haspopup') === 'dialog');
  await act(() => reactProps(slide).onClick());
  assert.ok(findNode(photos.container, (node) => node.getAttribute?.('role') === 'dialog'));

  assert.ok(!added.includes('keydown'), `전역 keydown 리스너를 붙이지 않는다: ${added.join(', ')}`);
  assert.deepEqual(bodyStyle(), []);
});

test('Dialog 버전·lockfile·공개 라이선스 고지를 함께 유지한다', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../../package.json', import.meta.url), 'utf8'));
  const lock = JSON.parse(await readFile(new URL('../../../../package-lock.json', import.meta.url), 'utf8'));
  assert.equal(manifest.dependencies['@radix-ui/react-dialog'], '1.1.23');
  assert.equal(lock.packages.web.dependencies['@radix-ui/react-dialog'], '1.1.23');
  assert.equal(lock.packages['node_modules/@radix-ui/react-dialog'].version, '1.1.23');
  const notices = await readFile(new URL('../../../public/licenses/radix-dialog-LICENSES.txt', import.meta.url), 'utf8');
  assert.match(notices, /@radix-ui\/react-dialog@1\.1\.23/);
  assert.match(notices, /Copyright \(c\) 2022 WorkOS/);
  assert.match(notices, /react-remove-scroll@2\.7\.2/);
  assert.match(notices, /aria-hidden@1\.2\.6/);
});
