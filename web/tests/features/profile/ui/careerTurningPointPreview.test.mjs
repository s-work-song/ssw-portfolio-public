import assert from 'node:assert/strict';
import test from 'node:test';
import { loadSiteModule, renderRecorded, renderSitePage } from '../../../support/recordedRender.mjs';

test('경력 전환 섹션은 자기소개서의 기존 서사 뒤에 배치하고 레이아웃으로 빼지 않는다', async () => {
  const page = await renderSitePage('app/about-me/cover-letter/page.tsx');
  const preview = page.filter(({ type }) => typeof type === 'function' && type.name === 'CareerTurningPointPreview');
  assert.equal(preview.length, 1);
  // 실제 화면 순서: 자기소개서 서사 패널 다음에 경력 전환 섹션이 한 번 나온다.
  const own = renderRecorded(loadSiteModule('features/profile/ui/CareerTurningPointPreview.tsx').default);
  const sectionId = own.find(({ type }) => type === 'section')?.props.id;
  assert.ok(sectionId);
  const story = page.html.indexOf('id="cover-letter-story"');
  const turningPoint = page.html.indexOf(`id="${sectionId}"`);
  assert.ok(story >= 0 && turningPoint > story);
  assert.equal(page.html.split(`id="${sectionId}"`).length - 1, 1);

  // 소개 하위 경로가 공유하는 레이아웃은 이 섹션을 그리지 않는다.
  const layout = renderRecorded(loadSiteModule('app/about-me/layout.tsx', { pathname: '/about-me/cover-letter' }).default, { children: null });
  assert.equal(layout.filter(({ type }) => typeof type === 'function' && type.name === 'CareerTurningPointPreview').length, 0);
  assert.doesNotMatch(layout.html, /career-gap|career-turning-point/u);
});
