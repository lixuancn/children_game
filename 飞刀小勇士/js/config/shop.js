export const LEVEL_REWARD_COINS = 20;
export const BLIND_BOX_COST = 60;
export const DUPLICATE_REFUND_COINS = 30;

export const SHOP_ITEMS = Object.freeze([
  { id: 'size-small', category: 'size', value: 'small', name: '迷你飞镖', icon: '↘', price: 80, description: '飞镖和碰撞范围缩小，更容易找到空位。' },
  { id: 'size-large', category: 'size', value: 'large', name: '巨型飞镖', icon: '↗', price: 80, description: '飞镖变大，挑战也会更难。' },
  { id: 'difficulty-easy', category: 'difficulty', value: 'easy', name: '轻松徽章', icon: '☁', price: 120, description: '转盘速度降低 22%。' },
  { id: 'difficulty-hard', category: 'difficulty', value: 'hard', name: '高手徽章', icon: '⚡', price: 90, description: '转盘速度提高 28%。' },
  { id: 'skin-star', category: 'skin', value: 'star', name: '星光飞镖', icon: '★', price: 100, description: '换成发光的星蓝配色。' },
  { id: 'skin-rainbow', category: 'skin', value: 'rainbow', name: '彩虹飞镖', icon: '🌈', price: 160, description: '换成亮眼的彩虹配色。' },
]);

export const DEFAULT_SHOP_STATE = Object.freeze({
  ownedItems: Object.freeze(['size-normal', 'difficulty-normal', 'skin-classic']),
  equipped: Object.freeze({ size: 'normal', difficulty: 'normal', skin: 'classic' }),
});

const DEFAULT_ITEMS = Object.freeze([
  { id: 'size-normal', category: 'size', value: 'normal', name: '标准大小', icon: '◆', price: 0, description: '恢复标准飞镖大小。' },
  { id: 'difficulty-normal', category: 'difficulty', value: 'normal', name: '标准难度', icon: '●', price: 0, description: '恢复关卡原本速度。' },
  { id: 'skin-classic', category: 'skin', value: 'classic', name: '经典飞镖', icon: '🎯', price: 0, description: '换回经典泡沫飞镖。' },
]);

export const ALL_SHOP_ITEMS = Object.freeze([...DEFAULT_ITEMS, ...SHOP_ITEMS]);
export const SHOP_DISPLAY_ITEMS = ALL_SHOP_ITEMS;
export const SHOP_ITEM_BY_ID = new Map(ALL_SHOP_ITEMS.map((item) => [item.id, item]));

const BLIND_POOL = Object.freeze([
  { id: 'size-small', weight: 20 },
  { id: 'size-large', weight: 20 },
  { id: 'difficulty-easy', weight: 20 },
  { id: 'difficulty-hard', weight: 15 },
  { id: 'skin-star', weight: 15 },
  { id: 'skin-rainbow', weight: 10 },
]);

export function drawBlindBox(random = Math.random) {
  const total = BLIND_POOL.reduce((sum, prize) => sum + prize.weight, 0);
  let ticket = Math.min(.999999999, Math.max(0, random())) * total;
  for (const prize of BLIND_POOL) {
    ticket -= prize.weight;
    if (ticket < 0) return SHOP_ITEM_BY_ID.get(prize.id);
  }
  return SHOP_ITEM_BY_ID.get(BLIND_POOL.at(-1).id);
}

export function getEquippedEffects(equipped) {
  const sizeScale = equipped.size === 'small' ? .78 : equipped.size === 'large' ? 1.2 : 1;
  const speedMultiplier = equipped.difficulty === 'easy' ? .78 : equipped.difficulty === 'hard' ? 1.28 : 1;
  return { sizeScale, speedMultiplier, skin: equipped.skin || 'classic' };
}
