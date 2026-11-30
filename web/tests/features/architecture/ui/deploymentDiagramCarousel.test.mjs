import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { loadSiteModule, renderRecorded, renderSitePage, Swiper, SwiperSlide } from '../../../support/recordedRender.mjs';
import { fakeSwiper } from '../../../components/media/mediaRender.mjs';
import { mediaSwiperSpeed } from '../../../../src/components/media/mediaSwiperPolicy.ts';

const css = await readFile(new URL('../../../../src/features/architecture/ui/DeploymentDiagramCarousel.module.css', import.meta.url), 'utf8');

/** 그림 부품은 받은 값만 남기는 이름 붙은 틀로 둔다(Mermaid·SVG 레이아웃은 각 그림 테스트가 본다). */
const named = (name) => Object.defineProperty(() => null, 'name', { value: name });
const DIAGRAM_STUBS = {
  'components/diagrams/MermaidDiagram': { __esModule: true, default: named('MermaidDiagram') },
  'features/architecture/diagrams/PortfolioDeploymentDiagram': { __esModule: true, default: named('PortfolioDeploymentDiagram') },
  'features/architecture/diagrams/ECommerceDeploymentDiagram': { __esModule: true, default: named('ECommerceDeploymentDiagram') },
  'features/architecture/diagrams/SharedInfrastructureDeploymentDiagram': { __esModule: true, default: named('SharedInfrastructureDeploymentDiagram') },
};
const DIAGRAMS = ['portfolio', 'e-commerce', 'shared-infrastructure', 'asset-library'].map((id) => ({
  id, title: `${id} 제목`, description: `${id} 설명`, source: 'graph LR', compactSource: 'graph TB',
}));
const componentNamed = (name) => ({ type }) => typeof type === 'function' && type.name === name;
const carousels = new Map();
const renderCarousel = (diagrams = DIAGRAMS, motion = 'off') => {
  if (!carousels.has(motion)) {
    carousels.set(motion, loadSiteModule('features/architecture/ui/DeploymentDiagramCarousel.tsx', { motion, stubs: DIAGRAM_STUBS }).default);
  }
  return renderRecorded(carousels.get(motion), { diagrams });
};
const withBrowser = (t) => {
  const oldWindow = globalThis.window;
  const oldElement = globalThis.Element;
  const frames = [];
  t.after(() => { globalThis.window = oldWindow; globalThis.Element = oldElement; });
  globalThis.Element = class {};
  globalThis.window = { requestAnimationFrame: (callback) => frames.push(callback), cancelAnimationFrame() {} };
  return frames;
};

test('배포 구성은 프로젝트 카드 다음에 상세 캐러셀 하나만 두고 전체 연결 그림을 따로 그리지 않는다', async () => {
  const page = await renderSitePage('features/architecture/ui/DeploymentOverview.tsx');
  const cards = page.filter(({ type }) => type === 'article');
  const carousel = page.filter(componentNamed('DeploymentDiagramCarousel'));
  assert.ok(cards.length > 0);
  assert.equal(carousel.length, 1);
  assert.ok(page.elements.indexOf(cards.at(-1)) < page.elements.indexOf(carousel[0]));
  const { deploymentDiagrams } = loadSiteModule('features/architecture/data/deployment.ts');
  assert.deepEqual(carousel[0].props.diagrams.map(({ id }) => id), deploymentDiagrams.map(({ id }) => id));
  assert.equal(page.filter(componentNamed('MermaidDiagram')).length, 0);
});

test('Swiper는 자동 넘김과 반복 없이 사이트 모션 설정의 속도를 쓴다', () => {
  for (const motion of ['on', 'off']) {
    const swiper = renderCarousel(DIAGRAMS, motion).find(({ type }) => type === Swiper);
    assert.equal(swiper.props.loop, false);
    assert.equal(swiper.props.autoHeight, true);
    assert.equal(swiper.props.speed, mediaSwiperSpeed(motion, false));
    assert.deepEqual(swiper.props.modules.map(({ name }) => name), ['A11y']);
    assert.equal(swiper.props.autoplay, undefined);
    assert.equal(swiper.props.keyboard, undefined);
  }
  assert.match(css, /prefers-reduced-motion: reduce/u);
});

test('이름 선택·이전·다음과 번호 안내는 기본 키보드·접근성 계약을 유지한다', (t) => {
  withBrowser(t);
  const view = renderCarousel();
  const region = view.find(({ type }) => type === 'section');
  assert.equal(region.props.role, 'region');
  assert.equal(region.props['aria-roledescription'], 'carousel');
  assert.equal(region.props.tabIndex, 0);
  assert.equal(view.find(({ type, props }) => type === 'h4' && props.id === region.props['aria-labelledby'])?.props.children, '프로젝트별 상세 구성');
  const projectButtons = view.filter(({ type, props }) => type === 'button' && 'aria-pressed' in props);
  assert.deepEqual(projectButtons.map(({ props }) => props['aria-pressed']), [true, false, false, false]);
  assert.equal(view.find(({ props }) => props['aria-label'] === '이전 프로젝트').props.disabled, true);
  assert.equal(view.find(({ props }) => props['aria-label'] === '다음 프로젝트').props.disabled, false);
  const counter = view.find(({ props }) => props['aria-live'] === 'polite');
  assert.equal(counter.props['aria-atomic'], 'true');

  // 캐러셀 자체에 초점이 있을 때만 화살표·Home·End로 옮기고, 안쪽 그림·버튼의 키 입력은 가로채지 않는다.
  const instance = fakeSwiper();
  view.find(({ type }) => type === Swiper).props.onSwiper(instance);
  const press = (key, inside = false) => {
    const currentTarget = {};
    let prevented = false;
    region.props.onKeyDown({ key, currentTarget, target: inside ? {} : currentTarget, preventDefault: () => { prevented = true; } });
    return prevented;
  };
  assert.equal(press('ArrowRight', true), false);
  assert.equal(press('Tab'), false);
  assert.deepEqual(instance.calls, []);
  for (const key of ['ArrowRight', 'End', 'Home']) assert.equal(press(key), true);
  assert.deepEqual(instance.calls, [['slideTo', 1], ['slideTo', 3], ['slideTo', 0]]);
  // 범위 밖(첫 장에서 왼쪽)은 옮기지 않는다.
  instance.calls.length = 0;
  press('ArrowLeft');
  assert.deepEqual(instance.calls, []);
  projectButtons[2].props.onClick();
  assert.deepEqual(instance.calls, [['slideTo', 2]]);
  assert.match(css, /\.projectSelector\s*\{[^}]*flex-wrap:\s*wrap/u);
  assert.doesNotMatch(css, /overflow-x:\s*(?:auto|scroll)/u);
});

test('비활성 슬라이드는 접근성에서 숨기고 처음에는 첫 그림만 그린다', () => {
  const view = renderCarousel();
  const slides = view.filter(({ type }) => type === SwiperSlide);
  assert.deepEqual(slides.map(({ props }) => [props['aria-hidden'], props.inert]),
    [[false, false], [true, true], [true, true], [true, true]]);
  assert.equal(view.filter(componentNamed('PortfolioDeploymentDiagram')).length, 1);
  for (const name of ['MermaidDiagram', 'ECommerceDeploymentDiagram', 'SharedInfrastructureDeploymentDiagram']) {
    assert.equal(view.filter(componentNamed(name)).length, 0, name);
  }
  assert.equal(renderCarousel([]).elements.length, 0);
});

test('슬라이드를 바꾸면 이전 높이를 모든 슬라이드에 잡아 두고, 핀치 중 넘김은 받지 않는다', (t) => {
  const frames = withBrowser(t);
  const view = renderCarousel();
  const swiper = view.find(({ type }) => type === Swiper);
  const slides = DIAGRAMS.map(() => ({ style: {} }));
  const instance = fakeSwiper({ realIndex: 1, slides, wrapperEl: { getBoundingClientRect: () => ({ height: 321.2 }) } });
  swiper.props.onSwiper(instance);
  swiper.props.onSlideChange(instance);
  assert.deepEqual(slides.map(({ style }) => style.minHeight), ['322px', '322px', '322px', '322px']);
  // 그림이 준비됐다고 알리면(현재 슬라이드) 잡아 둔 높이를 지운다.
  view.find(componentNamed('PortfolioDeploymentDiagram')).props.onSettled();
  assert.deepEqual(slides.map(({ style }) => style.minHeight), ['322px', '322px', '322px', '322px'], '지난 슬라이드의 준비 알림은 무시한다');

  // 두 손가락이 닿으면 넘김을 잠그고, 그동안 생긴 slideChange는 받지 않는다.
  const fresh = renderCarousel();
  const locked = fakeSwiper({ realIndex: 2, slides: DIAGRAMS.map(() => ({ style: {} })), wrapperEl: { getBoundingClientRect: () => ({ height: 100 }) } });
  fresh.find(({ type }) => type === Swiper).props.onSwiper(locked);
  const frame = fresh.find(({ props }) => typeof props.onPointerDownCapture === 'function');
  const touch = (pointerId) => ({ pointerType: 'touch', pointerId, target: {} });
  frame.props.onPointerDownCapture(touch(1));
  frame.props.onPointerDownCapture(touch(2));
  assert.deepEqual([locked.allowTouchMove, locked.allowSlideNext, locked.allowSlidePrev], [false, false, false]);
  fresh.find(({ type }) => type === Swiper).props.onSlideChange(locked);
  assert.equal(locked.slides[0].style.minHeight, undefined);
  frame.props.onPointerUpCapture(touch(1));
  frame.props.onPointerCancelCapture(touch(2));
  frames.splice(0).forEach((callback) => callback());
  assert.deepEqual([locked.allowTouchMove, locked.allowSlideNext, locked.allowSlidePrev], [true, true, true]);
  assert.deepEqual(locked.calls, [['slideTo', 0, 0, false]]);
});

test('그림 높이는 고정하지 않고 세로 스크롤·핀치 확대는 브라우저에 맡긴다', () => {
  const swiper = renderCarousel().find(({ type }) => type === Swiper);
  assert.equal(swiper.props.touchStartPreventDefault, false);
  assert.match(css, /touch-action:\s*pan-y pinch-zoom/u);
  assert.match(css, /\.slide\s*\{[^}]*min-width:\s*0[^}]*max-width:\s*100%[^}]*overflow:\s*hidden[^}]*height:\s*auto/u);
  for (const selector of ['frame', 'swiper', 'slide', 'content']) {
    const rule = css.match(new RegExp(`\\.${selector}\\s*\\{([^}]+)\\}`, 'u'))?.[1];
    assert.ok(rule);
    assert.doesNotMatch(rule, /(?:^|[;{\s])(?:min-)?height:\s*\d+(?:px|vh|rem)/u);
  }
});

test('개발 환경은 배포 프로젝트 카드와 구분되는 별도 섹션으로 배포 구성보다 먼저 한 번만 둔다', async () => {
  const environment = await renderSitePage('features/architecture/ui/DevelopmentEnvironmentOverview.tsx');
  const section = environment.find(({ type }) => type === 'section');
  assert.equal(section.props.id, 'development-environment');
  assert.equal(section.props['aria-labelledby'], 'development-environment-title');
  assert.equal(environment.filter(componentNamed('DevelopmentEnvironmentDiagram')).length, 1);
  assert.equal(environment.filter(componentNamed('MermaidDiagram')).length, 0);
  assert.equal(environment.filter(componentNamed('DeploymentDiagramCarousel')).length, 0);
  assert.doesNotMatch(environment.html, /현재 연결됨|온라인|https?:\/\/|localhost|192\.168\./u);
  const page = await renderSitePage('app/about-me/architecture/page.tsx');
  const order = ['DevelopmentEnvironmentOverview', 'DeploymentOverview']
    .map((name) => page.elements.filter(componentNamed(name)));
  assert.deepEqual(order.map((list) => list.length), [1, 1]);
  assert.ok(page.elements.indexOf(order[0][0]) < page.elements.indexOf(order[1][0]));
});
