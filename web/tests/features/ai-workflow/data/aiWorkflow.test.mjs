// 실제 클라이언트 렌더 틀은 전역 window·document를 깔므로 다른 모듈보다 먼저 불러온다.
import { act, browserDocument, browserWindow, FakeNode, mountClient, waitInAct } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import sharp from 'sharp';
import { aiWorkflowExamples, aiWorkflowLearning, aiWorkflowStories, aiWorkflowStages, aiWorkflowTools, aiWorkflowCliTools, aiWorkflowOrchestrationConnections, aiWorkflowToolGroups } from '../../../../src/features/ai-workflow/data/aiWorkflow.ts';
import { aboutTabPathFromPath } from '../../../../src/features/chat/navigation.ts';
import { workflowStageFromHash, workflowStageIndexFromHash, workflowStageIndexForKey } from '../../../../src/features/ai-workflow/navigation/workflowStageNavigation.ts';
import { scrollToWorkflowStageNav } from '../../../../src/features/ai-workflow/navigation/workflowStageScroll.ts';
import { mediaSwiperSpeed } from '../../../../src/components/media/mediaSwiperPolicy.ts';
import { loadSiteModule, nextStubs, renderRecorded, Swiper, SwiperSlide } from '../../../support/recordedRender.mjs';
import { renderCarousel } from '../../../components/media/mediaRender.mjs';

const React = createRequire(import.meta.url)('react');
const componentNamed = (name) => ({ type }) => typeof type === 'function' && type.name === name;
/** next/link·next/image 틀이다. 이 틀이 그리는 a·img는 기록되지 않으므로 틀 요소의 값을 본다. */
const NextLink = nextStubs['next/link'].default;
const NextImage = nextStubs['next/image'].default;
/** 요소(기록된 것이든 React 요소든)의 자식 요소를 깊이 우선으로 훑는다. 컴포넌트 안쪽은 그리지 않는다. */
function* descendants(element) {
  for (const child of [element.props?.children].flat(Infinity)) {
    if (!child || typeof child !== 'object' || !('type' in child)) continue;
    yield child;
    yield* descendants(child);
  }
}
/** 받은 값만 남기고 그 자리에 표식(data-stub·data-id)을 그리는 이름 붙은 틀이다. 실제 HTML에서 배치 순서를 본다. */
const markerComponent = (name) => Object.defineProperty((props) => React.createElement('div', { 'data-stub': name, 'data-id': props.id }), 'name', { value: name });
const marker = (name) => ({ __esModule: true, default: markerComponent(name) });
const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#x27;');
const stageOf = (id) => aiWorkflowStages.find((stage) => stage.id === id);
const withBasePath = (t, basePath) => {
  const previous = process.env.NEXT_PUBLIC_BASE_PATH;
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_BASE_PATH;
    else process.env.NEXT_PUBLIC_BASE_PATH = previous;
  });
  process.env.NEXT_PUBLIC_BASE_PATH = basePath;
};
/** 테스트 동안만 객체의 속성을 바꾼다. */
const patch = (t, target, values) => {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, Object.getOwnPropertyDescriptor(target, key)]));
  t.after(() => {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(target, key, descriptor);
      else delete target[key];
    }
  });
  Object.assign(target, values);
};

/** 단계 본문의 하위 부품은 표식으로 두고 어떤 부품을 어떤 값으로 어디에 놓는지만 본다. */
const STAGE_PARTS = {
  'features/ai-workflow/ui/WorkflowExample': marker('WorkflowExample'),
  'features/ai-workflow/ui/WorkflowStory': marker('WorkflowStory'),
  'features/ai-workflow/ui/WorkflowTools': marker('WorkflowTools'),
  'features/ai-workflow/ui/WorkflowOrchestrationFlow': {
    WorkflowOrchestrationFlow: markerComponent('WorkflowOrchestrationFlow'),
    WorkflowOrchestrationReview: markerComponent('WorkflowOrchestrationReview'),
  },
};
let stageContent;
const renderStage = (stage) => {
  stageContent ??= loadSiteModule('features/ai-workflow/ui/WorkflowStageContent.tsx', { stubs: STAGE_PARTS }).default;
  return renderRecorded(stageContent, { stage });
};
const orchestrationModule = () => loadSiteModule('features/ai-workflow/ui/WorkflowOrchestrationFlow.tsx');
const renderFlow = () => renderRecorded(orchestrationModule().WorkflowOrchestrationFlow, { stage: stageOf('orchestration') });
const renderExample = (stageId, example) => renderRecorded(loadSiteModule('features/ai-workflow/ui/WorkflowExample.tsx', {
  stubs: { 'features/ai-workflow/ui/WorkflowCaptureGallery': marker('WorkflowCaptureGallery') },
}).default, { stageId, example });
const PAGE_MARKERS = Object.fromEntries([
  ['features/research/ui/OptimizationPreview', 'OptimizationPreview'],
  ['features/architecture/ui/ArchitecturePreview', 'ArchitecturePreview'],
  ['features/experiments/ui/AgentExperimentGallery', 'AgentExperimentGallery'],
].map(([path, name]) => [path, marker(name)]));
let aboutPage;
/** 실제 소개 페이지를 그린다. 이 파일과 상관없는 무거운 미리보기는 표식으로 둔다. */
const renderAboutPage = () => {
  aboutPage ??= renderRecorded(loadSiteModule('app/about-me/page.tsx', { stubs: PAGE_MARKERS }).default);
  return aboutPage;
};
let workflowPage;
/** 실제 AI·SI 활용 단계 페이지를 그린다. */
const renderWorkflowPage = () => {
  workflowPage ??= renderRecorded(loadSiteModule('app/about-me/ai-workflow/page.tsx').default);
  return workflowPage;
};
/** 단계 패널 자리에 표식을 둔 실제 WorkflowStageTabs를 그린다. */
const PANELS = aiWorkflowStages.map((stage) => React.createElement('p', { key: stage.id, 'data-panel': stage.id }, stage.id));
const tabsModules = new Map();
const renderTabs = (motion = 'off') => {
  if (!tabsModules.has(motion)) tabsModules.set(motion, loadSiteModule('features/ai-workflow/ui/WorkflowStageTabs.tsx', { motion }).default);
  return renderRecorded(tabsModules.get(motion), { panels: PANELS });
};

test('SI 활용 여섯 단계는 고유 앵커와 역할 설명을 갖는다', () => {
  assert.deepEqual(aiWorkflowStages.map(({ id }) => id), ['chat', 'read-only', 'implementation', 'tools', 'orchestration', 'multi-model']);
  assert.deepEqual(aiWorkflowStages.map(({ number }) => number), ['01', '02', '03', '04', '05', '06']);
  for (const stage of aiWorkflowStages) {
    for (const key of ['shortTitle', 'navDescription', 'title', 'description', 'aiRole', 'humanRole', 'change', 'captureNote']) {
      assert.ok(typeof stage[key] === 'string' && stage[key].trim(), `${stage.id}.${key}`);
    }
  }
});

test('05 단계는 구현·검수의 요청과 보고를 모두 조율 세션으로 연결하고 보고 뒤 다음 실행을 판단한다', () => {
  assert.deepEqual(aiWorkflowOrchestrationConnections.map(({ step, from, to }) => [step, from, to]), [
    [1, 'coordinator', 'implementer'], [2, 'implementer', 'coordinator'],
    [3, 'coordinator', 'reviewer'], [4, 'reviewer', 'coordinator'],
  ]);
  // 05 단계만 공용 역할 흐름 대신 조율 관계도와 사람의 검토 칸을 그린다.
  for (const stage of aiWorkflowStages) {
    const view = renderStage(stage);
    const flow = view.filter(componentNamed('WorkflowOrchestrationFlow'));
    const review = view.filter(componentNamed('WorkflowOrchestrationReview'));
    const commonFlow = view.filter(({ type, props }) => type === 'ol' && props.className === 'flow');
    if (stage.id === 'orchestration') {
      assert.equal(flow.length, 1);
      assert.equal(flow[0].props.stage, stage);
      assert.equal(review.length, 1);
      assert.equal(commonFlow.length, 0);
    } else {
      assert.deepEqual([flow.length, review.length, commonFlow.length], [0, 0, 1], stage.id);
    }
  }
  // 데스크톱 관계도: 구현·검수 칸마다 자기와 이어진 요청·보고만, 방향에 맞는 모양으로 그린다.
  const stage = stageOf('orchestration');
  const [, coordinator, implementer, reviewer] = stage.flowSteps;
  const names = { coordinator: coordinator.title, implementer: implementer.title, reviewer: reviewer.title };
  const view = renderFlow();
  const lists = view.filter(({ type, props }) => type === 'ol' && props.className === 'connections');
  assert.equal(lists.length, 2);
  const edges = lists.map((list) => [...descendants(list)].filter(({ type }) => type === 'li'));
  for (const [index, agent] of ['implementer', 'reviewer'].entries()) {
    const expected = aiWorkflowOrchestrationConnections.filter((edge) => edge.from === agent || edge.to === agent);
    assert.deepEqual(edges[index].map(({ key }) => String(key)), expected.map(({ step }) => String(step)), agent);
    edges[index].forEach(({ props }, edgeIndex) => {
      const edge = expected[edgeIndex];
      assert.equal(props.className, edge.from === 'coordinator' ? 'request' : 'report');
      assert.equal(props['aria-label'], `${edge.step}. ${names[edge.from]} → ${names[edge.to]}: ${edge.label}`);
    });
  }
});

test('05 모바일은 같은 요청·보고 데이터를 시간순 타임라인으로 읽고 데스크톱 관계도와 분리한다', async () => {
  const view = renderFlow();
  const coordinator = stageOf('orchestration').flowSteps[1];
  assert.equal(view.find(componentNamed('WorkflowOrchestrationTimeline')).props.coordinator, coordinator);
  // 타임라인은 같은 연결 데이터를 순서대로 다 쓰고, 마지막에 조율 판단 한 칸을 더한다.
  const steps = view.filter(({ type, props }) => type === 'li' && props.className === 'timelineStep');
  assert.equal(steps.length, aiWorkflowOrchestrationConnections.length + 1);
  assert.deepEqual(steps.slice(0, -1).map(({ key }) => String(key)), aiWorkflowOrchestrationConnections.map(({ step }) => String(step)));
  // 각 칸의 경로는 연결의 보낸 쪽 → 받은 쪽 역할이고, 같은 역할은 늘 같은 이름으로 쓴다.
  const routes = view.filter(({ type, props }) => type === 'span' && props.className === 'stepRoute').slice(0, aiWorkflowOrchestrationConnections.length);
  const roleNames = new Map();
  routes.forEach(({ props }, index) => {
    const [from, arrow, to] = props.children;
    assert.equal(arrow, ' → ');
    const edge = aiWorkflowOrchestrationConnections[index];
    for (const [role, name] of [[edge.from, from], [edge.to, to]]) {
      assert.equal(roleNames.get(role) ?? name, name, role);
      roleNames.set(role, name);
    }
  });
  assert.equal(new Set(roleNames.values()).size, 3);
  // 데스크톱 관계도와 모바일 타임라인은 각자의 칸으로 나뉘어 CSS가 하나만 보인다.
  assert.equal(view.filter(({ type, props }) => type === 'div' && props.className === 'desktopFlow').length, 1);
  assert.equal(view.filter(({ type, props }) => type === 'section' && props.className === 'mobileTimeline').length, 1);
  const css = await readFile(new URL('../../../../src/features/ai-workflow/ui/WorkflowOrchestrationFlow.module.css', import.meta.url), 'utf8');
  assert.match(css, /\.desktopFlow \{ display: contents; \}/);
  assert.match(css, /\.mobileTimeline \{ display: none; \}/);
  const mobile = css.slice(css.indexOf('@media (max-width: 760px)'));
  assert.match(mobile, /\.desktopFlow \{ display: none; \}/);
  assert.match(mobile, /\.mobileTimeline \{ display: grid;/);
  assert.match(mobile, /\.timelineStep:first-child \.timelineRail::after/);
});

test('05 모바일 타임라인은 조율 역할을 설명하는 카드 안에 있고 사람의 검토는 카드 밖에 둔다', () => {
  const view = renderFlow();
  const coordinator = stageOf('orchestration').flowSteps[1];
  const timeline = view.find(({ type, props }) => type === 'section' && props.className === 'mobileTimeline');
  const inside = [...descendants(timeline)];
  const heading = inside.find(({ type }) => type === 'h4');
  assert.equal(timeline.props['aria-labelledby'], heading.props.id);
  assert.equal(heading.props.children, coordinator.title);
  assert.ok(inside.some(({ type, props }) => type === 'p' && props.children === coordinator.detail));
  assert.ok(inside.some(({ props }) => props.className === 'timelineCycle'));
  assert.equal(inside.filter(({ props }) => props.className === 'humanNode').length, 0);
  // 사람의 목표·검토 칸은 관계도 바깥에 있다.
  assert.equal(view.filter(({ props }) => props.className === 'humanNode').length, 2);
});

test('실제 사례는 있는 단계에 연결하고 사용 환경만 남기며 모델 정보는 공개하지 않는다', () => {
  const stageIds = new Set(aiWorkflowStages.map(({ id }) => id));
  assert.ok(Object.keys(aiWorkflowExamples).every((id) => stageIds.has(id)));
  for (const example of Object.values(aiWorkflowExamples)) {
    assert.deepEqual(Object.keys(example.environment).sort(), ['project', 'tool']);
    assert.ok(example.summary && example.privacyNote);
    // 사이트 밖 주소는 externalLink(공개 페이지, https, sworkagency.com 아래)에만 둔다. 본문·캡처에는 주소를 넣지 않는다.
    const { externalLink, ...rest } = example;
    if (externalLink) {
      assert.ok(externalLink.label);
      assert.match(externalLink.href, /^https:\/\/([a-z0-9-]+\.)*sworkagency\.com\//u);
    }
    assert.doesNotMatch(JSON.stringify(rest), /[A-Z]:[\\/]|https?:\/\/|_si-adoption-levels-imgs/u);
    assert.doesNotMatch(JSON.stringify(example), /Gemini|GPT-\d|Extra High|사용 모델/u);
  }
  for (const id of ['chat', 'read-only', 'implementation']) assert.ok(aiWorkflowExamples[id].request);
});

test('공개 캡처는 실제 WebP 파일이고 필수 설명을 갖는다', async () => {
  const captures = ['chat', 'read-only', 'implementation'].flatMap((id) => aiWorkflowExamples[id].captures);
  for (const capture of captures) {
    assert.match(capture.src, /^\/images\/si-adoption\/[a-z/-]+[0-9a-z-]+\.webp$/);
    assert.ok(capture.alt && capture.caption && capture.title && capture.detail);
    const bytes = await readFile(new URL(`../../../../public${capture.src}`, import.meta.url));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  }
});

test('사례 렌더러는 도구 소개 뒤에 놓이고 관련 링크의 앵커가 소개 페이지에 있다', () => {
  const { html } = renderAboutPage();
  for (const example of Object.values(aiWorkflowExamples).filter(({ relatedLink }) => relatedLink)) {
    const url = new URL(example.relatedLink.href, 'https://site.test');
    assert.equal(aboutTabPathFromPath(url.pathname), '/about-me', example.relatedLink.href);
    assert.equal(html.split(`id="${url.hash.slice(1)}"`).length - 1, 1, example.relatedLink.href);
  }
  // 04 단계는 도구 소개 다음에 사례를 놓는다.
  const tools = renderStage(stageOf('tools')).html;
  assert.ok(tools.indexOf('data-stub="WorkflowTools"') >= 0);
  assert.ok(tools.indexOf('data-stub="WorkflowTools"') < tools.indexOf('data-stub="WorkflowExample"'));
  // 사례: 요청 글은 있을 때만, 사진 비율과 관련 링크는 데이터 그대로 쓴다.
  const example = { ...aiWorkflowExamples.tools, frameAspectRatio: '9 / 16' };
  const view = renderExample('tools', example);
  assert.equal(view.find(componentNamed('WorkflowCaptureGallery')).props.frameAspectRatio, '9 / 16');
  assert.ok(view.find(({ type, props }) => type === NextLink && props.href === example.relatedLink.href));
  const withRequest = renderExample('chat', aiWorkflowExamples.chat);
  assert.equal(withRequest.find(({ type }) => type === 'blockquote').props.children, aiWorkflowExamples.chat.request);
  assert.equal(renderExample('tools', { ...example, request: undefined }).filter(({ type }) => type === 'blockquote').length, 0);
});

test('FFmpeg 사례는 동적인 게임·앱 화면 검토로의 활용을 별도 카드로 설명한다', () => {
  const note = aiWorkflowExamples.tools.applicationNote;
  assert.ok(note?.title && note.description);
  const view = renderExample('tools', aiWorkflowExamples.tools);
  const aside = view.find(({ type, props }) => type === 'aside' && props.className === 'applicationNote');
  const heading = [...descendants(aside)].find(({ type }) => type === 'h5');
  assert.equal(aside.props['aria-labelledby'], heading.props.id);
  assert.equal(heading.props.id, 'example-tools-applications-title');
  assert.equal(heading.props.children, note.title);
  // 작업 흐름 목록 다음, 사진 갤러리 앞에 둔다.
  const { html } = view;
  assert.ok(html.indexOf('class="checkpoints"') < html.indexOf('class="applicationNote"'));
  assert.ok(html.indexOf('class="applicationNote"') < html.indexOf('data-stub="WorkflowCaptureGallery"'));
  assert.equal(renderExample('tools', { ...aiWorkflowExamples.tools, applicationNote: undefined }).filter(({ type }) => type === 'aside').length, 0);
});

test('FFmpeg 사례 사진은 로컬 WebP이고 메타데이터를 제외한다', async () => {
  for (const capture of aiWorkflowExamples.tools.captures) {
    assert.match(capture.src, /^\/images\/(?:si-adoption\/tools|archive\/android-ar-campfire)\/[a-z0-9-]+\.webp$/);
    assert.ok(capture.title && capture.detail && capture.alt && capture.caption);
    const bytes = await readFile(new URL(`../../../../public${capture.src}`, import.meta.url));
    const metadata = await sharp(bytes).metadata();
    assert.equal(metadata.format, 'webp');
    for (const key of ['exif', 'xmp', 'iptc']) assert.equal(metadata[key], undefined);
  }
});

test('02·03 단계에서 모델명이 표시된 다섯 캡처의 해당 영역은 불투명 단색으로 가려져 있다', async () => {
  const regions = [
    ['read-only/01-codebase-scan.webp', 1588, 1280, 196, 42, 38],
    ['implementation/01-implementation-request.webp', 1885, 1452, 215, 40, 43],
    ['implementation/02-code-review-request.webp', 2605, 1452, 220, 40, 43],
    ['implementation/04-screen-annotation.webp', 2605, 1452, 220, 40, 43],
    ['implementation/05-layout-result.webp', 2605, 1452, 220, 40, 43],
  ];
  for (const [file, left, top, width, height, color] of regions) {
    const bytes = await readFile(new URL(`../../../../public/images/si-adoption/${file}`, import.meta.url));
    const pixels = await sharp(bytes).extract({ left, top, width, height }).removeAlpha().raw().toBuffer();
    assert.ok(pixels.every((value) => value === color), file);
  }
});

test('05 단계는 본문·이미지·후속 설명을 스크롤 순서로 배치하고 사진 슬라이더를 쓰지 않는다', (t) => {
  const story = aiWorkflowStories.orchestration;
  assert.doesNotMatch(JSON.stringify(story), /[A-Z]:[\\/]|https?:\/\/|_si-adoption-levels-imgs|Fable|사용 모델|\.md\b|\.sh\b|@[a-z0-9.-]+\.[a-z]+/u);
  for (const stage of aiWorkflowStages) {
    const stories = renderStage(stage).filter(componentNamed('WorkflowStory'));
    assert.deepEqual(stories.map(({ props }) => [props.stageId, props.story]), aiWorkflowStories[stage.id] ? [[stage.id, aiWorkflowStories[stage.id]]] : [], stage.id);
  }
  // 이야기는 절마다 문단 다음에 사진을 두고, 슬라이더·갤러리·새 탭 링크를 쓰지 않는다.
  const view = renderRecorded(loadSiteModule('features/ai-workflow/ui/WorkflowStory.tsx').default, { stageId: 'orchestration', story });
  for (const section of story.sections) {
    const start = view.html.indexOf(`id="story-orchestration-${section.id}"`);
    const capture = view.html.indexOf('class="inlineCapture"', start);
    for (const paragraph of section.paragraphs) {
      const position = view.html.indexOf(escapeHtml(paragraph), start);
      assert.ok(position > start && (!section.capture || position < capture), paragraph);
    }
  }
  for (const name of ['Swiper', 'SwiperSlide', 'ProjectMediaCarousel', 'WorkflowCaptureGallery']) {
    assert.equal(view.filter(componentNamed(name)).length, 0, name);
  }
  assert.doesNotMatch(view.html, /aria-roledescription="carousel"|target="_blank"/u);

  // 사진은 원본 크기를 알려 주고, 누르면 확대 보기를 공통 대화창으로 연다.
  withBasePath(t, '/base-test');
  const capture = story.sections.find((section) => section.capture).capture;
  const captureEntry = 'features/ai-workflow/ui/WorkflowInlineCapture.tsx';
  const closed = renderRecorded(loadSiteModule(captureEntry).default, { id: 'capture-sample', capture });
  const image = closed.find(({ type }) => type === NextImage);
  assert.deepEqual([image.props.src, image.props.width, image.props.height], [`/base-test${capture.src}`, capture.width, capture.height]);
  assert.equal(closed.filter(componentNamed('MediaDialog')).length, 0);
  const openedReact = { ...React, useState: (value) => React.useState(value === false ? true : value) };
  const opened = renderRecorded(loadSiteModule(captureEntry, { react: openedReact }).default, { id: 'capture-sample', capture });
  const dialog = opened.find(componentNamed('MediaDialog'));
  assert.equal(dialog.props.open, true);
  assert.equal(opened.find(componentNamed('ZoomableImage')).props.src, `/base-test${capture.src}`);
  assert.ok(opened.find(({ type, props }) => type === 'button' && props.ref === dialog.props.initialFocusRef && !props['aria-haspopup']));
  // 닫으면 사진 단추로 돌아가고, 사진을 끈 직후의 바깥 누름은 닫기로 받지 않는다.
  const trigger = opened.find(({ type, props }) => type === 'button' && props['aria-haspopup'] === 'dialog');
  trigger.props.ref.current = { focus() {} };
  assert.equal(dialog.props.returnFocus(), trigger.props.ref.current);
  assert.equal(dialog.props.canCloseFromOutside(), true);
  opened.find(componentNamed('ZoomableImage')).props.onDragEnd();
  assert.equal(dialog.props.canCloseFromOutside(), false);
});

test('05 사전 통보 캡처는 세션 메시지와 수신 측 판단을 보존하고 권한 식별자·경로만 불투명하게 가린다', async () => {
  const capture = aiWorkflowStories.orchestration.sections[1].capture;
  const bytes = await readFile(new URL(`../../../../public${capture.src}`, import.meta.url));
  const metadata = await sharp(bytes).metadata();
  assert.equal(metadata.format, 'webp');
  assert.equal(metadata.width, capture.width);
  assert.equal(metadata.height, capture.height);
  for (const key of ['exif', 'xmp', 'iptc']) assert.equal(metadata[key], undefined);
  for (const [left, top, width, height] of [[759, 75, 101, 25], [530, 98, 198, 26]]) {
    const pixels = await sharp(bytes).extract({ left, top, width, height }).removeAlpha().raw().toBuffer();
    assert.ok(pixels.every((value) => value === 36), `${left},${top}`);
  }
});

test('05 공개 캡처는 원본 해상도의 검토된 불투명 가림 사본이며 메타데이터를 제외한다', async () => {
  const capture = aiWorkflowStories.orchestration.sections[0].capture;
  const bytes = await readFile(new URL(`../../../../public${capture.src}`, import.meta.url));
  const metadata = await sharp(bytes).metadata();
  assert.equal(metadata.format, 'webp');
  assert.equal(metadata.width, capture.width);
  assert.equal(metadata.height, capture.height);
  for (const key of ['exif', 'xmp', 'iptc']) assert.equal(metadata[key], undefined);
  const regions = [
    [1, 258, 473, 323, 17], [1, 659, 473, 830, 17],
    [720, 30, 965, 150, 32], [725, 437, 465, 31, 36],
    [855, 551, 159, 31, 36], [1099, 551, 214, 31, 36], [1328, 551, 168, 31, 36],
    [725, 643, 812, 32, 36], [762, 841, 895, 31, 36], [762, 869, 179, 31, 36],
    [850, 895, 235, 31, 36], [720, 1026, 965, 47, 36],
    [1744, 143, 316, 102, 32], [1760, 497, 288, 38, 32], [1740, 599, 320, 101, 32],
    [2191, 1060, 507, 150, 32], [2195, 1418, 560, 71, 32], [1460, 1440, 221, 49, 32],
  ];
  for (const [left, top, width, height, color] of regions) {
    const pixels = await sharp(bytes).extract({ left, top, width, height }).removeAlpha().raw().toBuffer();
    assert.ok(pixels.every((value) => value === color), `${left},${top}`);
  }
});

test('04 단계의 도구 카드는 id가 겹치지 않고 로컬 아이콘은 스크립트 없는 파일이다', async (t) => {
  const allTools = [...aiWorkflowTools, ...aiWorkflowCliTools];
  assert.equal(new Set(allTools.map(({ id }) => id)).size, allTools.length);
  for (const tool of allTools) {
    assert.ok(tool.detail);
    assert.deepEqual(Object.keys(tool).sort(), ['detail', 'icon', 'id', 'name']);
    assert.match(tool.icon, /^\/icons\/workflow-tools\/[a-z-]+\.(?:svg|webp)$/);
    if (tool.icon.endsWith('.webp')) {
      const bytes = await readFile(new URL(`../../../../public${tool.icon}`, import.meta.url));
      assert.equal((await sharp(bytes).metadata()).format, 'webp');
      continue;
    }
    const svg = await readFile(new URL(`../../../../public${tool.icon}`, import.meta.url), 'utf8');
    assert.match(svg, /<svg\b[^>]*viewBox=/);
    assert.doesNotMatch(svg, /<script|<foreignObject|<image\b/);
    assert.doesNotMatch(svg, /(?:href|src)="(?!#)/);
  }
  for (const stage of aiWorkflowStages) {
    assert.equal(renderStage(stage).filter(componentNamed('WorkflowTools')).length, stage.id === 'tools' ? 1 : 0, stage.id);
  }
  // 도구 카드는 묶음별로 아이콘(장식)·이름·설명만 보이는 정적 목록이다.
  withBasePath(t, '/base-test');
  const view = renderRecorded(loadSiteModule('features/ai-workflow/ui/WorkflowTools.tsx').default);
  const lists = view.filter(({ type, props }) => type === 'ul' && 'data-group' in props);
  assert.deepEqual(lists.map(({ props }) => props['data-group']), aiWorkflowToolGroups.map(({ id }) => id));
  lists.forEach((list, index) => {
    const cards = [...descendants(list)].filter(({ type, props }) => type === 'li' && props.className === 'toolCard');
    assert.deepEqual(cards.map(({ key }) => key), aiWorkflowToolGroups[index].tools.map(({ id }) => id));
  });
  const icons = view.filter(({ type }) => type === NextImage);
  assert.deepEqual(icons.map(({ props }) => [props.src, props.alt]), aiWorkflowToolGroups.flatMap(({ tools }) => tools).map(({ icon }) => [`/base-test${icon}`, '']));
  for (const type of ['button', 'a', 'code', NextLink]) assert.equal(view.filter((element) => element.type === type).length, 0, String(type));
  assert.equal(view.filter(componentNamed('WorkflowCaptureGallery')).length, 0);
  const notice = await readFile(new URL('../../../../public/icons/workflow-tools/NOTICE.txt', import.meta.url), 'utf8');
  assert.match(notice, /Simple Icons/);
  assert.match(notice, /GitHub: https:\/\/github\.com\/logos/);
  assert.match(notice, /Git logo by Jason Long, CC BY 3\.0/);
  assert.match(notice, /Android robot.*adb CLI/s);
  assert.match(notice, /work created and shared by Google.*Creative Commons 3\.0 Attribution License/);
  assert.match(notice, /Podman: https:\/\/podman\.io/);
  assert.match(notice, /Podman color symbol: unmodified WebP used by the official Podman website navbar/);
  assert.match(notice, /913ceb777a00360fbbe0f697bc36f54781ca3b1b\/static\/logos\/optimized\/podman-3-logo-266w-253h\.webp/);
  const podmanLicense = await readFile(new URL('../../../../public/icons/workflow-tools/LICENSE-podman.txt', import.meta.url), 'utf8');
  assert.match(podmanLicense, /Apache License.*Version 2\.0/s);
  assert.match(notice, /MIT License.*OpenPencil contributors/s);
});

test('CLI 카드 그룹의 생략 표시는 동작 없는 안내로 둔다', () => {
  const view = renderRecorded(loadSiteModule('features/ai-workflow/ui/WorkflowTools.tsx').default);
  const more = view.filter(({ type, props }) => type === 'li' && props.className === 'toolMore');
  assert.equal(more.length, 1);
  const cli = view.find(({ type, props }) => type === 'ul' && props['data-group'] === 'cli');
  assert.ok([...descendants(cli)].some(({ props }) => props.className === 'toolMore'));
  // 한 줄 일곱 칸 중 남은 칸을 채우되 적어도 한 칸은 차지한다.
  assert.equal(more[0].props.style['--tool-more-span'], Math.max(1, 7 - aiWorkflowCliTools.length));
  const label = [...descendants(more[0])].find(({ props }) => props.role === 'img');
  assert.ok(label.props['aria-label']);
  assert.equal([...descendants(more[0])].filter(({ props }) => typeof props.onClick === 'function').length, 0);
});

test('단계 탭은 기존 직접 링크·챗봇 헤더·사례 앵커를 올바른 패널로 연결한다', () => {
  aiWorkflowStages.forEach((stage, index) => {
    for (const hash of [`#workflow-${stage.id}`, `#workflow-header-${stage.id}`, `#example-${stage.id}`]) {
      assert.equal(workflowStageFromHash(hash), stage.id);
      assert.equal(workflowStageIndexFromHash(hash), index);
    }
  });
  assert.equal(workflowStageFromHash('#workflow-tools-gallery-title'), 'tools');
  for (const hash of ['', '#ai-workflow-intro', '#workflow-tools-extra', '#workflow-header-unknown', '#%']) {
    assert.equal(workflowStageFromHash(hash), 'chat');
  }
  const last = aiWorkflowStages.length - 1;
  assert.equal(workflowStageIndexForKey('ArrowRight', last), 0);
  assert.equal(workflowStageIndexForKey('ArrowLeft', 0), last);
  assert.equal(workflowStageIndexForKey('Home', 3), 0);
  assert.equal(workflowStageIndexForKey('End', 1), last);
  for (const key of ['Tab', 'Enter', ' ', 'ArrowDown']) assert.equal(workflowStageIndexForKey(key, 1), null);
});

test('상하단 단계 선택은 기존 카드형 버튼을 공유하고 본문은 퇴장·입장 슬라이드와 독립 갤러리를 유지한다', (t) => {
  // 페이지는 단계마다 본문 패널을 만들어 탭에 넘기고, 단계 선택 막대는 탭이 위아래 두 번만 그린다.
  const page = renderWorkflowPage();
  const tabs = page.filter(componentNamed('WorkflowStageTabs'));
  assert.equal(tabs.length, 1);
  assert.deepEqual(tabs[0].props.panels.map(({ type, props }) => [type.name, props.stage.id]), aiWorkflowStages.map(({ id }) => ['WorkflowStageContent', id]));
  assert.equal(page.filter(componentNamed('WorkflowStageNav')).length, 2);

  // 본문 Swiper: 손으로 넘기지 않고 사이트 모션 설정 속도로 높이를 맞추며 옮긴다. 패널은 모두 그려 두고 지금 단계만 활성이다.
  for (const motion of ['on', 'off']) {
    const view = renderTabs(motion);
    const swiper = view.find(({ type }) => type === Swiper);
    assert.deepEqual([swiper.props.autoHeight, swiper.props.speed, swiper.props.allowTouchMove, swiper.props.simulateTouch, swiper.props.loop],
      [true, mediaSwiperSpeed(motion, false), false, false, false], motion);
    const slides = view.filter(({ type }) => type === SwiperSlide);
    assert.deepEqual(slides.map(({ props }) => [props.id, props.role, props.inert]), aiWorkflowStages.map(({ id }, index) => [`workflow-${id}`, 'tabpanel', index !== 0]));
    for (const { id } of aiWorkflowStages) assert.ok(view.html.includes(`data-panel="${id}"`), id);
  }

  // 단계 선택 막대: 탭 역할·선택 상태·키보드 이동을 갖춘 카드형 단추다. 누르면 단계만 고르고 스크롤은 하지 않는다.
  const view = renderTabs();
  const tabButtons = view.filter(({ type, props }) => type === 'button' && props.role === 'tab' && props.id.startsWith('workflow-tab-'));
  assert.equal(view.filter(({ type, props }) => type === 'ol' && props.role === 'tablist').length, 2);
  const slideIds = view.filter(({ type }) => type === SwiperSlide).map(({ props }) => props.id);
  assert.deepEqual(tabButtons.map(({ props }) => [props.id, props['aria-controls'], props['aria-selected'], props.tabIndex]),
    aiWorkflowStages.map(({ id }, index) => [`workflow-tab-${id}`, slideIds[index], index === 0, index === 0 ? 0 : -1]));
  for (const [index, button] of tabButtons.entries()) {
    const parts = [...descendants(button)];
    assert.ok(parts.some(({ props }) => props.className === 'jumpNumber' && props.children === aiWorkflowStages[index].number));
    assert.ok(parts.some(({ props }) => props.className === 'jumpDescription' && props.children === aiWorkflowStages[index].navDescription));
  }
  const log = [];
  patch(t, browserDocument, { getElementById: (id) => ({ focus: (options) => log.push(['focus', id, options]) }) });
  const nav = renderRecorded(loadSiteModule('features/ai-workflow/ui/WorkflowStageNav.tsx').default,
    { currentStageId: 'tools', onSelect: (id) => log.push(['select', id]) });
  const navButtons = nav.filter(({ type, props }) => type === 'button' && props.role === 'tab');
  navButtons[1].props.onClick();
  assert.deepEqual(log, [['select', aiWorkflowStages[1].id]]);
  log.length = 0;
  let prevented = false;
  navButtons[3].props.onKeyDown({ key: 'ArrowRight', preventDefault: () => { prevented = true; } });
  const next = aiWorkflowStages[workflowStageIndexForKey('ArrowRight', 3)].id;
  assert.equal(prevented, true);
  assert.deepEqual(log, [['focus', `workflow-tab-${next}`, { preventScroll: true }], ['select', next]]);
  log.length = 0;
  navButtons[3].props.onKeyDown({ key: 'ArrowRight', shiftKey: true, preventDefault: () => assert.fail('보조 키는 가로채지 않는다') });
  navButtons[3].props.onKeyDown({ key: 'Tab', preventDefault: () => assert.fail('Tab은 가로채지 않는다') });
  assert.deepEqual(log, []);
});

test('하단 선택은 고유 탭 ID와 공통 선택 상태를 쓰고 상단 도착 후에만 초점·단계를 바꾼다', (t) => {
  const log = [];
  patch(t, browserDocument, { getElementById: (id) => ({ focus: (options) => log.push(['focus', id, options]) }) });
  patch(t, browserWindow.history, { pushState: (state, title, url) => log.push(['push', url]) });
  patch(t, browserWindow, { dispatchEvent: (event) => { log.push(['event', event.type]); return true; } });

  for (const motion of ['off', 'on']) {
    log.length = 0;
    const view = renderTabs(motion);
    const [top, bottom] = view.filter(componentNamed('WorkflowStageNav'));
    assert.deepEqual([top.props.currentStageId, top.props.position], ['chat', undefined]);
    assert.deepEqual([bottom.props.currentStageId, bottom.props.position], ['chat', 'bottom']);
    // 하단 막대는 본문 뒤에 오고 탭 ID가 상단과 겹치지 않는다.
    assert.ok(view.html.indexOf('id="workflow-bottom-tab-chat"') > view.html.indexOf(`data-panel="${aiWorkflowStages.at(-1).id}"`));
    assert.equal(view.html.split('id="workflow-tab-chat"').length - 1, 1);

    // 상단 선택은 바로 주소 해시를 바꿔 단계를 고른다.
    top.props.onSelect('tools');
    assert.deepEqual(log, [['push', '#workflow-tools'], ['event', 'hashchange']]);
    log.length = 0;
    // 하단 선택은 상단 막대까지 스크롤한 뒤에야 상단 탭에 초점을 주고 같은 선택을 한다.
    const fixture = workflowScrollFixture();
    view.find(({ type, props }) => type === 'div' && props.className === 'stageNavAnchor').props.ref.current = fixture.target;
    bottom.props.onSelect('tools');
    if (motion === 'on') {
      assert.deepEqual(log, []);
      fixture.tick(0);
      fixture.tick(200);
      assert.deepEqual(log, [], '스크롤 도중에는 본문을 바꾸지 않는다');
      fixture.tick(900);
    }
    assert.equal(fixture.view.scrollY, 1000);
    assert.ok(fixture.commands.every(({ behavior }) => behavior === 'instant'));
    assert.deepEqual(log, [['focus', 'workflow-tab-tools', { preventScroll: true }], ['push', '#workflow-tools'], ['event', 'hashchange']], motion);
  }

  // 하단 막대의 키보드 이동은 하단 탭 ID로 초점을 옮긴다.
  log.length = 0;
  const nav = renderRecorded(loadSiteModule('features/ai-workflow/ui/WorkflowStageNav.tsx').default,
    { currentStageId: 'chat', onSelect: (id) => log.push(['select', id]), position: 'bottom' });
  const buttons = nav.filter(({ type, props }) => type === 'button' && props.role === 'tab');
  assert.deepEqual(buttons.map(({ props }) => props.id), aiWorkflowStages.map(({ id }) => `workflow-bottom-tab-${id}`));
  buttons[0].props.onKeyDown({ key: 'End', preventDefault() {} });
  assert.deepEqual(log, [['focus', `workflow-bottom-tab-${aiWorkflowStages.at(-1).id}`, { preventScroll: true }], ['select', aiWorkflowStages.at(-1).id]]);
});

test('단계 탭은 주소 해시를 따라 단계를 바꾸고, 해시가 바뀌면 진행 중인 하단 이동을 취소한다', async (t) => {
  // 실제 클라이언트 렌더: 첫 직접 링크·hashchange·popstate·상단 선택이 같은 해시 상태를 따른다.
  const observed = [];
  const instances = [];
  patch(t, globalThis, { ResizeObserver: class {
    constructor(callback) { this.callback = callback; }
    observe(node) { observed.push([node, this.callback]); }
    disconnect() {}
  } });
  patch(t, FakeNode.prototype, { scrollIntoView() { this.scrolledIntoView = (this.scrolledIntoView ?? 0) + 1; } });
  patch(t, browserWindow.location, { hash: '#workflow-tools' });
  const pushed = [];
  patch(t, browserWindow.history, { pushState: (state, title, url) => { pushed.push(url); browserWindow.location.hash = url; } });
  /** onSwiper를 마운트 때 불러 주는 Swiper 틀이다(실제 Swiper처럼 인스턴스를 넘긴다). */
  const swiperStub = {
    Swiper: ({ onSwiper, children }) => {
      // 실제 Swiper처럼 처음 마운트할 때 한 번만 알린다.
      const initialOnSwiper = React.useRef(onSwiper);
      React.useLayoutEffect(() => {
        const calls = [];
        const instance = { destroyed: false, calls, slideTo: (...args) => calls.push(['slideTo', ...args]), updateAutoHeight: () => calls.push(['updateAutoHeight']) };
        instances.push(instance);
        initialOnSwiper.current?.(instance);
      }, []);
      return React.createElement('div', null, children);
    },
    SwiperSlide: ({ children, id }) => React.createElement('div', { id }, children),
  };
  const load = (motion) => loadSiteModule('features/ai-workflow/ui/WorkflowStageTabs.tsx', { motion, stubs: { 'swiper/react': swiperStub } }).default;
  const walk = function* (node) { yield node; for (const child of node.childNodes) yield* walk(child); };
  const reactProps = (node) => node[Object.keys(node).find((key) => key.startsWith('__reactProps$'))];

  const view = await mountClient(React.createElement(load('off'), { panels: PANELS }));
  t.after(() => view.unmount());
  const nodes = () => [...walk(view.container)];
  const selected = () => nodes().filter((node) => node.getAttribute?.('aria-selected') === 'true').map((node) => node.getAttribute('id'));
  const [instance] = instances;
  // 첫 직접 링크는 그 단계로 즉시 맞추고, 높이를 지금 패널에 맞춘다.
  assert.deepEqual(selected(), ['workflow-tab-tools', 'workflow-bottom-tab-tools']);
  assert.deepEqual(instance.calls[0], ['slideTo', workflowStageIndexFromHash('#workflow-tools'), 0, false]);
  const activeContent = observed.at(-1)[0];
  assert.ok([...walk(activeContent)].some((node) => node.getAttribute?.('data-panel') === 'tools'));
  await waitInAct(40);
  assert.ok(instance.calls.some(([name]) => name === 'updateAutoHeight'));
  // 직접 링크로 들어오면 패널이 제자리에 온 뒤 단계 선택 막대 위치로 돌아간다.
  assert.equal(nodes().filter((node) => node.scrolledIntoView).length, 1);
  instance.calls.length = 0;
  observed.at(-1)[1]();
  await waitInAct(40);
  assert.deepEqual(instance.calls, [['updateAutoHeight']]);

  for (const [type, stageId] of [['hashchange', 'chat'], ['popstate', 'orchestration']]) {
    await act(() => {
      browserWindow.location.hash = `#workflow-${stageId}`;
      browserWindow.dispatchEvent(new Event(type));
    });
    assert.deepEqual(selected(), [`workflow-tab-${stageId}`, `workflow-bottom-tab-${stageId}`], type);
    assert.deepEqual(instance.calls.at(-1), ['slideTo', workflowStageIndexFromHash(`#workflow-${stageId}`), 0], type);
  }
  // 상단 단추는 기록에 새 해시를 남기고 같은 단계 상태로 옮긴다.
  const button = nodes().find((node) => node.getAttribute?.('id') === 'workflow-tab-read-only');
  await act(() => reactProps(button).onClick());
  assert.deepEqual(pushed, ['#workflow-read-only']);
  assert.deepEqual(selected(), ['workflow-tab-read-only', 'workflow-bottom-tab-read-only']);

  // 모션 켬: 하단 선택이 상단으로 스크롤하는 도중 주소 해시가 바뀌면 그 이동을 버리고 나중에 단계를 바꾸지 않는다.
  patch(t, browserWindow, { scrollY: 1600, scrollTo: ({ top }) => { browserWindow.scrollY = top; }, getComputedStyle: () => ({}) });
  patch(t, browserDocument.documentElement, { scrollHeight: 12000 });
  for (const interrupt of [false, true]) {
    pushed.length = 0;
    browserWindow.location.hash = '';
    const moving = await mountClient(React.createElement(load('on'), { panels: PANELS }));
    const all = [...walk(moving.container)];
    const anchor = all.find((node) => node.getAttribute?.('class') === 'stageNavAnchor');
    anchor.getBoundingClientRect = () => ({ top: 600 - browserWindow.scrollY });
    browserWindow.scrollY = 1600;
    const bottomTab = all.find((node) => node.getAttribute?.('id') === 'workflow-bottom-tab-multi-model');
    await act(() => reactProps(bottomTab).onClick());
    if (interrupt) {
      await act(() => {
        browserWindow.location.hash = '#workflow-chat';
        browserWindow.dispatchEvent(new Event('hashchange'));
      });
    }
    await waitInAct(700);
    assert.deepEqual(pushed, interrupt ? [] : ['#workflow-multi-model'], interrupt ? '취소' : '완료');
    await moving.unmount();
  }
});

function workflowScrollFixture({ scrollY = 8000, navTop = 1108 } = {}) {
  const frames = new Map();
  const commands = [];
  let nextFrame = 0;
  const view = Object.assign(new EventTarget(), {
    scrollY, scrollX: 0, innerHeight: 900,
    performance: { now: () => 0 },
    getComputedStyle: (target) => target === document.documentElement ? { scrollPaddingTop: '84px' } : { scrollMarginTop: '24px' },
    scrollTo: (options) => { commands.push(options); if (options.behavior === 'instant') view.scrollY = options.top; },
    requestAnimationFrame: (callback) => { frames.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame: (id) => frames.delete(id),
  });
  const document = { defaultView: view, documentElement: { scrollHeight: 12000 }, scrollingElement: { scrollHeight: 12000 } };
  const target = { ownerDocument: document, getBoundingClientRect: () => ({ top: navTop - view.scrollY }) };
  const tick = (timestamp) => { const pending = [...frames.values()]; frames.clear(); for (const callback of pending) callback(timestamp); };
  return { view, target, commands, frames, tick };
}

test('브라우저가 기본 스크롤을 즉시 실행해도 모션 켬은 첫 프레임에 상단으로 점프하지 않는다', () => {
  const fixture = workflowScrollFixture();
  fixture.view.scrollTo = (options) => { fixture.commands.push(options); fixture.view.scrollY = options.top; };
  let arrivals = 0;
  scrollToWorkflowStageNav(fixture.target, true, () => { arrivals++; });
  assert.equal(fixture.view.scrollY, 8000);
  fixture.tick(0);
  assert.equal(fixture.view.scrollY, 8000);
  fixture.tick(160);
  assert.ok(fixture.view.scrollY < 8000 && fixture.view.scrollY > 1000);
  assert.equal(arrivals, 0);
});

test('하단 선택은 부드러운 스크롤 도중 본문을 유지하고 헤더 여백을 반영한 상단 도착 뒤 전환한다', () => {
  const fixture = workflowScrollFixture();
  let arrivals = 0;
  scrollToWorkflowStageNav(fixture.target, true, () => { arrivals++; });
  assert.deepEqual(fixture.commands, []);
  fixture.tick(0);
  fixture.tick(200);
  assert.ok(fixture.view.scrollY < 8000 && fixture.view.scrollY > 1000);
  assert.equal(arrivals, 0);
  fixture.tick(500);
  assert.equal(arrivals, 0);
  fixture.tick(900);
  assert.equal(fixture.view.scrollY, 1000);
  assert.ok(fixture.commands.every(({ behavior }) => behavior === 'instant'));
  assert.equal(arrivals, 1);
  assert.equal(fixture.frames.size, 0);
  const commandCount = fixture.commands.length;
  fixture.view.dispatchEvent(new Event('wheel'));
  assert.equal(fixture.commands.length, commandCount);
});

test('모션 끄기 또는 이미 상단에 있는 경우에는 불필요하게 기다리지 않고 바로 전환한다', () => {
  for (const [fixture, animated] of [[workflowScrollFixture(), false], [workflowScrollFixture({ scrollY: 1000 }), true]]) {
    let arrivals = 0;
    scrollToWorkflowStageNav(fixture.target, animated, () => { arrivals++; });
    assert.deepEqual(fixture.commands, [{ top: 1000, behavior: 'instant' }]);
    assert.equal(arrivals, 1);
    assert.equal(fixture.frames.size, 0);
  }
});

test('휠·터치·다른 클릭으로 스크롤을 중단하면 나중에 초점이나 단계를 강제로 바꾸지 않는다', () => {
  for (const type of ['wheel', 'touchstart', 'pointerdown']) {
    const fixture = workflowScrollFixture();
    let arrivals = 0;
    scrollToWorkflowStageNav(fixture.target, true, () => { arrivals++; });
    fixture.tick(0);
    fixture.tick(200);
    const interruptedTop = fixture.view.scrollY;
    const commandCount = fixture.commands.length;
    fixture.view.dispatchEvent(new Event(type));
    fixture.tick(900);
    assert.equal(fixture.commands.length, commandCount);
    assert.equal(fixture.view.scrollY, interruptedTop);
    assert.equal(arrivals, 0, type);
    assert.equal(fixture.frames.size, 0, type);
  }
});

test('반복 선택·화면 이탈 취소는 이전 전환 콜백을 폐기하고 최신 요청만 완료한다', () => {
  const fixture = workflowScrollFixture();
  let previousArrivals = 0;
  let latestArrivals = 0;
  const cancel = scrollToWorkflowStageNav(fixture.target, true, () => { previousArrivals++; });
  cancel();
  cancel();
  assert.equal(fixture.commands.length, 0);
  scrollToWorkflowStageNav(fixture.target, true, () => { latestArrivals++; });
  fixture.tick(0);
  fixture.tick(900);
  assert.equal(previousArrivals, 0);
  assert.equal(latestArrivals, 1);
  assert.equal(fixture.frames.size, 0);
});

test('문서 스크롤이 잠겨 상단에 도착하지 못하면 본문만 전환하지 않는다', () => {
  const fixture = workflowScrollFixture();
  fixture.view.scrollTo = (options) => fixture.commands.push(options);
  let arrivals = 0;
  scrollToWorkflowStageNav(fixture.target, true, () => { arrivals++; });
  fixture.tick(0);
  fixture.tick(900);
  assert.equal(arrivals, 0);
  assert.equal(fixture.frames.size, 0);
});

test('스크롤 키는 이동을 취소하지만 탭 자체가 처리한 Home·End 키는 새 요청을 취소하지 않는다', () => {
  for (const prevented of [false, true]) {
    const fixture = workflowScrollFixture();
    let arrivals = 0;
    scrollToWorkflowStageNav(fixture.target, true, () => { arrivals++; });
    const event = new Event('keydown', { cancelable: true });
    Object.defineProperty(event, 'key', { value: 'Home' });
    if (prevented) event.preventDefault();
    fixture.view.dispatchEvent(event);
    fixture.tick(0);
    fixture.tick(900);
    assert.equal(arrivals, prevented ? 1 : 0);
  }
});

test('사례 갤러리는 기존 확대·슬라이드를 재사용하고 모든 단계의 이미지 새 탭 링크를 제거한다', async (t) => {
  for (const stage of aiWorkflowStages) {
    const examples = renderStage(stage).filter(componentNamed('WorkflowExample'));
    assert.deepEqual(examples.map(({ props }) => [props.stageId, props.example]), aiWorkflowExamples[stage.id] ? [[stage.id, aiWorkflowExamples[stage.id]]] : [], stage.id);
  }
  // 사례의 사용 환경은 도구와 예제 구성만 보인다.
  for (const [stageId, example] of Object.entries(aiWorkflowExamples)) {
    const terms = renderExample(stageId, example).filter(({ type }) => type === 'dd').map(({ props }) => props.children);
    assert.deepEqual(terms, [example.environment.tool, example.environment.project], stageId);
  }

  // 갤러리: 공통 사진 캐러셀에 원본 캡처를 그대로 넘기고(경로는 캐러셀이 정한다), 지금 사진의 설명을 옆에 띄운다.
  const captures = aiWorkflowExamples.implementation.captures;
  const received = [];
  const Probe = Object.defineProperty((props) => { received.push(props); return null; }, 'name', { value: 'ProjectMediaCarousel' });
  const Gallery = loadSiteModule('features/ai-workflow/ui/WorkflowCaptureGallery.tsx', {
    stubs: { 'features/projects/ui/ProjectMediaCarousel': { __esModule: true, default: Probe } },
  }).default;
  const recorded = renderRecorded(Gallery, { title: '사례', captures });
  const carousel = recorded.find(componentNamed('ProjectMediaCarousel'));
  assert.equal(carousel.props.gallery.images, captures);
  assert.equal(carousel.props.hideInlineCaption, true);
  assert.equal(carousel.props.frameAspectRatio, undefined);
  assert.equal(renderRecorded(Gallery, { title: '사례', captures, frameAspectRatio: '4 / 5' }).find(componentNamed('ProjectMediaCarousel')).props.frameAspectRatio, '4 / 5');
  assert.ok(renderRecorded(Gallery, { title: '사례', captures, portrait: true }).find(componentNamed('ProjectMediaCarousel')).props.frameAspectRatio);
  assert.equal(recorded.find(({ props }) => props['aria-live'] === 'polite').type, 'div');
  for (const type of ['a', NextLink]) assert.equal(recorded.filter((element) => element.type === type).length, 0);
  assert.doesNotMatch(recorded.html, /target="_blank"/u);
  const view = await mountClient(React.createElement(Gallery, { title: '사례', captures }));
  t.after(() => view.unmount());
  assert.ok(view.container.textContent.includes(captures[0].title));
  await act(() => received.at(-1).onActiveIndexChange(1));
  assert.ok(view.container.textContent.includes(captures[1].title));
  assert.ok(view.container.textContent.includes(captures[1].detail));

  // 공통 캐러셀: 비율을 주면 사진 칸 하나에만 걸고, 확대 보기의 사진은 사진마다 새로 만든다.
  const images = [{ src: '/images/test/one.webp', alt: '하나' }, { src: '/images/test/two.webp', alt: '둘' }];
  const ratio = renderCarousel({ gallery: { images, placeholder: '' }, projectTitle: '작품', frameAspectRatio: '4 / 3' });
  assert.equal(ratio.filter(({ props }) => props.style?.aspectRatio === '4 / 3').length, 1);
  assert.equal(renderCarousel({ gallery: { images, placeholder: '' }, projectTitle: '작품' }).filter(({ props }) => props.style?.aspectRatio).length, 0);
  const zoom = renderCarousel({ gallery: { images, placeholder: '' }, projectTitle: '작품' }, { opened: true }).filter(componentNamed('ZoomableImage'));
  assert.deepEqual(zoom.map(({ key }) => key), [images[0].src]);
});

test('새 탭 경로를 정확히 구분하고 기존 탭은 유지한다', () => {
  assert.equal(aboutTabPathFromPath('/about-me/ai-workflow/'), '/about-me/ai-workflow');
  assert.equal(aboutTabPathFromPath('/about-me/ai-workflow-extra'), null);
  assert.equal(aboutTabPathFromPath('/about-me/architecture/'), '/about-me/architecture');
  assert.equal(aboutTabPathFromPath('/about-me/architecture-extra'), null);
  assert.equal(aboutTabPathFromPath('/about-me/log/view'), '/about-me/log');
  assert.equal(aboutTabPathFromPath('/about-me'), '/about-me');
});

test('소개 요약은 프로젝트 다음·활용 실험 앞에 놓고 상세 탭에 연결한다', () => {
  const { html } = renderAboutPage();
  const positions = ['id="featured-projects"', 'id="ai-workflow-preview"', 'data-stub="AgentExperimentGallery"'].map((text) => html.indexOf(text));
  assert.ok(positions.every((position, index) => position >= 0 && (!index || position > positions[index - 1])), positions.join(','));
  // 단계 바로가기는 활용 단계 탭의 그 단계 패널로 간다.
  const preview = renderRecorded(loadSiteModule('features/ai-workflow/ui/AiWorkflowPreview.tsx').default);
  const stageLinks = preview.filter(({ type, props }) => type === NextLink && new URL(props.href, 'https://site.test').hash);
  assert.deepEqual(stageLinks.map(({ props }) => {
    const url = new URL(props.href, 'https://site.test');
    return [aboutTabPathFromPath(url.pathname), workflowStageFromHash(url.hash)];
  }), aiWorkflowStages.map(({ id }) => ['/about-me/ai-workflow', id]));
  // 소개 하위 탭 막대에 활용 단계 탭이 있다.
  const layout = renderRecorded(loadSiteModule('app/about-me/layout.tsx', { pathname: '/about-me' }).default, { children: null });
  const tab = layout.find(({ type, props }) => type === NextLink && props['data-about-tab-path'] === '/about-me/ai-workflow');
  assert.ok(tab);
  assert.equal(aboutTabPathFromPath(tab.props.href), '/about-me/ai-workflow');
  assert.equal(aboutTabPathFromPath('/about-me/ai-workflow'), '/about-me/ai-workflow');
});

test('SI 표기 안내는 소개 페이지의 프로젝트 섹션보다 앞에 놓는다', () => {
  const { html, filter } = renderAboutPage();
  assert.equal(filter(componentNamed('SiTerminologyNotice')).length, 1);
  const notice = renderRecorded(loadSiteModule('features/ai-workflow/ui/SiTerminologyNotice.tsx').default).find(({ type }) => type === 'aside').props.id;
  assert.ok(html.indexOf(`id="${notice}"`) >= 0);
  assert.ok(html.indexOf(`id="${notice}"`) < html.indexOf('id="featured-projects"'));
});

test('SI 학습 활용은 단계와 별개 섹션으로 마무리 카드 뒤, 기록 안내 앞에 놓인다', () => {
  for (const practice of aiWorkflowLearning.practices) {
    assert.ok(practice.title.trim() && practice.description.trim(), practice.title);
  }
  const { html, filter } = renderWorkflowPage();
  const tabs = html.indexOf('id="workflow-tab-chat"');
  const closing = html.indexOf('id="workflow-try-title"');
  const learning = html.indexOf('id="ai-workflow-learning"');
  const next = html.indexOf('id="workflow-next-title"');
  assert.ok(tabs >= 0 && tabs < closing && closing < learning && learning < next, '단계 탭 → 마무리 카드 → 학습 섹션 → 기록 안내 순서');
  assert.equal(filter(({ type, props }) => type === 'li' && props.className === 'learningPractice').length, aiWorkflowLearning.practices.length);
  assert.equal(filter(({ type, props }) => type === 'article' && props.className === 'learningExample').length, aiWorkflowLearning.examples.length);
});

test('SI 학습 활용 예시의 관련 링크는 채팅 이동 경로에 있는 목적지를 가리킨다', async () => {
  const { ACTION_ROUTES } = await import('../../../../src/features/chat/constants.ts');
  const routes = new Set(Object.values(ACTION_ROUTES));
  for (const example of aiWorkflowLearning.examples) {
    if (example.relatedLink) assert.ok(routes.has(example.relatedLink.href), example.mode);
  }
});

test('둘러보기는 SI 마지막 단계 다음에 세 단계 사례와 학습 섹션을 들른 뒤 개발·배포 환경을 거쳐 기록으로 넘어간다', async () => {
  const { GUIDED_TOUR_STEPS } = await import('../../../../src/features/chat/onboarding/guidedTour.ts');
  const { ACTION_ROUTES, ACTION_IDS } = await import('../../../../src/features/chat/constants.ts');
  const ids = GUIDED_TOUR_STEPS.map(({ id }) => id);
  const index = ids.indexOf('si-learning');
  assert.equal(ids[index - 1], 'si-simd-case');
  assert.equal(ids[index - 2], 'si-level-multi-model');
  assert.equal(ACTION_ROUTES.si_simd_case, '/about-me/ai-workflow#ai-workflow-simd-case');
  assert.equal(ids[index + 1], 'development-environment');
  assert.equal(ids[ids.indexOf('log') - 1], 'infrastructure-optimization');
  const step = GUIDED_TOUR_STEPS[index];
  assert.equal(step.actionId, 'si_learning');
  assert.ok(ACTION_IDS.includes('si_learning'));
  assert.equal(ACTION_ROUTES.si_learning, '/about-me/ai-workflow#ai-workflow-learning');
});

test('채팅의 화면 이동 도구도 학습 섹션을 목적지로 받는다', async () => {
  const { ACTION_ROUTES } = await import('../../../../src/features/chat/constants.ts');
  const { resolvePortfolioViewTarget } = await import('../../../../src/features/webmcp/portfolioView.ts');
  const { PORTFOLIO_CHAT_TOOL_REGISTRY } = await import('../../../../src/features/portfolio-tools/schema.ts');
  const view = PORTFOLIO_CHAT_TOOL_REGISTRY.definitions.find(({ name }) => name === 'control_portfolio_view');
  assert.ok(view.inputSchema.properties.action.enum.includes('si-learning'));
  const target = resolvePortfolioViewTarget('si-learning');
  assert.equal(target.route, ACTION_ROUTES.si_learning);
});
