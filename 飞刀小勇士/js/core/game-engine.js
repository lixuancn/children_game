import { METRICS } from '../config/constants.js';
import { degToRad, normalizeAngle, normalizeSignedAngle } from '../domain/angles.js';
import { checkFlightCollision, checkInsertionCollision } from '../domain/collision.js';
import { segmentCircleFirstIntersection } from '../domain/geometry.js';
import { createRng } from '../domain/rng.js';
import { createMotionRuntime, updateMotion } from './scheduler.js';
import { createStateMachine, GameState } from './state-machine.js';
import { createWindRuntime, updateWind } from './wind.js';

export function createGameEngine({ levels, metrics = METRICS, onEvent = () => {} }) {
  const machine = createStateMachine();
  let runtime = null;
  let sessionCounter = 0;
  let eventCounter = 0;
  let rng = createRng(1);
  let modifiers = { sizeScale: 1, speedMultiplier: 1, skin: 'classic' };

  function emit(type, payload = {}) {
    const event = { type, payload, eventId: ++eventCounter, sessionId: runtime?.sessionId ?? 0 };
    onEvent(event);
  }
  machine.subscribe((transition) => emit('STATE_CHANGED', transition));

  function makeRuntime(level, seed) {
    rng = createRng(seed);
    return {
      sessionId: ++sessionCounter, levelId: level.id, seed, simTimeSec: 0,
      remainingKnives: level.knifeCount, target: createMotionRuntime(level, rng, modifiers.speedMultiplier),
      wind: createWindRuntime(level, rng),
      modifiers: { ...modifiers },
      flyingKnife: null, insertedKnives: [], resultCommitted: false, nextKnifeId: 1,
    };
  }
  function levelConfig() { return levels[runtime.levelId - 1]; }
  function startLevel(levelId, { seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0, retry = false } = {}) {
    const level = levels.find((item) => item.id === Number(levelId));
    if (!level) return { accepted: false, reason: '关卡不存在' };
    const result = machine.transition(retry ? 'RETRY' : 'START_LEVEL', { levelId });
    if (!result.accepted) return result;
    runtime = makeRuntime(level, seed);
    emit('LEVEL_READY', { level });
    return { accepted: true, sessionId: runtime.sessionId, seed };
  }
  function beginPlaying() { return machine.transition('COUNTDOWN_DONE'); }
  function dispatch(command) {
    if (command.type === 'THROW') {
      if (machine.getState() !== GameState.PLAYING || runtime?.flyingKnife || runtime?.resultCommitted) return { accepted: false, reason: '当前不能投掷' };
      const transition = machine.transition('THROW');
      runtime.flyingKnife = {
        id: runtime.nextKnifeId++, x: metrics.knifeSpawnTip.x, y: metrics.knifeSpawnTip.y,
        previousX: metrics.knifeSpawnTip.x, previousY: metrics.knifeSpawnTip.y, angleRad: 0,
      };
      emit('THROW_STARTED', { source: command.source });
      return transition;
    }
    if (command.type === 'PAUSE') return machine.transition('PAUSE', { reason: command.reason });
    if (command.type === 'RESUME') return machine.transition('RESUME');
    if (command.type === 'EXIT_TO_MENU') { runtime = null; return machine.transition('EXIT_TO_MENU'); }
    return { accepted: false, reason: '未知命令' };
  }
  function commitCollision(kind, payload = {}) {
    if (runtime.resultCommitted) return;
    const flyingKnife = runtime.flyingKnife ? { ...runtime.flyingKnife } : null;
    runtime.resultCommitted = true;
    runtime.flyingKnife = null;
    machine.transition('COLLISION');
    emit('COLLISION', { kind, flyingKnife, ...payload });
  }
  function commitHit(hitPoint) {
    const level = levelConfig();
    const hitWorldAngle = Math.atan2(hitPoint.y - metrics.targetCenter.y, hitPoint.x - metrics.targetCenter.x);
    const localAngleRad = normalizeAngle(hitWorldAngle - runtime.target.angleRad);
    const radialDrawAngle = hitWorldAngle + Math.PI / 2;
    const tiltRad = normalizeSignedAngle(runtime.flyingKnife.angleRad - radialDrawAngle);
    const collision = checkInsertionCollision({
      newLocalAngleRad: localAngleRad,
      inserted: runtime.insertedKnives,
      minSeparationRad: degToRad(level.collision.minSeparationDeg) * runtime.modifiers.sizeScale,
    });
    if (collision.collided) {
      const collidedKnife = runtime.insertedKnives.find((knife) => knife.id === collision.knifeId);
      const collidedWorldAngle = runtime.target.angleRad + collidedKnife.localAngleRad;
      const existingPoint = {
        x: metrics.targetCenter.x + Math.cos(collidedWorldAngle) * metrics.attachRadius,
        y: metrics.targetCenter.y + Math.sin(collidedWorldAngle) * metrics.attachRadius,
      };
      const incomingPoint = { ...hitPoint };
      return commitCollision('INSERTION', {
        ...collision,
        flyingPoint: incomingPoint,
        insertedPoint: existingPoint,
        collisionPoint: {
          x: (incomingPoint.x + existingPoint.x) / 2,
          y: (incomingPoint.y + existingPoint.y) / 2,
        },
      });
    }
    const knife = { id: runtime.flyingKnife.id, localAngleRad, tiltRad };
    runtime.insertedKnives.push(knife);
    runtime.flyingKnife = null;
    runtime.remainingKnives -= 1;
    emit('KNIFE_INSERTED', { remaining: runtime.remainingKnives, knifeId: knife.id });
    if (runtime.remainingKnives > 0) machine.transition('HIT_OK');
    else {
      runtime.resultCommitted = true;
      machine.transition(runtime.levelId === levels.length ? 'HIT_FINAL' : 'HIT_LAST');
      emit(runtime.levelId === levels.length ? 'GAME_COMPLETED' : 'LEVEL_CLEARED', { levelId: runtime.levelId });
    }
  }
  function update(dt) {
    if (!runtime || !(dt > 0) || dt > .1) return;
    const state = machine.getState();
    if (state !== GameState.PLAYING && state !== GameState.KNIFE_FLYING) return;
    runtime.simTimeSec += dt;
    updateMotion(runtime.target, levelConfig(), runtime.simTimeSec, dt, rng, (type, payload) => emit(type, payload));
    updateWind(runtime.wind, runtime.simTimeSec);
    if (!runtime.flyingKnife) return;
    const knife = runtime.flyingKnife;
    knife.previousX = knife.x;
    knife.previousY = knife.y;
    knife.x += runtime.wind.velocity * dt;
    knife.y += metrics.flyingSpeed * dt;
    const desiredAngle = -Math.atan2(runtime.wind.velocity, metrics.flyingSpeed);
    knife.angleRad += normalizeSignedAngle(desiredAngle - knife.angleRad) * Math.min(1, dt * 22);
    const hitPoint = segmentCircleFirstIntersection(
      { x: knife.previousX, y: knife.previousY }, { x: knife.x, y: knife.y },
      metrics.targetCenter, metrics.attachRadius,
    );
    if (hitPoint) { knife.x = hitPoint.x; knife.y = hitPoint.y; }
    const collisionMetrics = {
      ...metrics,
      knifeLength: metrics.knifeLength * runtime.modifiers.sizeScale,
      knifeCollisionRadius: metrics.knifeCollisionRadius * runtime.modifiers.sizeScale,
    };
    const flightCollision = checkFlightCollision({ flyingKnife: knife, targetAngleRad: runtime.target.angleRad, inserted: runtime.insertedKnives, metrics: collisionMetrics });
    if (flightCollision.collided) return commitCollision('FLIGHT', flightCollision);
    if (hitPoint) commitHit(hitPoint);
  }
  function getSnapshot() {
    if (!runtime) return { state: machine.getState(), runtime: null };
    return {
      state: machine.getState(), sessionId: runtime.sessionId, levelId: runtime.levelId,
      remainingKnives: runtime.remainingKnives,
      modifiers: { ...runtime.modifiers },
      wind: { ...runtime.wind },
      target: { ...runtime.target }, flyingKnife: runtime.flyingKnife ? { ...runtime.flyingKnife } : null,
      insertedKnives: runtime.insertedKnives.map((knife) => ({ ...knife, worldAngleRad: normalizeAngle(runtime.target.angleRad + knife.localAngleRad) })),
    };
  }
  return {
    startLevel, beginPlaying, dispatch, update, getSnapshot,
    getState: machine.getState,
    setModifiers(next) {
      modifiers = {
        sizeScale: Number.isFinite(next?.sizeScale) ? Math.max(.65, Math.min(1.35, next.sizeScale)) : 1,
        speedMultiplier: Number.isFinite(next?.speedMultiplier) ? Math.max(.65, Math.min(1.4, next.speedMultiplier)) : 1,
        skin: typeof next?.skin === 'string' ? next.skin : 'classic',
      };
    },
    retry() { return runtime ? startLevel(runtime.levelId, { retry: true }) : { accepted: false }; },
    pause(reason = 'USER') { return dispatch({ type: 'PAUSE', reason }); },
    resume() { return dispatch({ type: 'RESUME' }); },
  };
}
