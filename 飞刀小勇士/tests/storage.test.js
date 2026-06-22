import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorageAdapter, sanitizeSave } from '../js/adapters/storage.js';

test('损坏和越界存档被安全修复', () => {
  const value = sanitizeSave({ version:1, progress:{unlockedLevel:99,clearedLevels:[1,1,12,'2']}, tutorialCompleted:'yes', audio:{muted:true} });
  assert.equal(value.progress.unlockedLevel, 50);
  assert.deepEqual(value.progress.clearedLevels, [1,12,2]);
  assert.equal(value.tutorialCompleted, false);
  assert.equal(value.audio.muted, true);
});

test('小数或非有限解锁关卡不会产生无法进入的关卡编号', () => {
  assert.equal(sanitizeSave({ version:1, progress:{unlockedLevel:2.9}, audio:{} }).progress.unlockedLevel, 2);
  assert.equal(sanitizeSave({ version:1, progress:{unlockedLevel:Infinity}, audio:{} }).progress.unlockedLevel, 1);
});

test('解锁写入幂等且存储异常不阻塞', () => {
  const memory = new Map();
  const fake = { getItem:key => memory.get(key), setItem:(key,value) => memory.set(key,value) };
  const storage = createStorageAdapter(fake);
  storage.clearLevel(1); storage.clearLevel(1);
  assert.equal(storage.value.progress.unlockedLevel, 2);
  assert.deepEqual(storage.value.progress.clearedLevels, [1]);
  const broken = createStorageAdapter({ getItem(){ throw new Error('no'); }, setItem(){ throw new Error('no'); } });
  assert.equal(broken.value.progress.unlockedLevel, 1);
  assert.equal(broken.persistenceAvailable, false);
  const missing = createStorageAdapter(null);
  assert.equal(missing.persistenceAvailable, false);
});

test('最后一关完成后解锁进度停留在第五十关', () => {
  const storage = createStorageAdapter(null);
  storage.clearLevel(50);
  assert.equal(storage.value.progress.unlockedLevel, 50);
  assert.deepEqual(storage.value.progress.clearedLevels, [50]);
});

test('旧版已通关第二十关的存档会自动解锁第二十一关', () => {
  const migrated = sanitizeSave({
    version: 1,
    progress: { unlockedLevel: 20, clearedLevels: [20] },
    audio: {},
  });
  assert.equal(migrated.progress.unlockedLevel, 21);
});

test('金币、商品解锁和装备会持久化并安全校验', () => {
  const storage = createStorageAdapter(null);
  storage.addCoins(100);
  assert.equal(storage.value.wallet.coins, 100);
  assert.equal(storage.spendCoins(60), true);
  assert.equal(storage.value.wallet.coins, 40);
  assert.equal(storage.unlockAndEquip('size-small').accepted, true);
  assert.equal(storage.value.shop.equipped.size, 'small');
  assert.ok(storage.value.shop.ownedItems.includes('size-small'));
  const duplicate = storage.unlockAndEquip('size-small', 30);
  assert.equal(duplicate.duplicate, true);
  assert.equal(storage.value.wallet.coins, 70);
  assert.equal(storage.spendCoins(999), false);
});
