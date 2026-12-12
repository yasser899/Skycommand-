import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDistanceMeters,
  getBatteryDisplayName,
  getBatteryStatusText,
  getLauncherDisplayName,
  getLauncherStatusText,
  resolveHudLayoutMetrics,
} from './hudState';

test('resolveHudLayoutMetrics detects S24 Ultra portrait & landscape cleanly', () => {
  const s24Portrait = resolveHudLayoutMetrics(412, 915);
  assert.equal(s24Portrait.orientation, 'portrait');
  assert.equal(s24Portrait.compactPortrait, true);
  assert.equal(s24Portrait.compactLandscape, false);
  assert.equal(s24Portrait.defaultSection, null);

  const s24Landscape = resolveHudLayoutMetrics(915, 412);
  assert.equal(s24Landscape.orientation, 'landscape');
  assert.equal(s24Landscape.compactLandscape, true);
  assert.equal(s24Landscape.defaultSection, null);

  const desktop = resolveHudLayoutMetrics(1440, 900);
  assert.equal(desktop.orientation, 'landscape');
  assert.equal(desktop.compactLandscape, false);
  assert.equal(desktop.defaultSection, 'launchers');
});

test('battery and launcher status helpers return accurate Arabic labels', () => {
  assert.equal(getBatteryDisplayName('iron_dome'), 'بطارية القبة الحديدية');
  assert.equal(getBatteryDisplayName('s400'), 'منظومة S-400 تريومف');
  assert.equal(getBatteryDisplayName('cram'), 'منظومة الدفاع القريب C-RAM');

  assert.deepEqual(
    getBatteryStatusText({
      id: 'bat_1',
      batteryType: 'iron_dome',
      ammo: 18,
      maxAmmo: 20,
      reloadTimer: 0,
      autoIntercept: true,
      radarRange: 760,
    }),
    { label: 'جاهز للاعتراض', tone: 'ready' }
  );

  assert.deepEqual(
    getBatteryStatusText({
      id: 'bat_2',
      batteryType: 's400',
      ammo: 0,
      maxAmmo: 4,
      reloadTimer: 8.4,
      autoIntercept: true,
      radarRange: 2500,
    }),
    { label: 'تلقيم (8.4ث)', tone: 'reload' }
  );

  assert.deepEqual(
    getBatteryStatusText({
      id: 'bat_3',
      batteryType: 'cram',
      ammo: 1200,
      maxAmmo: 1550,
      reloadTimer: 0,
      autoIntercept: false,
      radarRange: 320,
    }),
    { label: 'إيقاف تلقائي', tone: 'standby' }
  );

  assert.equal(getLauncherDisplayName('katyusha'), 'راجمة كتيوشا (20 صاروخ)');
  assert.equal(getLauncherDisplayName('ballistic'), 'منصة إطلاق بالستي');

  assert.deepEqual(
    getLauncherStatusText({
      id: 'kat_1',
      launcherType: 'katyusha',
      ammo: 14,
      maxAmmo: 20,
      fireCooldown: 0,
      salvoRemaining: 14,
    }),
    { label: 'رشقة جارية (14)', tone: 'salvo' }
  );

  assert.equal(formatDistanceMeters(760), '760 م');
  assert.equal(formatDistanceMeters(2500), '2.5 كم');
});
