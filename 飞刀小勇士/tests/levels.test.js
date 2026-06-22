import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../js/config/levels.js';
import { validateLevels } from '../js/domain/level-validator.js';

test('五十关配置合法且前二十关难度已提高', () => {
  assert.deepEqual(validateLevels(LEVELS), { valid: true, errors: [] });
  assert.equal(LEVELS.length, 50);
  assert.equal(LEVELS[0].initialDirection, 'CW');
  assert.equal(LEVELS[0].knifeCount, 6);
  assert.ok(LEVELS[0].speedDegSec.min >= 65);
  assert.equal(LEVELS[0].reversal.mode, 'NONE');
  assert.equal(LEVELS[1].initialDirection, 'CCW');
  assert.equal(LEVELS[1].reversal.mode, 'NONE');
  assert.ok(LEVELS.every((level) => level.knifeCount >= 5 && level.knifeCount <= 10));
  assert.ok(LEVELS.every((level) => level.collision.minSeparationDeg <= 10));
  assert.ok(LEVELS.some((level) => level.speedMode === 'SMOOTH'));
  assert.ok(LEVELS.slice(2).some((level) => level.reversal.mode !== 'NONE'));
  assert.ok(LEVELS.slice(9).every((level) => level.speedMode === 'ALTERNATING'));
  assert.ok(LEVELS.slice(9).every((level) => level.speedDegSec.max > level.speedDegSec.min));
  assert.ok(LEVELS[19].speedDegSec.max >= 175);
  assert.ok(LEVELS[49].speedDegSec.max >= 250);
  assert.ok(LEVELS[49].speedChange.intervalSec < 1);
  assert.ok(LEVELS.slice(0, 29).every((level) => !level.wind || level.wind.mode === 'NONE'));
  assert.ok(LEVELS.slice(29).every((level) => ['STEADY', 'GUSTING'].includes(level.wind.mode) && level.wind.strength > 0));
});

test('校验器拒绝超量飞刀和无解容量', () => {
  const invalid = LEVELS.map((level) => ({ ...level, speedDegSec: {...level.speedDegSec}, collision: {...level.collision} }));
  invalid[0].knifeCount = 11;
  invalid[0].collision.minSeparationDeg = 40;
  const result = validateLevels(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.errors.length >= 2);
});
