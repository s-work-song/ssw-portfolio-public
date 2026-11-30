import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Script } from 'node:vm';
import { readImageHeader } from '../../../support/imageHeader.mjs';
import { agentExperiments } from '../../../../src/features/experiments/data/agentExperiments.ts';
import {
  AGENT_EXPERIMENT_CATEGORY_ANCHORS,
  AGENT_EXPERIMENT_INTRO_ANCHOR,
  agentExperimentForAnchor,
} from '../../../../src/features/experiments/data/agentExperimentNavigation.ts';
import { CHAT_ACTION_TARGET_ARRIVED_EVENT, CHAT_ACTION_TARGET_PREPARE_EVENT } from '../../../../src/features/chat/navigation.ts';
import { listenExperimentAnchorSelection } from '../../../../src/features/experiments/ui/agentExperimentGallerySelection.ts';
import {
  HTML_PREVIEW_DISMISS_PANELS_MESSAGE, HTML_PREVIEW_SIZE_MESSAGE_TYPE, creditsWithoutTitleRepeat, htmlPreviewHeightFromMessage,
  imageWithoutRepeatedCaption, mergeModelCredits, pauseOtherArticleVideos,
} from '../../../../src/features/experiments/ui/experimentPresentation.ts';
import { renderAgentExperimentGallery } from '../ui/agentExperimentGalleryRender.mjs';

const escapeHtml = (text) => text.replace(/[&<>"']/gu, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' })[char]);

const visible = agentExperiments.filter((item) => !item.hidden);

test('공개 실험의 id는 겹치지 않고 참조한 이미지·영상·음원·다운로드 파일은 실제로 있다', async () => {
  assert.equal(new Set(agentExperiments.map(({ id }) => id)).size, agentExperiments.length);
  const publicFile = (src) => readFile(new URL(`../../../../public${src}`, import.meta.url));
  for (const item of visible) {
    const images = [
      ...(item.images ?? []),
      ...(item.imageGroups ?? []).flatMap((group) => group.images),
      ...(item.animationGroups ?? []).flatMap((group) => group.items.map((entry) => entry.image).filter(Boolean)),
    ];
    for (const image of images) {
      const bytes = await publicFile(image.src);
      if (!image.src.endsWith('.svg')) assert.notEqual(readImageHeader(bytes).format, 'unknown', image.src);
    }
    const videos = [item.video, ...(item.videos ?? []).map((entry) => entry.video), item.htmlPreview?.download].filter(Boolean);
    for (const video of videos) {
      assert.equal((await publicFile(video.src)).toString('ascii', 4, 8), 'ftyp', video.src);
      if (video.poster) await publicFile(video.poster);
    }
    if (item.htmlPreview) await publicFile(item.htmlPreview.src);
    if (item.audio) await publicFile(item.audio.src);
    for (const file of item.downloads ?? []) await publicFile(file.src);
    if (item.demoUrl) assert.equal(new URL(item.demoUrl).protocol, 'https:', item.id);
  }
});

test('2D·3D 게임 분류는 실험으로 표시하고 기존 직접 링크를 유지한다', () => {
  assert.equal(AGENT_EXPERIMENT_CATEGORY_ANCHORS['2D 게임 실험'], 'agent-experiments-2d-games');
  assert.equal(AGENT_EXPERIMENT_CATEGORY_ANCHORS['3D 게임 실험'], 'agent-experiments-3d-games');
});

test('설명 박스와 대분류 탭의 앵커를 분리하고 일곱 분류의 첫 공개 작품만 선택한다', async () => {
  assert.equal(AGENT_EXPERIMENT_INTRO_ANCHOR, 'agent-experiments-intro');
  // 공개 작품이 아직 없는 분류도 앵커는 미리 둘 수 있지만, 공개 분류는 모두 앵커가 있어야 한다.
  assert.deepEqual(
    Object.keys(AGENT_EXPERIMENT_CATEGORY_ANCHORS).filter((category) => visible.some((item) => item.category === category)),
    [...new Set(visible.map((item) => item.category))],
  );
  for (const [category, anchor] of Object.entries(AGENT_EXPERIMENT_CATEGORY_ANCHORS)) {
    assert.equal(agentExperimentForAnchor(agentExperiments, anchor), visible.find((item) => item.category === category));
    assert.ok(!agentExperiments.some((item) => item.id === anchor));
  }
  for (const item of visible) assert.equal(agentExperimentForAnchor(agentExperiments, item.id), item);
  for (const item of agentExperiments.filter((item) => item.hidden)) {
    assert.equal(agentExperimentForAnchor(agentExperiments, item.id), undefined);
  }
  for (const anchor of [AGENT_EXPERIMENT_INTRO_ANCHOR, 'agent-experiments', 'unknown', '__proto__']) {
    assert.equal(agentExperimentForAnchor(agentExperiments, anchor), undefined);
  }
  const first = renderAgentExperimentGallery();
  assert.equal(first.find(({ props }) => props.id === 'agent-experiments')?.type, 'section');
  const intro = first.find(({ props }) => props.id === AGENT_EXPERIMENT_INTRO_ANCHOR);
  assert.equal(intro?.type, 'div');
  assert.equal(intro.props.tabIndex, -1);
  for (const [category, anchor] of Object.entries(AGENT_EXPERIMENT_CATEGORY_ANCHORS)) {
    const item = visible.find((entry) => entry.category === category);
    if (!item) continue;
    // 분류 탭(하위 분류가 하나뿐이면 대분류 탭)이 그 분류의 앵커를 달고, 그 분류를 고르면 눌린 상태다.
    const view = renderAgentExperimentGallery(item.id);
    const tab = view.find(({ type, props }) => type === 'button' && props.id === anchor);
    assert.ok(tab, anchor);
    assert.equal(tab.props['aria-pressed'], true, anchor);
    assert.equal(view.find(({ props }) => props.id === 'agent-experiments').props['data-active-experiment-id'], item.id);
    const heading = view.find(({ props }) => props['data-agent-experiment-heading'] === 'true');
    assert.equal(heading?.props.tabIndex, -1);
  }
  // 갤러리는 해시·뒤로 가기·이동 준비 신호만 듣는다. 도착 신호로 고르면 비선택 단추를 성공으로 오인한다.
  const listened = [];
  const removed = [];
  const stop = listenExperimentAnchorSelection({
    window: { location: { hash: '' }, addEventListener: (type) => listened.push(type), removeEventListener: (type) => removed.push(type) },
    visibleExperiments: visible, setCategory() {}, setSelectedId() {}, setSelectedModel() {},
  });
  assert.deepEqual(listened, ['hashchange', 'popstate', CHAT_ACTION_TARGET_PREPARE_EVENT]);
  assert.ok(!listened.includes(CHAT_ACTION_TARGET_ARRIVED_EVENT));
  stop();
  assert.deepEqual(removed, listened);

});

test('실험 선택 목록은 가로 스크롤 없이 줄바꿈하고 키보드 탐색을 유지한다', async () => {
  const css = await readFile(new URL('../../../../src/features/experiments/ui/AgentExperimentGallery.module.css', import.meta.url), 'utf8');
  const filmstrip = css.match(/\.filmstrip\s*\{([^}]+)\}/)?.[1];
  assert.ok(filmstrip);
  // 같은 폭 칸으로 줄바꿈한다(auto-fill 격자).
  assert.match(filmstrip, /grid-template-columns:\s*repeat\(auto-fill,/);
  assert.doesNotMatch(filmstrip, /overflow-x:\s*(?:auto|scroll)/);
  assert.doesNotMatch(css, /\.filters\s*\{[^}]*overflow-x:\s*(?:auto|scroll)/);
  // 분류 탭 줄에는 앞뒤 단추가 없고, 실험 목록 → 앞뒤 단추 → 무대 순서다.
  const { html } = renderAgentExperimentGallery();
  const toolbar = html.slice(html.indexOf('<div class="toolbar">'), html.indexOf('<div class="experimentNavigation">'));
  assert.ok(toolbar.length > 0);
  assert.doesNotMatch(toolbar, /class="controls"/u);
  const order = ['class="experimentNavigation"', 'class="filmstrip"', 'class="controls"', 'id="agent-experiment-stage"'].map((marker) => html.indexOf(marker));
  assert.ok(order.every((index, position) => index >= 0 && (position === 0 || index > order[position - 1])), String(order));
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*filterIndicator[\s\S]*transition: none/);
  assert.match(css, /:global\(:root:not\(\[data-motion='on'\]\)\) \.filterIndicator/);

});

test('캡처가 없는 실험은 자리표시자를 보여 준다', () => {
  const bare = (id, category) => ({ id, title: `${id} 제목`, category, description: '설명', focus: [] });
  const experiments = { agentExperiments: [...agentExperiments, bare('bare-image', 'SVG 제작'), bare('bare-video', '영상물')], agentExperimentDrafts: [] };
  assert.match(renderAgentExperimentGallery('bare-image', { experiments }).html, /aria-label="bare-image 제목 사진 준비 중"/u);
  assert.match(renderAgentExperimentGallery('bare-video', { experiments }).html, /aria-label="bare-video 제목 영상 준비 중"/u);
});

test('SVG 애니메이션 결과는 스크립트 없는 애니메이션 SVG이고 묶음별로 렌더한다', async () => {
  const groups = visible.flatMap((item) => item.animationGroups ?? []);
  assert.ok(groups.length > 0);
  for (const { image } of groups.flatMap((group) => group.items)) {
    const source = await readFile(new URL(`../../../../public${image.src}`, import.meta.url), 'utf8');
    assert.match(source, /<svg\b/);
    assert.match(source, /<animate(?:Transform|Motion)?\b/);
    assert.doesNotMatch(source, /<script\b|<foreignObject\b/i);
  }
  for (const item of visible.filter((entry) => entry.animationGroups?.length)) {
    const view = renderAgentExperimentGallery(item.id);
    for (const group of item.animationGroups) {
      assert.ok(view.find(({ props }) => props.role === 'group' && props['aria-label'] === `${group.label} 모델 결과`), group.label);
      for (const entry of group.items.filter((candidate) => candidate.model !== null)) {
        const carousel = view.find(({ props }) => props.projectTitle === `${item.title} · ${entry.model}`);
        if (entry.image) assert.deepEqual(carousel?.props.gallery.images, [entry.image]);
        else assert.match(view.html, new RegExp(`aria-label="${entry.model} SVG 애니메이션 준비 중"`, 'u'));
      }
    }
  }

});

test('공통 프롬프트는 설명과 별도 인용 박스로 표시하고 원문의 줄바꿈을 보존한다', async () => {
  const css = await readFile(new URL('../../../../src/features/experiments/ui/AgentExperimentGallery.module.css', import.meta.url), 'utf8');
  for (const item of visible.filter((entry) => entry.prompt)) {
    const view = renderAgentExperimentGallery(item.id);
    const quote = view.find(({ type, props }) => type === 'blockquote' && props['aria-label'] === '공통 프롬프트');
    assert.ok(quote, item.id);
    // 설명 문단 바로 뒤에 인용 박스가 오고, 프롬프트는 원문 그대로 한 문단에 넣는다.
    assert.ok(view.html.includes(`<p>${escapeHtml(item.description)}</p><blockquote`), item.id);
    assert.equal(quote.props.children.at(-1).props.children, item.prompt);
  }
  assert.match(css, /\.prompt p\s*\{[^}]*white-space: pre-wrap[^}]*overflow-wrap: anywhere/u);
});

test('Gemini 4 Argon은 HTML 래퍼 없이 원본 SVG의 47개 반복 애니메이션을 보존한다', async () => {
  const source = await readFile(new URL('../../../../public/images/agent-experiments/svg/pelican/09-gemini-4-argon.svg', import.meta.url), 'utf8');
  assert.match(source, /^<svg\b/u);
  const animations = source.match(/<animate(?:Transform|Motion)?\b[^>]*\/>/gu) ?? [];
  assert.ok(animations.length > 0);
  assert.ok(animations.every(animation => animation.includes('repeatCount="indefinite"')));
  assert.doesNotMatch(source, /<!DOCTYPE|<(?:html|head|body|script|foreignObject)\b|\son[a-z]+\s*=/iu);
  assert.doesNotMatch(source, /(?:href|src)\s*=\s*["'](?:https?:|\/\/|javascript:|data:)|@import|url\(\s*["']?https?:/iu);
});

test('OSCILLO MP3 프리뷰는 겹치지 않는 해시 경로와 필수 필드를 쓴다', () => {
  const rhythm = visible.find(({ id }) => id === 'oscillo-rhythm-game');
  const previews = rhythm.audioPreviews;
  assert.ok(previews.length > 0);
  assert.equal(new Set(previews.map(({ src }) => src)).size, previews.length);
  for (const preview of previews) {
    assert.ok(preview.album && preview.title && preview.durationSeconds > 0, preview.src);
    const url = new URL(preview.src);
    assert.match(url.pathname, /\/previews\/[a-z0-9]+(?:-[a-z0-9]+)*\.[a-f0-9]{12}\.mp3$/);
    assert.equal(url.search + url.hash, '');
    assert.deepEqual(Object.keys(preview).sort(), ['album', 'durationSeconds', 'src', 'title']);
  }
});

test('사진별 헤더는 현재 사진의 제작 모델 요약을 참조한다', () => {
  for (const item of visible.filter((entry) => entry.images?.some((image) => image.modelCreditPurpose) && !entry.video)) {
    const view = renderAgentExperimentGallery(item.id);
    const [image] = item.images;
    const credits = item.modelCredits?.filter((credit) => !item.audio || credit.purpose !== '배경음악');
    const credit = image.modelCreditPurpose ? credits?.find((entry) => entry.purpose === image.modelCreditPurpose) : undefined;
    const title = image.title ?? '3D 모델링 결과';
    const block = view.find(({ type, props }) => type === 'section' && props['aria-label'] === title);
    assert.ok(block, item.id);
    const listed = view.find(({ type, props }) => type === 'dl' && props['aria-label'] === `${title} 제작 모델`);
    assert.deepEqual(listed.props.children.map((row) => row.props.children[1].props.children[0]),
      (credit ? [{ models: credit.models }] : credits).map((entry) => entry.models.join(' · ')));
    const carousel = view.find(({ props }) => props.projectTitle === item.title && props.onActiveIndexChange);
    assert.equal(typeof carousel.props.onActiveIndexChange, 'function');
    assert.equal(carousel.props.hideInlineCaption, imageWithoutRepeatedCaption(image, credits).caption === undefined);
    // 실험을 바꾸면 사진 순번을 새로 시작하도록 작품마다 key가 다르다.
    assert.equal(view.find(({ type, props }) => type === 'article' && props['data-agent-experiment-id'] === item.id)?.key, item.id);
  }
  assert.doesNotMatch(renderAgentExperimentGallery().html, /aria-label="사용 모델"/u);
});

test('공개 다운로드는 압축된 Blender 원본 파일이다', async () => {
  for (const file of visible.flatMap((item) => item.downloads ?? [])) {
    const bytes = await readFile(new URL(`../../../../public${file.src}`, import.meta.url));
    assert.deepEqual([...bytes.subarray(0, 4)], [0x28, 0xb5, 0x2f, 0xfd]);
  }
  for (const item of visible.filter((entry) => entry.downloads?.length)) {
    const view = renderAgentExperimentGallery(item.id);
    for (const download of item.downloads) {
      const link = view.find(({ type, props }) => type === 'a' && props.href === download.src);
      assert.equal(link?.props.download, true, download.src);
    }
  }

});

test('이미지와 영상은 제작 단계 및 모델 헤더가 있는 미디어 블록으로 구분한다', () => {
  const sharedCredits = (view, item) => view.find(({ type, props }) => type === 'dl' && props['aria-label'] === `${item.title} 제작 모델`)
    ?.props.children.map((row) => row.props.children[0].props.children);
  for (const item of visible.filter((entry) => entry.imageGroups?.length)) {
    const view = renderAgentExperimentGallery(item.id);
    assert.deepEqual(sharedCredits(view, item),
      mergeModelCredits(item.imageGroups.flatMap((group) => group.modelCredits)).map((credit) => credit.purpose ?? '제작 모델'), item.id);
    for (const group of item.imageGroups) {
      const section = view.find(({ type, props }) => type === 'section' && props['aria-label'] === group.title);
      assert.equal(section?.props.children[0]?.props.className, 'mediaHeader', group.title);
    }
  }
  for (const item of visible.filter((entry) => entry.video && entry.images?.length)) {
    assert.deepEqual(sharedCredits(renderAgentExperimentGallery(item.id), item),
      mergeModelCredits(item.modelCredits).map((credit) => credit.purpose ?? '제작 모델'), item.id);
  }
  for (const item of visible) assert.doesNotMatch(renderAgentExperimentGallery(item.id).html, /SCREEN \/ VIDEO|IMAGE \/ VIDEO|previewLabel/u, item.id);
});

test('영상물은 HTML 미리보기를 쓰고 자동 재생 없이 다른 재생을 멈춘다', () => {
  for (const item of visible.filter((entry) => entry.htmlPreview)) {
    const view = renderAgentExperimentGallery(item.id);
    assert.equal(view.filter(({ type }) => type === 'iframe').length, 1, item.id);
    assert.equal(view.find(({ type, props }) => type === 'article' && props['data-agent-experiment-id'] === item.id)?.key, item.id);
  }
  for (const item of visible) {
    const { html } = renderAgentExperimentGallery(item.id);
    for (const media of html.match(/<(?:video|audio)\b[^>]*>/gu) ?? []) assert.match(media, /preload="none"/u, item.id);
    assert.doesNotMatch(html, /\bautoplay\b/iu, item.id);
  }
  // 한 작품 안의 영상 하나를 재생하면 같은 작품의 다른 영상만 멈춘다.
  const paused = [];
  const video = (name) => ({ name, pause: () => paused.push(name) });
  const current = video('current');
  const others = [current, video('a'), video('b')];
  current.closest = (selector) => (selector === 'article' ? { querySelectorAll: (query) => (query === 'video' ? others : []) } : null);
  pauseOtherArticleVideos(current);
  assert.deepEqual(paused, ['a', 'b']);
  pauseOtherArticleVideos({ closest: () => null });
  assert.deepEqual(paused, ['a', 'b']);
});

test('영상 다운로드 버튼은 비활성화한 잠김 표시로 둔다', () => {
  const lockedButtons = (view) => view.filter(({ type, props }) => type === 'button' && props.className === 'videoDownload');
  for (const item of visible.filter((entry) => entry.htmlPreview?.download || entry.video?.downloadName)) {
    const view = renderAgentExperimentGallery(item.id);
    const buttons = lockedButtons(view);
    assert.equal(buttons.length, 1, item.id);
    assert.equal(buttons[0].props.type, 'button');
    assert.equal(buttons[0].props.disabled, true);
    assert.equal(buttons[0].props.onClick, undefined);
    assert.ok(view.find(({ props }) => props.className === 'videoActions'), item.id);
    assert.doesNotMatch(view.html.slice(view.html.indexOf('class="videoActions"')).split('</div>')[0], /<a\b|href=/u);
  }
  for (const item of visible.filter((entry) => entry.htmlPreview && !entry.htmlPreview.download && !entry.video)) {
    assert.equal(lockedButtons(renderAgentExperimentGallery(item.id)).length, 0, item.id);
  }
  for (const item of visible.filter((entry) => entry.video)) {
    const view = renderAgentExperimentGallery(item.id);
    const player = view.find(({ type }) => type === 'video');
    assert.equal(player.props.controls, true);
    assert.equal(player.props.preload, 'none');
    assert.equal(lockedButtons(view).length, item.video.downloadName ? 1 : 0, item.id);
    const source = view.find(({ type, props }) => type === 'source' && props.type === 'video/mp4');
    assert.equal(source?.props.src, item.video.src);
  }
});

test('HTML 콘텐츠 헤더는 재생 제목을 빼고 제작 모델만 유지한다', () => {
  for (const item of visible.filter((entry) => entry.htmlPreview)) {
    const view = renderAgentExperimentGallery(item.id);
    const block = view.find(({ type, props }) => type === 'section' && props.className === 'mediaBlock' && props['aria-label'] === item.title);
    assert.ok(block, item.id);
    const credits = creditsWithoutTitleRepeat(item.title, item.modelCredits);
    const header = block.props.children[0];
    if (credits.length) {
      assert.equal(header?.props.className, 'mediaHeader', item.id);
      assert.equal(header.props.children[1], false, item.id);
      assert.deepEqual(header.props.children[3].props.credits, credits);
    } else {
      assert.equal(header, null, item.id);
    }
  }
});

test('Opus 모션그래픽은 끝에서 정지하고 명시적 재생만 처음부터 다시 시작한다', async () => {
  const html = await readFile(new URL('../../../../public/media/agent-experiments/motion-graphics/opus-5-5.html', import.meta.url), 'utf8');
  const setPlaying = html.match(/function setPlaying\(p\) \{[\s\S]*?\n  \}/)?.[0];
  const frame = html.match(/function frame\(now\) \{[\s\S]*?\n  \}/)?.[0];
  assert.ok(setPlaying && frame);
  assert.doesNotMatch(frame, /t -= DUR|startAudio\(\)/);
  for (const sample of [{ clock: null, speed: 1 }, { clock: null, speed: 0.25 }, { clock: 15.1, speed: 1 }]) {
    const labels = {};
    const audioStates = [];
    let renders = 0;
    const state = {
      t: 14.99, DUR: 15, playing: true, started: true, speed: sample.speed,
      last: 0, dirty: false, dragging: false, actx: null,
      performance: { now: () => 100 },
      audioClock: () => sample.clock,
      $: (id) => ({ toggleAttribute() {}, setAttribute(name, value) { labels[`${id}:${name}`] = value; } }),
      syncAudio: () => audioStates.push(state.playing),
      meter() {}, render: () => { renders++; }, ui() {}, requestAnimationFrame() {},
    };
    const script = new Script(`${setPlaying}\n${frame}\nframe(100);`);
    script.runInNewContext(state, { timeout: 1000 });
    assert.equal(state.t, 15);
    assert.equal(state.playing, false);
    assert.equal(labels['play:aria-label'], '재생');
    assert.deepEqual(audioStates, [false]);
    new Script('frame(500);').runInNewContext(state, { timeout: 1000 });
    assert.equal(state.t, 15);
    assert.equal(renders, 1);
    new Script('setPlaying(true);').runInNewContext(state, { timeout: 1000 });
    assert.equal(state.t, 0);
    assert.equal(state.playing, true);
    assert.equal(labels['play:aria-label'], '일시정지');
  }
});

test('HTML 작품은 외부 요청 없이 격리 재생하고 현재 프레임의 크기만 수신한다', async () => {
  const previews = visible.filter((item) => item.htmlPreview);
  assert.ok(previews.length > 0);
  for (const item of previews) {
    const html = await readFile(new URL(`../../../../public${item.htmlPreview.src}`, import.meta.url), 'utf8');
    assert.match(html, /playing\s*[=:]\s*false/);
    assert.doesNotMatch(html, /fonts\.googleapis\.com|fonts\.gstatic\.com|<video\b/);
    assert.match(html, /Content-Security-Policy[^>]*connect-src 'none'/);
    if (item.htmlPreview.layout !== 'viewport') {
      assert.ok(html.includes(`window.parent.postMessage({ type: '${HTML_PREVIEW_SIZE_MESSAGE_TYPE}', height }`), item.id);
    }
    for (const [index, script] of [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].entries()) {
      if (script[1].includes('application/json')) {
        assert.doesNotThrow(() => JSON.parse(script[2]));
      } else if (script[1].includes('application/octet-stream')) {
        assert.match(script[2].trim(), /^[A-Za-z0-9+/=]+$/);
      } else {
        assert.doesNotThrow(() => new Script(script[2], { filename: `${item.id}-${index}.js` }));
      }
    }
  }
  for (const font of ['unbounded', 'anton', 'ibmplexmono', 'noto-sans-kr']) {
    const license = await readFile(new URL(`../../../../public/fonts/licenses/${font}-OFL.txt`, import.meta.url), 'utf8');
    assert.match(license, /SIL OPEN FONT LICENSE Version 1.1/);
  }
  for (const item of previews) {
    const view = renderAgentExperimentGallery(item.id);
    const frame = view.find(({ type }) => type === 'iframe');
    assert.equal(frame.props.sandbox, 'allow-scripts');
    assert.equal(frame.props.src, item.htmlPreview.src);
    assert.deepEqual(frame.props.style, item.htmlPreview.layout === 'viewport' ? undefined : { height: 800 });
    assert.doesNotMatch(view.html, /allow-same-origin/u);
    assert.ok(!view.elements.some(({ props }) => props?.dangerouslySetInnerHTML), item.id);
  }
  // 현재 프레임이 sandbox 불투명 출처('null')로 보낸 유한한 높이만 받고 240~2200px로 묶는다.
  const frameWindow = {};
  const size = (height, overrides = {}) => htmlPreviewHeightFromMessage({ source: frameWindow, origin: 'null',
    data: { type: HTML_PREVIEW_SIZE_MESSAGE_TYPE, height }, ...overrides }, frameWindow);
  assert.equal(size(600.2), 603);
  assert.equal(size(10), 240);
  assert.equal(size(5000), 2200);
  assert.equal(size(Number.NaN), null);
  assert.equal(size(Number.POSITIVE_INFINITY), null);
  assert.equal(size('600'), null);
  assert.equal(size(600, { source: {} }), null);
  assert.equal(size(600, { origin: 'https://example.com' }), null);
  assert.equal(size(600, { data: { type: 'other', height: 600 } }), null);
  assert.equal(size(600, { data: null }), null);
  assert.equal(htmlPreviewHeightFromMessage({ source: null, origin: 'null', data: { type: HTML_PREVIEW_SIZE_MESSAGE_TYPE, height: 600 } }, undefined), null);

});

test('키보드 분해도 HTML은 끝에서 멈추고 장면 설명을 영상 밖에 둔다', async () => {
  const keyboard = visible.find((item) => item.id === 'keyboard-exploded-view');
  const html = await readFile(new URL(`../../../../public${keyboard.htmlPreview.src}`, import.meta.url), 'utf8');
  assert.match(html, /playing:false/);
  assert.match(html, /setPlaying\(false\);\s*window\.__WAVE_READY__/);
  assert.match(html, /if\(next>=DURATION\)setPlaying\(false\)/);
  const filmMarkup = html.split('<div class="film"')[1]?.split('<div class="scene-caption"')[0];
  assert.ok(filmMarkup);
  assert.match(filmMarkup, /id="layerLabels"/);
  assert.doesNotMatch(filmMarkup, /id="annotationValue"|id="chapterKo"/);
});

test('모션 도감 목록은 테마에 맞는 스크롤바와 위치 이동 없는 바깥 클릭 닫기를 지원한다', async () => {
  const html = await readFile(new URL('../../../../public/media/agent-experiments/motion-atlas/main.html', import.meta.url), 'utf8');
  assert.match(html, /scrollbar-color: var\(--list-thumb\) var\(--list-bg\)/);
  assert.match(html, /@media\(prefers-color-scheme:dark\)/);
  assert.match(html, /color-scheme: light/);
  assert.match(html, /color-scheme: dark/);
  assert.match(html, /if \(!list\.contains\(event\.target\) && !bList\.contains\(event\.target\)\) setListOpen\(false\)/);
  assert.ok(html.includes(`event.source !== window.parent || event.data?.type !== '${HTML_PREVIEW_DISMISS_PANELS_MESSAGE.type}'`));
  assert.match(html, /bList\.setAttribute\('aria-expanded', String\(open\)\)/);
  assert.match(html, /e\.code === 'Escape'\) setListOpen\(false\)/);
  const closePanel = html.match(/function setListOpen\(open\) \{([\s\S]*?)\n    \}/)?.[1];
  assert.ok(closePanel);
  assert.doesNotMatch(closePanel, /seek\(|\bT\s*=/);

});

test('영상과 이미지가 함께 있는 사례는 둘을 나란히 표시한다', () => {
  const pairs = visible.filter((entry) => entry.video && entry.images?.length);
  assert.ok(pairs.length > 0);
  for (const item of pairs) {
    const view = renderAgentExperimentGallery(item.id);
    const pair = view.find(({ props }) => props.className === 'mediaPair');
    assert.deepEqual(pair?.props.children.map((child) => child.props.title), ['생성 이미지', '5초 생성 영상'], item.id);
  }
});

test('독립 BGM 플레이어는 설명 앞에 놓고 음원 파일은 MP3이며 자동 재생하지 않는다', async () => {
  for (const { audio } of visible.filter((item) => item.audio)) {
    const bytes = await readFile(new URL(`../../../../public${audio.src}`, import.meta.url));
    assert.ok(bytes.toString('ascii', 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0), audio.src);
  }
  for (const item of visible.filter((entry) => entry.audio)) {
    const { html } = renderAgentExperimentGallery(item.id);
    const player = html.indexOf(`aria-label="${item.title} BGM"`);
    assert.ok(player >= 0 && player < html.indexOf('<div class="caption">'), item.id);
    assert.match(html.slice(player).match(/<audio\b[^>]*>/u)?.[0] ?? '', /preload="none"/u);
    assert.doesNotMatch(html, /\bautoplay\b/iu);
  }

});

test('제작 모델 정보가 기존 모델 비교 화면을 활성화하지 않는다', () => {
  assert.ok(visible.every((item) => item.models === undefined));
});

test('하단 안내 대신 제작 모델 정보 컴포넌트를 사용한다', () => {
  for (const item of visible) {
    const { html } = renderAgentExperimentGallery(item.id);
    assert.doesNotMatch(html, /aria-label="사용 모델"/u, item.id);
  }
});
