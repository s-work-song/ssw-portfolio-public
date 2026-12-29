import assert from 'node:assert/strict';
import test from 'node:test';
import { bgmSeekTargetForKey, clampBgmSeek } from '../../../src/features/bgm/bgmPosition.ts';

const DURATION = 180;

test('옮길 자리는 곡 처음과 끝 바로 앞 사이로 맞춘다', () => {
  assert.equal(clampBgmSeek(-10, DURATION), 0);
  assert.equal(clampBgmSeek(Number.NaN, DURATION), 0);
  assert.equal(clampBgmSeek(60, DURATION), 60);
  const end = clampBgmSeek(DURATION + 10, DURATION);
  assert.ok(end < DURATION && end > DURATION - 1);
  assert.equal(clampBgmSeek(5, 0), 0);
});

test('방향키는 앞뒤로 옮기고 PageUp·PageDown은 방향키보다 크게 옮긴다', () => {
  const at = 60;
  const right = bgmSeekTargetForKey('ArrowRight', at, DURATION);
  const left = bgmSeekTargetForKey('ArrowLeft', at, DURATION);
  assert.ok(right > at && left < at);
  assert.equal(bgmSeekTargetForKey('ArrowUp', at, DURATION), right);
  assert.equal(bgmSeekTargetForKey('ArrowDown', at, DURATION), left);
  assert.ok(bgmSeekTargetForKey('PageUp', at, DURATION) > right);
  assert.ok(bgmSeekTargetForKey('PageDown', at, DURATION) < left);
});

test('Home은 처음, End는 끝 바로 앞이고 방향키도 곡 밖으로 나가지 않는다', () => {
  assert.equal(bgmSeekTargetForKey('Home', 90, DURATION), 0);
  assert.equal(bgmSeekTargetForKey('End', 90, DURATION), clampBgmSeek(DURATION, DURATION));
  assert.equal(bgmSeekTargetForKey('ArrowLeft', 1, DURATION), 0);
  assert.equal(bgmSeekTargetForKey('PageUp', DURATION - 1, DURATION), clampBgmSeek(DURATION, DURATION));
});

test('길이를 모르거나 막대가 다루지 않는 키면 옮기지 않는다', () => {
  assert.equal(bgmSeekTargetForKey('ArrowRight', 0, null), null);
  assert.equal(bgmSeekTargetForKey('End', 0, 0), null);
  assert.equal(bgmSeekTargetForKey('Tab', 30, DURATION), null);
  assert.equal(bgmSeekTargetForKey('Enter', 30, DURATION), null);
});
