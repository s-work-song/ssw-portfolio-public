import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { aboutArchiveProjects, aboutDestinations, aboutProjects } from '../../../src/features/overview/data/about.ts';
import { openWeightExperiments } from '../../../src/features/experiments/data/openWeightExperiments.ts';
import { creditsWithoutTitleRepeat, imageWithoutRepeatedCaption, mergeModelCredits } from '../../../src/features/experiments/ui/experimentPresentation.ts';
import { agentExperiments } from '../../../src/features/experiments/data/agentExperiments.ts';
import { ACTION_LABELS, ACTION_ROUTES } from '../../../src/features/chat/constants.ts';
import { loadSiteModule, renderRecorded } from '../../support/recordedRender.mjs';
import { renderCarousel } from '../../components/media/mediaRender.mjs';

const React = createRequire(import.meta.url)('react');
const allProjects = [...aboutProjects, ...openWeightExperiments];
const componentNamed = (name) => ({ type }) => typeof type === 'function' && type.name === name;
/** 요소(기록된 것이든 React 요소든)의 자식 요소를 깊이 우선으로 훑는다. 컴포넌트 안쪽은 그리지 않는다. */
function* descendants(element) {
  for (const child of [element.props?.children].flat(Infinity)) {
    if (!child || typeof child !== 'object' || !('type' in child)) continue;
    yield child;
    yield* descendants(child);
  }
}
/** 그 자리에 표식만 남기는 이름 붙은 틀이다. 페이지 안 배치 순서를 실제 HTML에서 확인할 때 쓴다. */
const marker = (name) => ({ __esModule: true, default: Object.defineProperty(() => React.createElement('div', { 'data-stub': name }), 'name', { value: name }) });
let aboutPage;
/** 실제 소개 페이지를 그린다. 내용이 무거운 미리보기 넷은 표식으로 둔다(각자의 테스트가 본다). */
const renderAboutPage = () => {
  aboutPage ??= renderRecorded(loadSiteModule('app/about-me/page.tsx', { stubs: Object.fromEntries([
    ['features/research/ui/OptimizationPreview', 'OptimizationPreview'],
    ['features/architecture/ui/ArchitecturePreview', 'ArchitecturePreview'],
    ['features/ai-workflow/ui/AiWorkflowPreview', 'AiWorkflowPreview'],
    ['features/experiments/ui/AgentExperimentGallery', 'AgentExperimentGallery'],
  ].map(([path, name]) => [path, marker(name)])) }).default);
  return aboutPage;
};
const count = (html, text) => html.split(text).length - 1;

test('소개 카드의 이동 경로는 실제 페이지를 가리킨다', async () => {
  assert.ok(aboutDestinations.length > 0);
  for (const { href } of aboutDestinations) {
    await access(new URL(`../../../src/app${href}/page.tsx`, import.meta.url));
  }
});

test('프로젝트 id는 섹션을 옮겨도 중복되지 않는다', () => {
  assert.equal(new Set(allProjects.map(({ id }) => id)).size, allProjects.length);
});

test('프로젝트 갤러리 이미지는 실제 로컬 파일이고 대체 문구와 캡션을 갖는다', async () => {
  const images = allProjects.flatMap(({ gallery }) => gallery?.images ?? []);
  assert.ok(images.length > 0);
  for (const image of images) {
    assert.ok(image.alt && image.caption, image.src);
    const bytes = await readFile(new URL(`../../../public${image.src}`, import.meta.url));
    assert.ok(bytes.length > 0);
    if (/\.png$/u.test(image.src)) assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    if (/\.jpe?g$/u.test(image.src)) assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff');
  }
});

test('소개 페이지의 섹션 앵커는 한 번씩만 정해진 순서로 놓이고 마지막 안내는 이력서로 연결한다', () => {
  const { html } = renderAboutPage();
  const hero = html.indexOf('id="portfolio-overview"');
  const archive = html.indexOf('id="past-work-archive"');
  // 소개 → 목적지 카드 → 지난 작업 → 프로젝트 → 오픈웨이트 → 최적화·구성·실험 미리보기 순서다.
  for (const { href } of aboutDestinations) {
    const position = html.indexOf(`href="${href}"`, hero);
    assert.ok(hero >= 0 && position > hero && position < archive, href);
  }
  const anchors = ['id="past-work-archive"', 'id="featured-projects"', 'id="open-weight-experiments"',
    'data-stub="OptimizationPreview"', 'data-stub="ArchitecturePreview"', 'data-stub="AgentExperimentGallery"'];
  const positions = anchors.map((anchor) => html.indexOf(anchor));
  assert.ok(positions.every((position, index) => position > hero && (!index || position > positions[index - 1])), positions.join(','));
  for (const anchor of ['id="portfolio-overview"', ...anchors]) assert.equal(count(html, anchor), 1, anchor);
  // 마지막 링크는 이력서로 가는 다음 단계 안내다.
  const hrefs = [...html.matchAll(/href="([^"]*)"/gu)].map(([, href]) => href);
  assert.equal(hrefs.at(-1), '/about-me/resume');
  assert.ok(html.lastIndexOf('href="/about-me/resume"') > positions.at(-1));
});

test('동일 모델의 여러 역할은 하나로 합치고 경유 도구와 원본 데이터는 보존한다', () => {
  const credits = [
    { purpose: '프롬프트', models: ['Model A'] },
    { purpose: '이미지', models: ['Model B'] },
    { purpose: '모델링', models: ['Model A'] },
  ];
  const before = structuredClone(credits);
  assert.deepEqual(mergeModelCredits(credits), [
    { purpose: '프롬프트 · 모델링', models: ['Model A'], via: undefined },
    { purpose: '이미지', models: ['Model B'], via: undefined },
  ]);
  assert.deepEqual(credits, before);
  assert.equal(mergeModelCredits([{ models: ['Model'], via: 'A' }, { models: ['Model'], via: 'B' }]).length, 2);
});

test('사진 헤더와 정확히 같은 캡션만 생략하고 슬라이드별 모델·파일은 보존한다', () => {
  const credits = [{ purpose: '가전', models: ['Model A'] }];
  const image = { src: '/a.webp', alt: '믹서', title: '믹서', caption: '믹서 · Model A', modelCreditPurpose: '가전' };
  const result = imageWithoutRepeatedCaption(image, credits);
  assert.equal(result.caption, undefined);
  assert.equal(result.title, image.title);
  assert.equal(result.src, image.src);
  assert.equal(result.modelCreditPurpose, image.modelCreditPurpose);
  const distinct = { ...image, caption: '재질과 조명을 비교한 렌더' };
  assert.equal(imageWithoutRepeatedCaption(distinct, credits), distinct);
});

test('제목에 포함된 제작 모델만 중복 생략하고 역할이나 경유 도구가 있으면 유지한다', () => {
  assert.deepEqual(creditsWithoutTitleRepeat('모션그래픽 · Opus 5.5', [{ models: ['Opus 5.5'] }]), []);
  assert.deepEqual(creditsWithoutTitleRepeat('모션 도감', [{ models: ['Opus 5.5'] }]), [{ models: ['Opus 5.5'] }]);
  assert.equal(creditsWithoutTitleRepeat('모션그래픽 · Opus 5.5', [{ models: ['Opus 5.5'], purpose: '코드' }]).length, 1);
});

const GAME_CATEGORY = agentExperiments.find(({ id }) => id === 'oscillo-rhythm-game').category;
const CREDITS = [{ purpose: '가전', models: ['Model A'] }];
/** 헤더와 같은 캡션(숨김 대상)을 첫 사진으로 둔 실험과, 다른 캡션의 실험이다. */
const CAPTION_EXPERIMENTS = [
  { id: 'caption-a', category: GAME_CATEGORY, title: '첫 실험', description: '설명', focus: ['초점'], demoUrl: 'https://samples.example.com/a/',
    modelCredits: CREDITS, images: [
      { src: '/images/test/a-1.webp', alt: '믹서', title: '믹서', caption: '믹서 · Model A', modelCreditPurpose: '가전' },
      { src: '/images/test/a-2.webp', alt: '오븐', caption: '재질과 조명을 비교한 렌더' },
    ] },
  { id: 'caption-b', category: GAME_CATEGORY, title: '둘째 실험', description: '설명', focus: [],
    images: [{ src: '/images/test/b-1.webp', alt: '화면', caption: '실행 화면 설명' }] },
];
/** 실험 목록만 주어진 것으로 바꾼 실제 AgentExperimentGallery를 그린다. */
const renderGallery = (experiments) => renderRecorded(loadSiteModule('features/experiments/ui/AgentExperimentGallery.tsx', {
  stubs: { 'features/experiments/data/agentExperiments': { agentExperiments: experiments, agentExperimentDrafts: [] } },
}).default);

test('실험 제목·모델의 하단 중복 표시를 없애도 분류·작품·직접 실행은 보존한다', () => {
  const view = renderGallery(CAPTION_EXPERIMENTS);
  const [active, other] = CAPTION_EXPERIMENTS;
  // 작품 제목은 이동·핑용 상단 헤더에만 한 번 나온다.
  assert.equal(view.filter(({ type, props }) => type === 'h4' && props.children === active.title).length, 1);
  const heading = view.find(({ type, props }) => type === 'header' && props['data-agent-experiment-heading'] === 'true');
  assert.ok([...descendants(heading)].some(({ type, props }) => type === 'h4' && props.children === active.title));
  // 하단 설명 칸에는 제목이나 모델 목록을 다시 두지 않는다.
  const caption = view.find(({ type, props }) => type === 'div' && props.className === 'caption');
  assert.ok(caption);
  assert.deepEqual([...descendants(caption)].filter(({ type }) => type === 'h4' || type === 'dl'), []);

  // 실험 바로 선택 단추는 같은 분류의 작품 이름을 보이고, 키보드로 다음 단추에 초점을 옮긴다.
  const items = view.filter(({ type, props }) => type === 'button' && 'aria-pressed' in props && props['aria-controls'] === 'agent-experiment-stage');
  assert.deepEqual(items.map((item) => [...descendants(item)].find(({ type }) => type === 'strong')?.props.children), [active.title, other.title]);
  const focused = [];
  items.forEach(({ props }, index) => props.ref({ focus: (options) => focused.push([index, options]) }));
  let prevented = false;
  items[0].props.onKeyDown({ key: 'ArrowRight', preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(focused, [[1, { preventScroll: true }]]);

  // 직접 실행은 새 탭 외부 링크로 둔다.
  const demo = view.find(({ type, props }) => type === 'a' && props.href === active.demoUrl);
  assert.equal(demo.props.target, '_blank');
  assert.equal(demo.props.rel, 'noopener noreferrer');

  // 사진 캡션이 헤더와 같을 때만 사진 칸의 캡션을 숨긴다.
  const carouselOf = (experiment, rendered) => rendered.find((element) => componentNamed('ProjectMediaCarousel')(element)
    && element.props.gallery.images === experiment.images);
  const shown = carouselOf(active, view);
  assert.ok(shown.props.gallery.placeholder);
  assert.equal(imageWithoutRepeatedCaption(active.images[0], CREDITS).caption, undefined);
  assert.equal(shown.props.hideInlineCaption, true);
  const distinct = renderGallery([other]);
  assert.notEqual(imageWithoutRepeatedCaption(other.images[0], undefined).caption, undefined);
  assert.equal(carouselOf(other, distinct).props.hideInlineCaption, false);
});

test('사진 칸의 캡션만 숨기고 확대 보기에는 원본 캡션(없으면 대체 문구)을 유지한다', () => {
  const images = [{ src: '/images/test/one.webp', alt: '대체 문구', caption: '원본 캡션' }, { src: '/images/test/two.webp', alt: '둘째' }];
  const render = (props, options) => renderCarousel({ gallery: { images, placeholder: '' }, projectTitle: '작품', ...props }, options);
  const captionCount = (view, text) => view.filter(({ type, props }) => type === 'p' && props.children === text).length;
  assert.equal(captionCount(render({}), '원본 캡션'), 1, '기본값은 사진 칸에 캡션을 보인다');
  assert.equal(captionCount(render({ hideInlineCaption: true }), '원본 캡션'), 0);
  assert.equal(captionCount(render({ hideInlineCaption: true }, { opened: true }), '원본 캡션'), 1);
  const noCaption = renderCarousel({ gallery: { images: [images[1]], placeholder: '' }, projectTitle: '작품' }, { opened: true });
  assert.equal(captionCount(noCaption, images[1].alt), 1);
});

const FULL_CARD = {
  id: 'card-full', title: '카드', category: '분류', desc: '본문 설명', status: '공개 상태', statusTone: 'warning',
  gallery: { images: [{ src: '/images/test/card.webp', alt: '사진' }], placeholder: '' },
  links: [{ label: '저장소', href: 'https://example.com/repo', kind: 'repository' }, { label: '연구', href: '/about-me/research#sample', kind: 'research' }],
  learningContext: { title: '학습 배경', paragraphs: ['첫 문단', '둘째 문단'], relatedLog: { slug: 'sample-log', label: '관련 기록' } },
  experiment: { title: '실험', before: '전', after: '후', result: '결과', scope: '범위', retained: '유지', observation: '관찰' },
};
const PLAIN_CARD = { id: 'card-plain', title: '평범한 카드', category: '분류', desc: '둘째 설명', status: '준비 상태' };
const renderCards = (projects) => renderRecorded(loadSiteModule('features/projects/ui/ProjectCardGrid.tsx').default, { projects });
/** 그려진 HTML에서 학습 배경 칸만 잘라 낸다. */
const learningHtml = (html) => {
  const start = html.indexOf('class="learningContext"');
  return html.slice(start, html.indexOf('</section>', start));
};

test('오픈웨이트 실험은 독립 데이터로 이동하고 공통 카드 렌더러로 한 번씩 표시한다', () => {
  const page = renderAboutPage();
  const grids = page.filter(componentNamed('ProjectCardGrid'));
  assert.deepEqual(grids.map(({ props }) => props.projects.map(({ id }) => id)),
    [aboutProjects.map(({ id }) => id), openWeightExperiments.map(({ id }) => id)]);
  for (const { id } of [...aboutArchiveProjects, ...allProjects]) assert.equal(count(page.html, `id="${id}"`), 1, id);

  const cards = renderCards([FULL_CARD, PLAIN_CARD]);
  assert.deepEqual(cards.filter(({ type }) => type === 'article').map(({ props }) => props.id), [FULL_CARD.id, PLAIN_CARD.id]);
  const carousels = cards.filter(componentNamed('ProjectMediaCarousel'));
  assert.deepEqual(carousels.map(({ props }) => [props.gallery, props.projectTitle]), [[FULL_CARD.gallery, FULL_CARD.title]]);
  // 외부 링크는 새 탭으로, 연구 링크는 같은 탭의 연구 위치로 간다.
  const external = cards.find(({ type, props }) => type === 'a' && props.href === FULL_CARD.links[0].href);
  assert.equal(external.props.target, '_blank');
  assert.equal(external.props.rel, 'noopener noreferrer');
  assert.equal(cards.find(componentNamed('ResearchLink')).props.href, FULL_CARD.links[1].href);
  assert.match(cards.html, /href="\/about-me\/research#sample"/u);
  assert.doesNotMatch(cards.html, /href="\/about-me\/research#sample"[^>]*target=/u);
  // 경고 상태는 보통 상태와 다른 모양으로 그린다.
  const statusStyle = (status) => cards.find(({ type, props }) => type === 'span' && props.children === status).props.style;
  assert.notDeepEqual(statusStyle(FULL_CARD.status), statusStyle(PLAIN_CARD.status));
});

test('갤러리가 없는 프로젝트 카드는 빈 사진 영역을 만들지 않는다', () => {
  const cards = renderCards([PLAIN_CARD]);
  assert.equal(cards.filter(componentNamed('ProjectMediaCarousel')).length, 0);
  assert.equal(cards.filter(({ type }) => type === 'img').length, 0);
});

test('학습 배경과 실험 방식은 본문과 실험 예시 사이의 독립 카드로 표시한다', () => {
  const { html, find } = renderCards([FULL_CARD]);
  const desc = html.indexOf(FULL_CARD.desc);
  const learning = html.indexOf('class="learningContext"');
  const experiment = html.indexOf('class="experiment"');
  assert.ok(desc >= 0 && desc < learning && learning < experiment);
  const section = find(({ type, props }) => type === 'section' && props.className === 'learningContext');
  const heading = [...descendants(section)].find(({ type }) => type === 'h5');
  assert.equal(section.props['aria-labelledby'], heading.props.id);
  assert.equal(heading.props.children, FULL_CARD.learningContext.title);
  for (const paragraph of FULL_CARD.learningContext.paragraphs) assert.ok(learningHtml(html).includes(`<p>${paragraph}</p>`), paragraph);
  assert.equal(count(renderCards([PLAIN_CARD]).html, 'class="learningContext"'), 0);
});

test('미세조정 학습 배경 카드는 같은 탭에서 학습 관점 기록으로 연결한다', () => {
  const { html, find } = renderCards([FULL_CARD]);
  const section = find(({ type, props }) => type === 'section' && props.className === 'learningContext');
  const inside = [...descendants(section)];
  const link = inside.find(componentNamed('LogReadingLink'));
  assert.equal(link.props.slug, FULL_CARD.learningContext.relatedLog.slug);
  assert.ok([...descendants(link)].some(({ type, props }) => type === 'span' && props['aria-hidden'] === 'true'));
  // 기록 링크 말고는 다른 링크를 두지 않고, 그려진 링크도 새 탭·외부 주소가 아니다.
  assert.deepEqual(inside.filter((element) => element.type === 'a' || componentNamed('ResearchLink')(element)), []);
  const rendered = learningHtml(html);
  assert.match(rendered, /<a [^>]*href="[^"]*sample-log[^"]*"/u);
  assert.doesNotMatch(rendered, /target=|https?:\/\//u);
  const withoutLog = renderCards([{ ...FULL_CARD, learningContext: { ...FULL_CARD.learningContext, relatedLog: undefined } }]);
  assert.equal(withoutLog.filter(componentNamed('LogReadingLink')).length, 0);
});

test('미세조정 카드 렌더러에는 학습 데이터 예시를 두지 않는다', async () => {
  for (const project of openWeightExperiments) {
    assert.deepEqual(Object.keys(project).filter((key) => /training|transcript/iu.test(key)), [], project.id);
  }
  const cards = renderCards(openWeightExperiments);
  assert.equal(cards.filter(({ type }) => type === 'pre' || type === 'code').length, 0);
  const css = await readFile(new URL('../../../src/features/projects/ui/ProjectCardGrid.module.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /.training/u);
});

test('소개 오픈웨이트 모델 실험 섹션은 같은 이름의 연구 탭을 상세로 연결한다', () => {
  const { html } = renderAboutPage();
  const footer = renderRecorded(loadSiteModule('features/experiments/ui/OpenWeightDetailFooter.tsx').default);
  assert.equal(footer.find(componentNamed('ResearchLink')).props.href, ACTION_ROUTES.research_open_weight);
  // 섹션 제목 → 오픈웨이트 카드 → 상세 링크 순서로, 다음 섹션보다 앞에 둔다.
  const section = html.indexOf('id="open-weight-experiments"');
  const lastCard = Math.max(...openWeightExperiments.map(({ id }) => html.indexOf(`id="${id}"`)));
  const detail = html.indexOf(`href="${ACTION_ROUTES.research_open_weight}"`, lastCard);
  assert.ok(section >= 0 && section < lastCard && lastCard < detail && detail < html.indexOf('data-stub="OptimizationPreview"'));
  assert.equal(ACTION_ROUTES.research_open_weight, '/about-me/research#research-chatbot-architecture');
  // 소개 섹션과 상세 탭의 이동 문구가 겹치지 않아야 채팅 버튼에서 둘을 구분한다.
  assert.notEqual(ACTION_LABELS.research_open_weight, ACTION_LABELS.open_weight_experiments);
});
