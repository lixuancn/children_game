import test from 'node:test';
import assert from 'node:assert/strict';
import { drawBlindBox, getEquippedEffects } from '../js/config/shop.js';

test('盲盒按公开区间返回有效奖品', () => {
  assert.equal(drawBlindBox(() => 0).id, 'size-small');
  assert.equal(drawBlindBox(() => .21).id, 'size-large');
  assert.equal(drawBlindBox(() => .99).id, 'skin-rainbow');
});

test('大小和难度装备转换成明确的游戏参数', () => {
  assert.deepEqual(getEquippedEffects({ size: 'small', difficulty: 'easy', skin: 'star' }), {
    sizeScale: .78, speedMultiplier: .78, skin: 'star',
  });
  assert.deepEqual(getEquippedEffects({ size: 'large', difficulty: 'hard', skin: 'rainbow' }), {
    sizeScale: 1.2, speedMultiplier: 1.28, skin: 'rainbow',
  });
});
