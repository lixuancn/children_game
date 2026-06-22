import test from 'node:test';
import assert from 'node:assert/strict';
import { degToRad } from '../js/domain/angles.js';
import { LEVELS } from '../js/config/levels.js';
import { createMotionRuntime, updateMotion } from '../js/core/scheduler.js';

test('第十关开始严格交替快慢速度', () => {
  const level = LEVELS[9];
  const events = [];
  const rng = () => .5;
  const target = createMotionRuntime(level, rng);

  assert.equal(target.cruiseSpeedRadSec, degToRad(level.speedDegSec.min));

  updateMotion(target, level, level.speedChange.intervalSec, 1 / 120, rng, (type, payload) => events.push({ type, payload }));
  assert.equal(target.cruiseSpeedRadSec, degToRad(level.speedDegSec.max));
  assert.deepEqual(events.at(-1), { type: 'SPEED_CHANGED', payload: { pace: 'FAST' } });

  updateMotion(target, level, level.speedChange.intervalSec * 2, 1 / 120, rng, (type, payload) => events.push({ type, payload }));
  assert.equal(target.cruiseSpeedRadSec, degToRad(level.speedDegSec.min));
  assert.deepEqual(events.at(-1), { type: 'SPEED_CHANGED', payload: { pace: 'SLOW' } });
});

test('难度装备会等比例改变整段快慢速度', () => {
  const level = LEVELS[9];
  const target = createMotionRuntime(level, () => .5, .78);
  assert.equal(target.cruiseSpeedRadSec, degToRad(level.speedDegSec.min) * .78);
  updateMotion(target, level, level.speedChange.intervalSec, 1 / 120, () => .5, () => {});
  assert.equal(target.cruiseSpeedRadSec, degToRad(level.speedDegSec.max) * .78);
});
