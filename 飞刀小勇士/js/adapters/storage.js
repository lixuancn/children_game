import { SAVE_KEY, TOTAL_LEVELS } from '../config/constants.js';
import { DEFAULT_SHOP_STATE, SHOP_ITEM_BY_ID } from '../config/shop.js';

export function defaultSave() {
  return {
    version: 1,
    progress: { unlockedLevel: 1, clearedLevels: [] },
    wallet: { coins: 0 },
    shop: { ownedItems: [...DEFAULT_SHOP_STATE.ownedItems], equipped: { ...DEFAULT_SHOP_STATE.equipped } },
    tutorialCompleted: false,
    audio: { muted: false },
  };
}

export function sanitizeSave(value) {
  const fallback = defaultSave();
  if (!value || typeof value !== 'object' || value.version !== 1) return fallback;
  const unlockedValue = Number(value.progress?.unlockedLevel);
  let unlocked = Number.isFinite(unlockedValue)
    ? Math.max(1, Math.min(TOTAL_LEVELS, Math.trunc(unlockedValue)))
    : 1;
  const cleared = [...new Set((Array.isArray(value.progress?.clearedLevels) ? value.progress.clearedLevels : [])
    .map(Number).filter((level) => Number.isInteger(level) && level >= 1 && level <= TOTAL_LEVELS))];
  if (cleared.length) unlocked = Math.max(unlocked, Math.min(TOTAL_LEVELS, Math.max(...cleared) + 1));
  const coinValue = Number(value.wallet?.coins);
  const coins = Number.isFinite(coinValue) ? Math.max(0, Math.min(999999, Math.trunc(coinValue))) : 0;
  const ownedItems = [...new Set([
    ...DEFAULT_SHOP_STATE.ownedItems,
    ...(Array.isArray(value.shop?.ownedItems) ? value.shop.ownedItems : []),
  ].filter((id) => SHOP_ITEM_BY_ID.has(id)))];
  const equipped = { ...DEFAULT_SHOP_STATE.equipped };
  for (const category of ['size', 'difficulty', 'skin']) {
    const selected = String(value.shop?.equipped?.[category] || '');
    const itemId = `${category}-${selected}`;
    const item = SHOP_ITEM_BY_ID.get(itemId);
    if (item?.category === category && ownedItems.includes(itemId)) equipped[category] = selected;
  }
  return {
    version: 1,
    progress: { unlockedLevel: unlocked, clearedLevels: cleared },
    wallet: { coins },
    shop: { ownedItems, equipped },
    tutorialCompleted: value.tutorialCompleted === true,
    audio: { muted: value.audio?.muted === true },
  };
}

export function createStorageAdapter(storage) {
  let value = defaultSave();
  let available = true;
  let backend = storage;
  try {
    if (arguments.length === 0) backend = globalThis.localStorage;
    if (!backend) available = false;
    const raw = backend?.getItem(SAVE_KEY);
    if (raw) value = sanitizeSave(JSON.parse(raw));
  } catch { available = false; }
  function persist() {
    try {
      if (!backend) { available = false; return; }
      backend.setItem(SAVE_KEY, JSON.stringify(value));
    }
    catch { available = false; }
  }
  return {
    get value() { return value; },
    get persistenceAvailable() { return available; },
    update(mutator) { const draft = structuredClone(value); mutator(draft); value = sanitizeSave(draft); persist(); return value; },
    addCoins(amount) {
      const safeAmount = Number.isFinite(Number(amount)) ? Math.max(0, Math.trunc(Number(amount))) : 0;
      return this.update((draft) => { draft.wallet.coins += safeAmount; });
    },
    spendCoins(amount) {
      const price = Number.isFinite(Number(amount)) ? Math.max(0, Math.trunc(Number(amount))) : Infinity;
      if (value.wallet.coins < price) return false;
      this.update((draft) => { draft.wallet.coins -= price; });
      return true;
    },
    unlockAndEquip(itemId, duplicateRefund = 0) {
      const item = SHOP_ITEM_BY_ID.get(itemId);
      if (!item) return { accepted: false, duplicate: false };
      const duplicate = value.shop.ownedItems.includes(itemId);
      this.update((draft) => {
        if (!draft.shop.ownedItems.includes(itemId)) draft.shop.ownedItems.push(itemId);
        else draft.wallet.coins += Math.max(0, Math.trunc(duplicateRefund));
        draft.shop.equipped[item.category] = item.value;
      });
      return { accepted: true, duplicate };
    },
    equipItem(itemId) {
      const item = SHOP_ITEM_BY_ID.get(itemId);
      if (!item || !value.shop.ownedItems.includes(itemId)) return false;
      this.update((draft) => { draft.shop.equipped[item.category] = item.value; });
      return true;
    },
    clearLevel(levelId) {
      return this.update((draft) => {
        if (!draft.progress.clearedLevels.includes(levelId)) draft.progress.clearedLevels.push(levelId);
        draft.progress.unlockedLevel = Math.max(draft.progress.unlockedLevel, Math.min(TOTAL_LEVELS, levelId + 1));
      });
    },
  };
}
