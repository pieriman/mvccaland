import test from 'node:test';
import assert from 'node:assert/strict';
import { computeChiusiSkyLighting, computeChiusiSolarAngles } from './chiusiSolarSky';

test('Chiusi solar model computes accurate seasonal sunrise/sunset length', () => {
  const summer = computeChiusiSolarAngles(new Date('2026-06-21T12:00:00Z'), 13.0);
  const winter = computeChiusiSolarAngles(new Date('2026-12-21T12:00:00Z'), 13.0);

  const summerDayLenMin = summer.sunsetMin - summer.sunriseMin;
  const winterDayLenMin = winter.sunsetMin - winter.sunriseMin;

  assert.ok(summerDayLenMin > 14.5 * 60, `Expected summer day > 14.5h, got ${summerDayLenMin}m`);
  assert.ok(winterDayLenMin < 10.0 * 60, `Expected winter day < 10h, got ${winterDayLenMin}m`);
  assert.ok(summer.altitudeDeg > winter.altitudeDeg + 40);
});

test('Chiusi sky lighting transitions smoothly with zero step jumps across 24 hours', () => {
  const date = new Date('2026-04-15T12:00:00Z');
  let prev = computeChiusiSkyLighting(computeChiusiSolarAngles(date, 0), 'clear', 'rally');

  for (let min = 1; min <= 24 * 60; min++) {
    const h = min / 60; // every 1 minute
    const curr = computeChiusiSkyLighting(computeChiusiSolarAngles(date, h), 'clear', 'rally');
    const horizonJump = Math.max(
      Math.abs(curr.horizonColor.r - prev.horizonColor.r),
      Math.abs(curr.horizonColor.g - prev.horizonColor.g),
      Math.abs(curr.horizonColor.b - prev.horizonColor.b)
    );
    const zenithJump = Math.max(
      Math.abs(curr.zenithColor.r - prev.zenithColor.r),
      Math.abs(curr.zenithColor.g - prev.zenithColor.g),
      Math.abs(curr.zenithColor.b - prev.zenithColor.b)
    );
    assert.ok(horizonJump < 0.02, `Horizon jumped ${horizonJump.toFixed(4)} at hour ${h.toFixed(2)}`);
    assert.ok(zenithJump < 0.02, `Zenith jumped ${zenithJump.toFixed(4)} at hour ${h.toFixed(2)}`);
    prev = curr;
  }
});

test('Weather modes visibly modulate Chiusi daytime sky and fog density', () => {
  const solar = computeChiusiSolarAngles(new Date('2026-05-10T10:30:00Z'), 12.5);
  const clear = computeChiusiSkyLighting(solar, 'clear', 'rally');
  const rain = computeChiusiSkyLighting(solar, 'rain', 'rally');
  const fog = computeChiusiSkyLighting(solar, 'fog', 'rally');
  const snow = computeChiusiSkyLighting(solar, 'snow', 'rally');

  assert.ok(rain.sunIntensity < clear.sunIntensity * 0.65);
  assert.ok(fog.fogDensity > clear.fogDensity * 2.0);
  assert.ok(snow.horizonColor.b > rain.horizonColor.b * 0.9);
  assert.ok(rain.starOpacity === 0 && clear.starOpacity === 0);
});
