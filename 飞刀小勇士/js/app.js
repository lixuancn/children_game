import { STEP_SECONDS, TOTAL_LEVELS } from './config/constants.js';
import { LEVELS, getLevel } from './config/levels.js';
import { validateLevels } from './domain/level-validator.js';
import { createGameEngine } from './core/game-engine.js';
import { GameState } from './core/state-machine.js';
import { loadSprite } from './adapters/asset-loader.js';
import { createAudioManager } from './adapters/audio-manager.js';
import { createStorageAdapter } from './adapters/storage.js';
import { createCanvasRenderer } from './render/canvas-renderer.js';
import {
  BLIND_BOX_COST, DUPLICATE_REFUND_COINS, LEVEL_REWARD_COINS,
  SHOP_DISPLAY_ITEMS, SHOP_ITEM_BY_ID, drawBlindBox, getEquippedEffects,
} from './config/shop.js';

const $ = (selector) => document.querySelector(selector);
const screens = ['loading-screen', 'menu-screen', 'levels-screen', 'game-screen'];
const storage = createStorageAdapter();
const audio = createAudioManager(storage.value.audio.muted);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer;
let engine;
let countdownToken = 0;
let failureDialogTimer = 0;
let lastFocused = null;
let lastDirection = null;
let shopReturnFocus = null;
let shopPauseInProgress = false;
let resumeAfterShop = false;
let restartCountdownAfterShop = false;

function showScreen(id) {
  screens.forEach((screenId) => $(`#${screenId}`).classList.toggle('hidden', screenId !== id));
}

function announce(text) {
  $('#announcer').textContent = '';
  requestAnimationFrame(() => { $('#announcer').textContent = text; });
}

function showMessage(text) {
  const message = $('#game-message');
  message.classList.remove('show'); message.textContent = text;
  requestAnimationFrame(() => message.classList.add('show'));
}

function hideDialog({ restoreFocus = true } = {}) {
  $('#modal-layer').classList.add('hidden');
  if (restoreFocus && lastFocused?.isConnected) lastFocused.focus();
}

function showDialog({ title, body, art = '★', actions, variant = 'default' }) {
  lastFocused = document.activeElement;
  const modalLayer = $('#modal-layer');
  const dialog = $('#dialog');
  modalLayer.classList.toggle('modal-layer--collision', variant === 'collision');
  dialog.classList.toggle('dialog--collision', variant === 'collision');
  $('#dialog-title').textContent = title;
  $('#dialog-body').textContent = body;
  $('#dialog-art').textContent = art;
  const actionBox = $('#dialog-actions');
  actionBox.replaceChildren();
  actions.forEach((action, index) => {
    const button = document.createElement('button');
    button.className = `button ${action.kind === 'secondary' ? 'button--secondary' : action.kind === 'warm' ? 'button--warm' : 'button--primary'}`;
    button.textContent = action.label;
    button.addEventListener('click', () => { audio.unlock(); audio.play('button'); action.run(); });
    actionBox.append(button);
    if (index === 0) setTimeout(() => {
      if ($('#shop-layer').classList.contains('hidden')) button.focus();
    }, 0);
  });
  modalLayer.classList.remove('hidden');
}

function updateSoundButton() {
  $('#sound-icon').setAttribute('href', `assets/ui-symbols.svg#sound-${audio.muted ? 'off' : 'on'}`);
  $('#sound-button').setAttribute('aria-label', audio.muted ? '打开音效' : '关闭音效');
}

function toggleSound() {
  audio.setMuted(!audio.muted);
  storage.update((save) => { save.audio.muted = audio.muted; });
  updateSoundButton();
  if (!audio.muted) { audio.unlock(); audio.play('button'); }
  announce(audio.muted ? '音效已关闭' : '音效已打开');
}

function updateCoinDisplays() {
  const coins = storage.value.wallet.coins;
  $('#shop-button-coins').textContent = coins;
  $('#shop-coins').textContent = coins;
  $('#shop-button').setAttribute('aria-label', `打开金币商店，当前 ${coins} 金币`);
}

function equipmentName(category, value) {
  return SHOP_ITEM_BY_ID.get(`${category}-${value}`)?.name || '标准';
}

function applyEquippedEffects() {
  const effects = getEquippedEffects(storage.value.shop.equipped);
  engine.setModifiers(effects);
  renderer.setCosmetics(effects);
}

function renderShop() {
  const save = storage.value;
  updateCoinDisplays();
  $('#equipped-summary').textContent = `当前装备：${equipmentName('skin', save.shop.equipped.skin)} · ${equipmentName('size', save.shop.equipped.size)} · ${equipmentName('difficulty', save.shop.equipped.difficulty)}（更换后从下一关生效）`;
  const grid = $('#shop-grid');
  grid.replaceChildren();
  SHOP_DISPLAY_ITEMS.forEach((item) => {
    const owned = save.shop.ownedItems.includes(item.id);
    const equipped = save.shop.equipped[item.category] === item.value;
    const card = document.createElement('article');
    card.className = `shop-card${equipped ? ' equipped' : ''}`;
    const icon = document.createElement('div'); icon.className = 'shop-card-icon'; icon.textContent = item.icon;
    const title = document.createElement('h3'); title.textContent = item.name;
    const description = document.createElement('p'); description.textContent = item.description;
    const action = document.createElement('button'); action.className = `button ${equipped ? 'button--primary' : 'button--secondary'}`;
    action.textContent = equipped ? '✓ 使用中' : owned ? '使用这个' : save.wallet.coins >= item.price ? `购买 · ${item.price} 🪙` : `还差 ${item.price - save.wallet.coins} 🪙`;
    action.disabled = equipped || (!owned && save.wallet.coins < item.price);
    action.addEventListener('click', () => {
      audio.unlock(); audio.play('button');
      if (owned) storage.equipItem(item.id);
      else if (storage.spendCoins(item.price)) storage.unlockAndEquip(item.id);
      $('#shop-result').textContent = `${item.name}已装备，将从下一关生效。`;
      renderShop();
    });
    card.append(icon, title, description, action); grid.append(card);
  });
  $('#blind-box-button').disabled = save.wallet.coins < BLIND_BOX_COST;
  $('#blind-box-button').textContent = save.wallet.coins >= BLIND_BOX_COST ? '抽一次 · 60 🪙' : `还差 ${BLIND_BOX_COST - save.wallet.coins} 🪙`;
}

function openShop() {
  if (!$('#shop-layer').classList.contains('hidden')) return;
  shopReturnFocus = document.activeElement;
  const state = engine?.getState();
  if ([GameState.PLAYING, GameState.KNIFE_FLYING].includes(state)) {
    shopPauseInProgress = true;
    const paused = engine.pause('SHOP');
    resumeAfterShop = paused.accepted;
    shopPauseInProgress = false;
  } else if (state === GameState.READY) {
    countdownToken += 1;
    $('#countdown').classList.add('hidden');
    restartCountdownAfterShop = true;
  }
  $('#modal-layer').setAttribute('aria-hidden', 'true');
  $('#shop-result').textContent = '';
  renderShop();
  $('#shop-layer').classList.remove('hidden');
  $('#shop-close').focus();
}

function closeShop() {
  if ($('#shop-layer').classList.contains('hidden')) return;
  $('#shop-layer').classList.add('hidden');
  $('#modal-layer').removeAttribute('aria-hidden');
  if (resumeAfterShop && engine.getState() === GameState.PAUSED) engine.resume();
  else if (restartCountdownAfterShop && engine.getState() === GameState.READY) beginCountdown();
  resumeAfterShop = false;
  restartCountdownAfterShop = false;
  const dialogButton = $('#modal-layer').classList.contains('hidden') ? null : $('#dialog-actions').querySelector('button:not(:disabled)');
  if (dialogButton) dialogButton.focus();
  else if (shopReturnFocus?.isConnected) shopReturnFocus.focus();
}

function openBlindBox() {
  if (!storage.spendCoins(BLIND_BOX_COST)) {
    $('#shop-result').textContent = '金币还不够，再完成几关吧！';
    return;
  }
  const prize = drawBlindBox();
  const awarded = storage.unlockAndEquip(prize.id, DUPLICATE_REFUND_COINS);
  audio.unlock(); audio.play('clear');
  $('#shop-result').textContent = awarded.duplicate
    ? `抽到重复的${prize.name}，返还 ${DUPLICATE_REFUND_COINS} 金币！`
    : `抽到了${prize.name}！已经装备，下关生效。`;
  renderShop();
}

function renderLevelGrid() {
  const grid = $('#level-grid');
  grid.replaceChildren();
  const save = storage.value;
  LEVELS.forEach((level) => {
    const locked = level.id > save.progress.unlockedLevel;
    const cleared = save.progress.clearedLevels.includes(level.id);
    const button = document.createElement('button');
    button.className = `level-card${locked ? ' locked' : ''}${cleared ? ' cleared' : ''}`;
    button.disabled = locked;
    button.setAttribute('aria-label', locked ? `第 ${level.id} 关，尚未解锁` : `进入第 ${level.id} 关，${level.knifeCount} 把泡沫飞刀`);
    button.innerHTML = `<span class="level-number">${locked ? '🔒' : cleared ? '✓' : level.id}</span><span>第 ${level.id} 关</span><span class="level-detail">${locked ? '尚未解锁' : `${level.knifeCount} 把 · ${level.introText}`}</span>`;
    if (!locked) button.addEventListener('click', () => startLevel(level.id));
    grid.append(button);
  });
}

function showLevels() {
  clearTimeout(failureDialogTimer);
  if (engine && engine.getState() !== GameState.MENU) engine.dispatch({ type: 'EXIT_TO_MENU' });
  hideDialog({ restoreFocus: false });
  renderLevelGrid(); showScreen('levels-screen');
  $('#levels-back').focus();
}

function showMenu() {
  clearTimeout(failureDialogTimer);
  countdownToken += 1;
  if (engine && engine.getState() !== GameState.MENU) engine.dispatch({ type: 'EXIT_TO_MENU' });
  hideDialog({ restoreFocus: false }); showScreen('menu-screen');
  $('#start-button').focus();
}

function beginCountdown() {
  const token = ++countdownToken;
  const overlay = $('#countdown');
  overlay.classList.remove('hidden');
  let number = 3; overlay.textContent = number;
  const tick = () => {
    if (token !== countdownToken) return;
    number -= 1;
    if (number > 0) { overlay.textContent = number; setTimeout(tick, 720); }
    else {
      overlay.textContent = '开始！';
      setTimeout(() => {
        if (token !== countdownToken) return;
        overlay.classList.add('hidden'); engine.beginPlaying(); announce('开始，按空格或点击投掷');
      }, 500);
    }
  };
  setTimeout(tick, 720);
}

function startLevel(levelId, retry = false) {
  clearTimeout(failureDialogTimer);
  const level = getLevel(levelId);
  if (!level || level.id > storage.value.progress.unlockedLevel) return;
  hideDialog({ restoreFocus: false }); showScreen('game-screen');
  applyEquippedEffects();
  const result = retry ? engine.retry() : engine.startLevel(level.id);
  if (!result.accepted) { showMenu(); return; }
  $('#level-label').textContent = `第 ${level.id} 关`;
  $('#remaining-label').textContent = `×${level.knifeCount}`;
  $('#throw-button').disabled = true;
  const hasWind = level.wind && level.wind.mode !== 'NONE';
  $('#wind-badge').classList.toggle('hidden', !hasWind);
  renderer.clearCollisionEvidence();
  lastDirection = null;
  beginCountdown(); announce(`第 ${level.id} 关，${level.introText}${hasWind ? '，注意风会把飞镖吹斜' : ''}`);
}

function retryLevel() {
  const levelId = engine.getSnapshot().levelId;
  startLevel(levelId, true);
}

function pauseGame(reason = 'USER') {
  const result = engine.pause(reason);
  if (!result.accepted) return;
}

function showPauseDialog() {
  showDialog({
    title: '游戏暂停', body: '休息一下，准备好再继续。', art: 'Ⅱ',
    actions: [
      { label: '▶ 继续游戏', run: () => { hideDialog(); engine.resume(); announce('继续游戏'); } },
      { label: '↻ 重新开始', kind: 'secondary', run: retryLevel },
      { label: audio.muted ? '🔊 打开音效' : '🔇 关闭音效', kind: 'secondary', run: () => { toggleSound(); showPauseDialog(); } },
      { label: '▦ 关卡选择', kind: 'warm', run: showLevels },
    ],
  });
}

function showFailureDialog() {
  showDialog({
    title: '这里碰到了！', body: '橙色圆圈标出了两把泡沫飞刀的接触位置。', art: '↗', variant: 'collision',
    actions: [
      { label: '↻ 再试一次', run: retryLevel },
      { label: '▦ 关卡选择', kind: 'secondary', run: showLevels },
    ],
  });
}

function showClearDialog(levelId, completed = false) {
  const nextLevel = Math.min(TOTAL_LEVELS, levelId + 1);
  showDialog({
    title: completed ? '全部完成！' : `第 ${levelId} 关完成！`,
    body: completed ? `三颗星送给勇敢又耐心的你！获得 ${LEVEL_REWARD_COINS} 金币。` : `每一把都找到了自己的位置，获得 ${LEVEL_REWARD_COINS} 金币！`,
    art: completed ? '★★★' : '✓ ★',
    actions: completed ? [
      { label: `↻ 再玩第 ${TOTAL_LEVELS} 关`, run: retryLevel },
      { label: '▦ 选择任意关卡', kind: 'secondary', run: showLevels },
    ] : [
      { label: '▶ 下一关', run: () => startLevel(nextLevel) },
      { label: '↻ 再玩一次', kind: 'secondary', run: retryLevel },
      { label: '▦ 关卡选择', kind: 'secondary', run: showLevels },
    ],
  });
}

function handleEngineEvent(event) {
  const snapshot = engine?.getSnapshot();
  if (event.type === 'STATE_CHANGED') {
    const state = event.payload.to;
    $('#throw-button').disabled = state !== GameState.PLAYING;
    if (state === GameState.PAUSED && !shopPauseInProgress) showPauseDialog();
  } else if (event.type === 'THROW_STARTED') {
    renderer.addEffect('throw'); audio.play('throw');
  } else if (event.type === 'KNIFE_INSERTED') {
    $('#remaining-label').textContent = `×${event.payload.remaining}`;
    renderer.addEffect('hit'); audio.play('hit'); showMessage('命中！'); announce(`命中，还剩 ${event.payload.remaining} 把`);
  } else if (event.type === 'REVERSAL_WARNING') {
    audio.play('warning'); showMessage('小心换向！'); announce('靶盘即将换向');
  } else if (event.type === 'SPEED_CHANGED') {
    const fast = event.payload.pace === 'FAST';
    showMessage(fast ? '加速啦！' : '慢下来啦！');
    announce(fast ? '靶盘开始加速' : '靶盘开始减速');
  } else if (event.type === 'COLLISION') {
    renderer.addEffect('collision', event.payload); audio.play('collision'); announce('碰到了，橙色圆圈标出了接触位置');
    clearTimeout(failureDialogTimer);
    failureDialogTimer = setTimeout(() => {
      if (engine.getState() === GameState.LEVEL_FAILED && engine.getSnapshot().sessionId === event.sessionId) showFailureDialog();
    }, reducedMotion ? 350 : 700);
  } else if (event.type === 'LEVEL_CLEARED' || event.type === 'GAME_COMPLETED') {
    const levelId = event.payload.levelId;
    storage.clearLevel(levelId); storage.addCoins(LEVEL_REWARD_COINS);
    renderer.addEffect('clear'); audio.play('clear'); renderLevelGrid(); updateCoinDisplays();
    announce(event.type === 'GAME_COMPLETED' ? '全部关卡完成' : `第 ${levelId} 关完成`);
    showClearDialog(levelId, event.type === 'GAME_COMPLETED');
  }
  if (snapshot) $('#throw-button').disabled = snapshot.state !== GameState.PLAYING;
}

function bindInputs() {
  const throwKnife = (source) => {
    audio.unlock();
    const result = engine.dispatch({ type: 'THROW', source });
    if (!result.accepted && engine.getState() === GameState.PLAYING) announce('请稍等');
  };
  $('#game-canvas').addEventListener('pointerdown', (event) => { if (event.isPrimary && event.button === 0) throwKnife('pointer'); });
  // `click` also covers keyboard activation and does not fire for a secondary
  // mouse button. The engine remains the single source of throw throttling.
  $('#throw-button').addEventListener('click', () => throwKnife('button'));
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Escape' && !$('#shop-layer').classList.contains('hidden')) {
      event.preventDefault(); closeShop(); return;
    }
    if (event.code === 'Tab' && !$('#shop-layer').classList.contains('hidden')) {
      const buttons = [...$('#shop-layer').querySelectorAll('button:not(:disabled)')];
      if (buttons.length) {
        const first = buttons[0]; const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
      return;
    }
    if (event.code === 'Tab' && !$('#modal-layer').classList.contains('hidden')) {
      const buttons = [...$('#dialog-actions').querySelectorAll('button:not(:disabled)')];
      if (buttons.length) {
        const first = buttons[0]; const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    if (event.code === 'Space' && !event.repeat) {
      if (engine.getState() === GameState.PLAYING && !event.target.closest?.('button')) { event.preventDefault(); throwKnife('keyboard'); }
    }
    if ((event.code === 'KeyP' || event.code === 'Escape') && !event.repeat) {
      if ([GameState.PLAYING, GameState.KNIFE_FLYING].includes(engine.getState())) { event.preventDefault(); pauseGame(); }
      else if (engine.getState() === GameState.PAUSED) { event.preventDefault(); hideDialog(); engine.resume(); }
    }
  });
  $('#start-button').addEventListener('click', () => startLevel(storage.value.progress.unlockedLevel));
  $('#levels-button').addEventListener('click', showLevels);
  $('#levels-back').addEventListener('click', showMenu);
  $('#pause-button').addEventListener('click', () => pauseGame());
  $('#sound-button').addEventListener('click', toggleSound);
  $('#shop-button').addEventListener('click', openShop);
  $('#shop-close').addEventListener('click', closeShop);
  $('#blind-box-button').addEventListener('click', openBlindBox);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && [GameState.PLAYING, GameState.KNIFE_FLYING].includes(engine.getState())) pauseGame('HIDDEN');
  });
  window.addEventListener('blur', () => {
    if ([GameState.PLAYING, GameState.KNIFE_FLYING].includes(engine.getState())) pauseGame('BLUR');
  });
}

function startLoop() {
  let previous = performance.now(); let accumulator = 0;
  function frame(now) {
    try {
      const delta = now - previous; previous = now;
      if (delta > 250 && [GameState.PLAYING, GameState.KNIFE_FLYING].includes(engine.getState())) pauseGame('FRAME_GAP');
      else {
        accumulator += Math.min(delta, 50) / 1000;
        let steps = 0;
        while (accumulator >= STEP_SECONDS && steps < 6) { engine.update(STEP_SECONDS); accumulator -= STEP_SECONDS; steps += 1; }
        if (steps === 6) accumulator = 0;
      }
      const snapshot = engine.getSnapshot();
      if (snapshot.target) {
        renderer.draw(snapshot);
        const wind = snapshot.wind;
        $('#wind-badge').classList.toggle('hidden', !wind?.enabled);
        if (wind?.enabled) {
          const blowingRight = wind.direction > 0;
          $('#wind-arrow').textContent = blowingRight ? '→' : '←';
          const strength = Math.round(Math.abs(wind.velocity));
          $('#wind-text').textContent = `风力 ${strength}`;
          $('#wind-badge').setAttribute('aria-label', `${blowingRight ? '向右' : '向左'}的风，风力 ${strength}`);
        }
        const direction = snapshot.target.direction > 0 ? 'clockwise' : 'counterclockwise';
        if (direction !== lastDirection) {
          lastDirection = direction;
          $('#direction-icon').setAttribute('href', `assets/ui-symbols.svg#direction-${direction}`);
          $('#direction-text').textContent = direction === 'clockwise' ? '顺时针' : '逆时针';
          $('#direction-badge').setAttribute('aria-label', `靶盘${direction === 'clockwise' ? '顺时针' : '逆时针'}旋转`);
        }
        $('#direction-badge').classList.toggle('warning', snapshot.target.phase === 'WARN');
      }
      requestAnimationFrame(frame);
    } catch (error) {
      console.error(error);
      showDialog({ title: '游戏暂时停下了', body: '刷新页面就可以重新进入训练场。', art: '!', actions: [{ label: '刷新页面', run: () => location.reload() }] });
    }
  }
  requestAnimationFrame(frame);
}

async function bootstrap() {
  const validation = validateLevels(LEVELS);
  if (!validation.valid) throw new Error(validation.errors.join('\n'));
  const sprite = await loadSprite('assets/game-sprites-hand-throw-v2.png');
  renderer = createCanvasRenderer($('#game-canvas'), sprite, { reducedMotion, debug: new URLSearchParams(location.search).get('debug') === 'collision' });
  engine = createGameEngine({ levels: LEVELS, onEvent: handleEngineEvent });
  applyEquippedEffects(); bindInputs(); updateSoundButton(); updateCoinDisplays(); renderLevelGrid(); startLoop();
  $('#shop-button').disabled = false;
  $('#app').setAttribute('aria-busy', 'false'); showScreen('menu-screen');
  if (!storage.value.tutorialCompleted) {
    showDialog({
      title: '先说好安全约定', body: '这是卡通泡沫道具游戏，请不要模仿现实中的投掷动作。按空格或点击“投掷”就能玩。', art: '🫧',
      actions: [{ label: '我知道了', run: () => { storage.update((save) => { save.tutorialCompleted = true; }); hideDialog(); $('#start-button').focus(); } }],
    });
  } else $('#start-button').focus();
}

bootstrap().catch((error) => {
  console.error(error);
  $('#loading-text').textContent = '游戏暂时没有准备好，请刷新后再试。';
});
