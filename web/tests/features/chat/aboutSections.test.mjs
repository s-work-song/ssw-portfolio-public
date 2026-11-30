import assert from 'node:assert/strict';
import test from 'node:test';
import { ABOUT_SECTIONS, aboutSectionFromPath, aboutTabPathFromPath } from '../../../src/features/chat/navigation.ts';

test('About 탭은 자기 경로와 그 하위 경로를 차지하고, 이름만 비슷한 경로는 차지하지 않는다', () => {
  for (const section of ABOUT_SECTIONS) {
    assert.equal(aboutSectionFromPath(section.path), section);
    assert.equal(aboutSectionFromPath(`${section.path}/`), section);
    assert.equal(aboutTabPathFromPath(`${section.path}-extra`), null, section.path);
    if (section.page !== 'overview') assert.equal(aboutSectionFromPath(`${section.path}/view`), section);
  }
});

test('소개 탭은 About 뿌리 경로 하나뿐이고, About 밖은 어느 탭에도 속하지 않는다', () => {
  assert.equal(aboutSectionFromPath('/about-me/unknown'), null);
  for (const path of ['/', '/settings', '/about', '/about-mex']) assert.equal(aboutSectionFromPath(path), null, path);
});
