// 실제 클라이언트 렌더 틀은 전역 window·document를 깔므로 다른 모듈보다 먼저 불러온다.
import { act, mountClient } from '../../../support/clientRender.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadSiteModule, renderRecorded } from '../../../support/recordedRender.mjs';
import { agentExperiments } from '../../../../src/features/experiments/data/agentExperiments.ts';
import { audioPreviewSource, formatAudioPreviewDuration, groupAudioPreviews, pauseAndResetAudioPreview } from '../../../../src/features/experiments/audio/experimentAudioPreview.ts';

test('프리뷰는 Opus·Lyria·GPT 앨범 순서로 묶고 앨범 내 곡 순서와 원본을 보존한다', () => {
  const track = (album, title) => ({ album, title, src: `/audio/${title}.mp3`, durationSeconds: 20 });
  const input = [track('GPT Dots 리메이크', 'Iron'), track('Opus 5.5', 'Neon'), track('Lyria 3.5', 'Midnight'),
    track('Opus 5.5', 'Pixel'), track('GPT Dots 리메이크', 'Gravity')];
  const original = structuredClone(input);
  const grouped = groupAudioPreviews(input);
  assert.deepEqual(grouped.map(({ album }) => album), ['Opus 5.5', 'Lyria 3.5', 'GPT Dots 리메이크']);
  assert.deepEqual(grouped.map(({ tracks }) => tracks.map(({ title }) => title)), [['Neon', 'Pixel'], ['Midnight'], ['Iron', 'Gravity']]);
  assert.deepEqual(input, original);
  assert.deepEqual(groupAudioPreviews([]), []);
});

test('실제 OSCILLO 프리뷰도 묶음에서 곡을 빠뜨리지 않고 앨범 안 순서와 원본을 보존한다', () => {
  const previews = agentExperiments.find(({ id }) => id === 'oscillo-rhythm-game').audioPreviews;
  const original = structuredClone(previews);
  const grouped = groupAudioPreviews(previews);
  const bySource = (left, right) => left.src.localeCompare(right.src);
  assert.deepEqual(grouped.flatMap(({ tracks }) => tracks).toSorted(bySource), previews.toSorted(bySource));
  for (const { album, tracks } of grouped) {
    assert.deepEqual(tracks, original.filter((track) => track.album === album));
  }
  assert.deepEqual(previews, original);
});

test('음원 경로는 로컬에만 basePath를 붙이고 외부 HTTPS URL은 경로·쿼리·해시까지 보존한다', () => {
  const local = '/media/agent-experiments/example.mp3';
  assert.equal(audioPreviewSource(local, ''), local);
  assert.equal(audioPreviewSource(local, '/ssw-portfolio-public'), `/ssw-portfolio-public${local}`);
  assert.equal(audioPreviewSource(local, '/ssw-portfolio-public/'), `/ssw-portfolio-public${local}`);
  assert.equal(audioPreviewSource(local, '/'), local);
  const remote = 'https://pf-samples.sworksong.workers.dev/games/2d/oscillo/previews/low-b-gravity.b25c0c7934ec.mp3?version=2#preview';
  for (const prefix of ['', '/ssw-portfolio-public', '/ssw-portfolio-public/']) {
    assert.equal(audioPreviewSource(remote, prefix), remote);
  }
  assert.equal(audioPreviewSource('//example.com/preview.mp3', '/portfolio'), '//example.com/preview.mp3');
});

test('프리뷰 길이는 분:초로 표시하고 비정상 길이도 안전하게 처리한다', () => {
  for (const [seconds, expected] of [[0, '0:00'], [19.98, '0:19'], [25, '0:25'], [65, '1:05'],
    [-2, '0:00'], [Number.NaN, '0:00'], [Infinity, '0:00']]) {
    assert.equal(formatAudioPreviewDuration(seconds), expected);
  }
});

test('곡 선택은 이전 재생을 먼저 멈추고 0초로 되돌리며 재생을 시작하지 않는다', () => {
  const calls = [];
  const player = { pause() { calls.push('pause'); }, play() { assert.fail('곡 선택 시 자동 재생 금지'); },
    set currentTime(value) { calls.push(['currentTime', value]); } };
  pauseAndResetAudioPreview(player);
  assert.deepEqual(calls, ['pause', ['currentTime', 0]]);
  assert.doesNotThrow(() => pauseAndResetAudioPreview(null));
});


const React = createRequire(import.meta.url)('react');
const componentNamed = (name) => ({ type }) => typeof type === 'function' && type.name === name;
const GAME_CATEGORY = agentExperiments.find(({ id }) => id === 'oscillo-rhythm-game').category;
/** 앨범 둘(한쪽은 곡이 넷이라 넓은 칸)과 로컬·외부 음원이 섞인 프리뷰다. */
const PREVIEWS = [
  ...[1, 2, 3, 4].map((number) => ({ src: `/media/test/wide-${number}.mp3`, title: `넓은 곡 ${number}`, album: '넓은 앨범', durationSeconds: 20 + number })),
  { src: 'https://samples.example.com/narrow.mp3?v=1', title: '좁은 곡', album: '좁은 앨범', durationSeconds: 30 },
];
const BGM = { src: '/media/test/bgm.mp3', title: '배경음악', model: '모델', caption: '설명' };
const experiment = (overrides) => ({ id: 'audio-sample', category: GAME_CATEGORY, title: '음원 실험', description: '설명', focus: [], ...overrides });

/** 실험 목록만 주어진 것으로 바꾼 실제 AgentExperimentGallery다. */
const gallery = (experiments, stubs = {}) => loadSiteModule('features/experiments/ui/AgentExperimentGallery.tsx', {
  stubs: { 'features/experiments/data/agentExperiments': { agentExperiments: experiments, agentExperimentDrafts: [] }, ...stubs },
}).default;
const withBasePath = (t, basePath) => {
  const previous = process.env.NEXT_PUBLIC_BASE_PATH;
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_BASE_PATH;
    else process.env.NEXT_PUBLIC_BASE_PATH = previous;
  });
  process.env.NEXT_PUBLIC_BASE_PATH = basePath;
};

test('프리뷰 UI는 수동 재생 플레이어 하나에 basePath를 붙인 MP3만 싣고 실험마다 새로 그린다', (t) => {
  withBasePath(t, '/base-test');
  const view = renderRecorded(gallery([experiment({ audioPreviews: PREVIEWS })]));
  const players = view.filter(({ type }) => type === 'audio');
  assert.equal(players.length, 1);
  const [player] = players;
  // 첫 곡을 고른 상태로 시작하고, 곡이 바뀌면 key로 플레이어를 새로 만든다.
  assert.equal(player.key, PREVIEWS[0].src);
  assert.equal(player.props.controls, true);
  assert.equal(player.props.preload, 'none');
  for (const name of ['autoPlay', 'download']) assert.equal(player.props[name], undefined, name);
  const sources = view.filter(({ type }) => type === 'source');
  assert.deepEqual(sources.map(({ props }) => [props.src, props.type]), [[audioPreviewSource(PREVIEWS[0].src, '/base-test'), 'audio/mpeg']]);
  assert.equal(sources[0].props.src, `/base-test${PREVIEWS[0].src}`);
  // 외부 음원은 주소를 그대로 쓴다.
  const remote = renderRecorded(gallery([experiment({ audioPreviews: [PREVIEWS[4], ...PREVIEWS.slice(0, 4)] })]));
  assert.equal(remote.find(({ type }) => type === 'source').props.src, PREVIEWS[4].src);

  // 곡 단추는 앨범 묶음 순서로 놓이고 고른 곡만 눌린 상태다.
  const trackButtons = view.filter(({ type, props }) => type === 'button' && 'aria-pressed' in props && PREVIEWS.some(({ title }) => props['aria-label']?.includes(title)));
  const grouped = groupAudioPreviews(PREVIEWS).flatMap(({ tracks }) => tracks);
  assert.equal(trackButtons.length, PREVIEWS.length);
  assert.deepEqual(trackButtons.map(({ key }) => key), grouped.map(({ src }) => src));
  assert.deepEqual(trackButtons.map(({ props }) => props['aria-pressed']), grouped.map(({ src }) => src === PREVIEWS[0].src));
  // 곡을 고르면 지금 플레이어를 멈추고 0초로 돌린다. 재생은 시작하지 않는다.
  const calls = [];
  player.props.ref.current = { pause: () => calls.push('pause'), play: () => assert.fail('곡 선택 시 자동 재생 금지'), set currentTime(value) { calls.push(['currentTime', value]); } };
  trackButtons[1].props.onClick();
  assert.deepEqual(calls, ['pause', ['currentTime', 0]]);

  // 실험 카드는 실험 id를 key로 써서 다른 실험으로 넘어가면 프리뷰 상태를 새로 시작한다.
  assert.equal(view.find(({ type, props }) => type === 'article' && props['data-agent-experiment-id'] === 'audio-sample').key, 'audio-sample');
});

test('BGM과 프리뷰는 각자 있을 때만 그린다', () => {
  const both = renderRecorded(gallery([experiment({ audio: BGM, audioPreviews: PREVIEWS })]));
  assert.deepEqual(both.find(componentNamed('ExperimentAudio')).props, { title: '음원 실험', audio: BGM });
  assert.equal(both.find(componentNamed('ExperimentAudioPreviews')).props.previews, PREVIEWS);
  assert.equal(both.filter(({ type }) => type === 'audio').length, 2);
  const bgmOnly = renderRecorded(gallery([experiment({ audio: BGM, audioPreviews: [] })]));
  assert.equal(bgmOnly.filter(componentNamed('ExperimentAudioPreviews')).length, 0);
  assert.equal(bgmOnly.filter(componentNamed('ExperimentAudio')).length, 1);
  const neither = renderRecorded(gallery([experiment({})]));
  assert.equal(neither.filter(({ type }) => type === 'audio').length, 0);
});

test('많은 곡의 앨범은 넓은 칸으로 표시한다', () => {
  const view = renderRecorded(gallery([experiment({ audioPreviews: PREVIEWS })]));
  const albums = view.filter(({ type }) => type === 'fieldset');
  assert.deepEqual(albums.map(({ key }) => key), groupAudioPreviews(PREVIEWS).map(({ album }) => album));
  for (const album of albums) {
    const count = PREVIEWS.filter((track) => track.album === album.key).length;
    assert.equal(album.props.className.split(' ').includes('audioAlbumWide'), count > 3, album.key);
  }
});

test('다른 곡을 고르거나 실험을 떠나면 이전 플레이어를 멈춘다', async (t) => {
  const previousObserver = globalThis.ResizeObserver;
  t.after(() => { globalThis.ResizeObserver = previousObserver; });
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  // 기록 링크는 next/link 틀의 클라이언트 전용 속성 경고만 내므로 빈 틀로 둔다.
  const Gallery = gallery([experiment({ audioPreviews: PREVIEWS })], {
    'features/logs/navigation/LogReadingLink': { __esModule: true, default: () => null },
  });
  const view = await mountClient(React.createElement(Gallery));
  const walk = function* (node) { yield node; for (const child of node.childNodes) yield* walk(child); };
  const nodes = (name) => [...walk(view.container)].filter((node) => node.nodeName === name);
  const reactProps = (node) => node[Object.keys(node).find((key) => key.startsWith('__reactProps$'))];
  const log = [];
  const watch = (player, name) => Object.assign(player, { pause: () => log.push(['pause', name]), play: () => assert.fail('자동 재생 금지') });

  const [first] = nodes('AUDIO');
  watch(first, 'first');
  const next = nodes('BUTTON').find((button) => button.getAttribute('aria-pressed') === 'false' && reactProps(button)['aria-label']?.includes(PREVIEWS[1].title));
  await act(() => reactProps(next).onClick());
  // 누를 때 한 번(처음으로 되돌리기), 플레이어가 바뀌며 정리할 때 한 번 멈춘다.
  assert.deepEqual(log, [['pause', 'first'], ['pause', 'first']]);
  assert.equal(first.currentTime, 0);
  const [second] = nodes('AUDIO');
  assert.notEqual(second, first);
  assert.equal(nodes('SOURCE')[0].getAttribute('src'), PREVIEWS[1].src);
  watch(second, 'second');
  await view.unmount();
  assert.deepEqual(log.at(-1), ['pause', 'second']);
});
