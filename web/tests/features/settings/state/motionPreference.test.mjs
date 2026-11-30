import assert from 'node:assert/strict';
import test from 'node:test';
import { motionReduced, shouldReduceMotion } from '../../../../src/features/settings/state/motionPreference.ts';

/** 문서 루트의 모션 설정과 운영체제 설정만 가진 가짜 창이다. 미디어쿼리를 읽었는지도 센다. */
function fakeView(motion, systemReduced) {
  const view = {
    queried: 0,
    document: { documentElement: { dataset: motion === undefined ? {} : { motion } } },
    matchMedia() {
      view.queried += 1;
      return { matches: systemReduced };
    },
  };
  return view;
}

test('사이트 설정 "항상 켬"과 "항상 끔"은 운영체제의 모션 줄이기보다 앞선다', () => {
  for (const systemReduced of [false, true]) {
    assert.equal(motionReduced('on', systemReduced), false);
    assert.equal(motionReduced('off', systemReduced), true);
    for (const [setting, reduced] of [['on', false], ['off', true]]) {
      const view = fakeView(setting, systemReduced);
      assert.equal(shouldReduceMotion(undefined, view), reduced);
      assert.equal(view.queried, 0, '사이트 설정이 정하면 운영체제 설정을 읽지 않는다');
    }
  }
});

test('"시스템 따름"과 아직 심기지 않은 값은 운영체제의 모션 줄이기를 따른다', () => {
  for (const setting of ['system', undefined, 'unknown']) {
    for (const systemReduced of [false, true]) {
      assert.equal(motionReduced(setting, systemReduced), systemReduced);
      assert.equal(shouldReduceMotion(undefined, fakeView(setting, systemReduced)), systemReduced);
    }
  }
});

test('넘긴 설정 값이 문서 루트의 값보다 먼저다', () => {
  assert.equal(shouldReduceMotion('off', fakeView('on', false)), true);
  assert.equal(shouldReduceMotion('on', fakeView('off', true)), false);
  assert.equal(shouldReduceMotion('system', fakeView('on', true)), true);
});
