import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeQualityPresetProfile,
  createAdaptivePerfState,
  detectMobileDevice,
  stepAdaptivePerf,
} from './perfScaler';

test('detectMobileDevice identifies Android flagship phones cleanly without matching desktops', () => {
  assert.equal(
    detectMobileDevice({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      maxTouchPoints: 5,
      screenWidth: 412,
      screenHeight: 915,
    }),
    true
  );

  assert.equal(
    detectMobileDevice({
      userAgent:
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      maxTouchPoints: 0,
      screenWidth: 1440,
      screenHeight: 900,
    }),
    false
  );
});

test('computeQualityPresetProfile caps mobile DPR, shadow map and anisotropy conservatively while keeping crisp quality', () => {
  const s24Profile = computeQualityPresetProfile('ultra', true, 3.0, false);
  assert.equal(s24Profile.targetDpr, 2.0);
  assert.equal(s24Profile.shadowSize, 1024);
  assert.equal(s24Profile.maxAnisotropy, 4);
  assert.ok(s24Profile.cloudLimit <= 2200);

  const desktopProfile = computeQualityPresetProfile('high', false, 2.0, false);
  assert.equal(desktopProfile.targetDpr, 2.0);
  assert.equal(desktopProfile.maxAnisotropy, 8);
});

test('stepAdaptivePerf resists single frame spikes and steps down DPR cleanly on sustained lag, then recovers on headroom', () => {
  const state = createAdaptivePerfState(2.0, 1.0, true, 1.0);

  // Brief 45ms spike (e.g. initial shader compile) should NOT drop tier immediately
  const spikeRes = stepAdaptivePerf(state, 45, 0.045);
  assert.equal(spikeRes.changedDpr, false);
  assert.equal(state.tierLevel, 0);

  // Sustained ~32ms frames over ~2 seconds should step down tier & DPR smoothly
  let dropped = false;
  for (let i = 0; i < 80; i++) {
    const r = stepAdaptivePerf(state, 32, 0.032);
    if (r.changedDpr) dropped = true;
  }
  assert.equal(dropped, true);
  assert.ok(state.tierLevel >= 1);
  assert.ok(state.currentDpr < 2.0);
  assert.ok(state.currentDpr >= 1.0);

  // Sustained ~12ms headroom over ~8 seconds should recover back up
  let recovered = false;
  const midTier = state.tierLevel;
  for (let i = 0; i < 500; i++) {
    const r = stepAdaptivePerf(state, 12, 0.016);
    if (r.changedDpr && state.tierLevel < midTier) {
      recovered = true;
      break;
    }
  }
  assert.equal(recovered, true);
});
