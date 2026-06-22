import { degToRad, lerp, smoothstep } from '../domain/angles.js';

function sampleRange(range, rng) { return lerp(range.min, range.max, rng()); }
function reversalInterval(config, rng) {
  if (config.mode === 'NONE') return Infinity;
  if (config.mode === 'FIXED') return config.intervalSec;
  return lerp(config.intervalRangeSec[0], config.intervalRangeSec[1], rng());
}

export function createMotionRuntime(level, rng, speedMultiplier = 1) {
  const direction = level.initialDirection === 'RANDOM' ? (rng() < .5 ? 1 : -1) : (level.initialDirection === 'CW' ? 1 : -1);
  const speed = level.speedMode === 'ALTERNATING' ? level.speedDegSec.min : sampleRange(level.speedDegSec, rng);
  return {
    angleRad: 0, direction, speedMultiplier,
    speedRadSec: degToRad(speed) * speedMultiplier,
    cruiseSpeedRadSec: degToRad(speed) * speedMultiplier,
    phase: 'NONE', nextReversalSec: reversalInterval(level.reversal, rng), warned: false,
    nextSpeedChangeSec: level.speedChange.intervalSec || Infinity,
    nextSpeedIsFast: true,
    speedTransition: null,
  };
}

export function updateMotion(target, level, simTimeSec, dt, rng, emit) {
  const reversal = level.reversal;
  if (!target.warned && simTimeSec >= target.nextReversalSec - reversal.warningSec) {
    target.warned = true; target.phase = 'WARN'; emit('REVERSAL_WARNING');
  }
  if (target.warned && simTimeSec < target.nextReversalSec) {
    const warningStart = target.nextReversalSec - reversal.warningSec;
    const t = smoothstep((simTimeSec - warningStart) / reversal.warningSec);
    target.speedRadSec = lerp(target.cruiseSpeedRadSec, target.cruiseSpeedRadSec * .18, t);
  }
  if (simTimeSec >= target.nextReversalSec) {
    target.direction *= -1;
    target.phase = 'REVERSING';
    target.warned = false;
    target.nextReversalSec = simTimeSec + reversalInterval(reversal, rng);
    target.speedTransition = { startSec: simTimeSec, durationSec: reversal.transitionSec, from: target.speedRadSec, to: target.cruiseSpeedRadSec };
    emit('DIRECTION_CHANGED');
  }
  if (level.speedMode !== 'CONSTANT' && simTimeSec >= target.nextSpeedChangeSec) {
    const alternating = level.speedMode === 'ALTERNATING';
    const nextDeg = alternating
      ? (target.nextSpeedIsFast ? level.speedDegSec.max : level.speedDegSec.min)
      : sampleRange(level.speedDegSec, rng);
    const next = degToRad(nextDeg) * target.speedMultiplier;
    target.cruiseSpeedRadSec = next;
    target.speedTransition = { startSec: simTimeSec, durationSec: level.speedChange.transitionSec, from: target.speedRadSec, to: next };
    target.nextSpeedChangeSec = simTimeSec + level.speedChange.intervalSec;
    if (alternating) {
      emit('SPEED_CHANGED', { pace: target.nextSpeedIsFast ? 'FAST' : 'SLOW' });
      target.nextSpeedIsFast = !target.nextSpeedIsFast;
    }
  }
  if (target.speedTransition) {
    const transition = target.speedTransition;
    const amount = (simTimeSec - transition.startSec) / transition.durationSec;
    target.speedRadSec = lerp(transition.from, transition.to, smoothstep(amount));
    if (amount >= 1) { target.speedRadSec = transition.to; target.speedTransition = null; target.phase = 'NONE'; }
  } else if (!target.warned) {
    target.speedRadSec = target.cruiseSpeedRadSec;
    target.phase = 'NONE';
  }
  target.angleRad += target.direction * target.speedRadSec * dt;
}
