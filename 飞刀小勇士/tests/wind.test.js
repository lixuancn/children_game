import test from 'node:test';
import assert from 'node:assert/strict';
import { createWindRuntime, updateWind } from '../js/core/wind.js';

test('第三十关的稳定风保持明确方向和风速', () => {
  const wind = createWindRuntime({ wind: { mode:'STEADY', direction:'RIGHT', strength:90 } }, () => .5);
  updateWind(wind, 3);
  assert.equal(wind.enabled, true);
  assert.equal(wind.direction, 1);
  assert.equal(wind.velocity, 90);
});

test('阵风会改变强度但不会偷偷反向', () => {
  const wind = createWindRuntime({ wind: { mode:'GUSTING', direction:'LEFT', strength:120, frequencyHz:.5 } }, () => 0);
  const first = updateWind(wind, 0).velocity;
  const second = updateWind(wind, .5).velocity;
  assert.ok(first < 0 && second < 0);
  assert.notEqual(first, second);
  assert.ok(Math.abs(first) <= 120 && Math.abs(second) <= 120);
});
