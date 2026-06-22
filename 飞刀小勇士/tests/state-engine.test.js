import test from 'node:test';
import assert from 'node:assert/strict';
import { createStateMachine, GameState } from '../js/core/state-machine.js';
import { createGameEngine } from '../js/core/game-engine.js';
import { circularDistance } from '../js/domain/angles.js';

const level = { id:1, knifeCount:1, initialDirection:'CW', speedDegSec:{min:45,max:45}, speedMode:'CONSTANT', reversal:{mode:'NONE',warningSec:.4,transitionSec:.4}, speedChange:{intervalSec:0,transitionSec:.4}, collision:{minSeparationDeg:9}, introText:'测试' };

test('状态机拒绝重复投掷并能从飞行状态暂停恢复', () => {
  const machine = createStateMachine();
  assert.equal(machine.transition('THROW').accepted, false);
  machine.transition('START_LEVEL'); machine.transition('COUNTDOWN_DONE'); machine.transition('THROW');
  assert.equal(machine.getState(), GameState.KNIFE_FLYING);
  assert.equal(machine.transition('THROW').accepted, false);
  machine.transition('PAUSE'); assert.equal(machine.getState(), GameState.PAUSED);
  machine.transition('RESUME'); assert.equal(machine.getState(), GameState.KNIFE_FLYING);
});

test('引擎关键路径：准备、投掷节流、插入、最终通关', () => {
  const events = [];
  const engine = createGameEngine({ levels:[level], onEvent:(event) => events.push(event.type) });
  assert.equal(engine.startLevel(1, {seed:42}).accepted, true);
  assert.equal(engine.getState(), GameState.READY);
  engine.beginPlaying();
  assert.equal(engine.dispatch({type:'THROW',source:'keyboard'}).accepted, true);
  assert.equal(engine.dispatch({type:'THROW',source:'keyboard'}).accepted, false);
  for (let i=0; i<100 && engine.getState() === GameState.KNIFE_FLYING; i++) engine.update(1/120);
  assert.equal(engine.getState(), GameState.GAME_COMPLETED);
  assert.equal(engine.getSnapshot().remainingKnives, 0);
  assert.ok(events.includes('KNIFE_INSERTED'));
  assert.ok(events.includes('GAME_COMPLETED'));
});

test('暂停时模拟完全冻结', () => {
  const engine = createGameEngine({ levels:[level] });
  engine.startLevel(1, {seed:9}); engine.beginPlaying(); engine.update(1/120);
  const before = engine.getSnapshot().target.angleRad;
  engine.pause(); for (let i=0;i<20;i++) engine.update(1/120);
  assert.equal(engine.getSnapshot().target.angleRad, before);
});

test('风会让飞镖斜向命中并保持斜插姿态', () => {
  const windyLevel = {
    ...level,
    wind: { mode:'STEADY', direction:'RIGHT', strength:120 },
  };
  const engine = createGameEngine({ levels:[windyLevel] });
  engine.startLevel(1, {seed:3}); engine.beginPlaying(); engine.dispatch({type:'THROW',source:'test'});
  for (let index=0; index<100 && engine.getState() === GameState.KNIFE_FLYING; index+=1) engine.update(1/120);
  const [inserted] = engine.getSnapshot().insertedKnives;
  assert.ok(inserted);
  assert.ok(Math.abs(inserted.tiltRad) > .02);
  assert.ok(circularDistance(inserted.worldAngleRad, Math.PI * 1.5) > .01);
});
