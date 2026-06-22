import { TAU } from '../config/constants.js';

export function createWindRuntime(level, rng) {
  const config = level.wind;
  if (!config || config.mode === 'NONE') {
    return { enabled: false, mode: 'NONE', direction: 0, strength: 0, velocity: 0, phase: 0, frequencyHz: 0 };
  }
  const direction = config.direction === 'RANDOM' ? (rng() < .5 ? -1 : 1) : config.direction === 'LEFT' ? -1 : 1;
  return {
    enabled: true,
    mode: config.mode,
    direction,
    strength: config.strength,
    velocity: direction * config.strength,
    phase: rng() * TAU,
    frequencyHz: config.frequencyHz || .45,
  };
}

export function updateWind(wind, simTimeSec) {
  if (!wind.enabled) return wind;
  const gust = wind.mode === 'GUSTING'
    ? .65 + .35 * Math.sin(simTimeSec * wind.frequencyHz * TAU + wind.phase)
    : 1;
  wind.velocity = wind.direction * wind.strength * gust;
  return wind;
}
