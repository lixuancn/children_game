import test from 'node:test';
import assert from 'node:assert/strict';
import { circularDistance, degToRad, normalizeAngle } from '../js/domain/angles.js';

test('角度归一化到一个完整圆周', () => {
  assert.equal(normalizeAngle(Math.PI * 2), 0);
  assert.ok(Math.abs(normalizeAngle(-Math.PI / 2) - Math.PI * 1.5) < 1e-12);
});

test('环形距离正确跨过 0 度边界', () => {
  assert.ok(Math.abs(circularDistance(degToRad(355), degToRad(5)) - degToRad(10)) < 1e-12);
  assert.equal(circularDistance(0, Math.PI), Math.PI);
});
