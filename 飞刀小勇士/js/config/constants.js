export const TAU = Math.PI * 2;
export const STEP_SECONDS = 1 / 120;
export const TOTAL_LEVELS = 50;

export const METRICS = Object.freeze({
  width: 720,
  height: 960,
  targetCenter: Object.freeze({ x: 360, y: 625 }),
  targetRadius: 158,
  attachRadius: 152,
  knifeSpawnTip: Object.freeze({ x: 360, y: 292 }),
  knifeLength: 105,
  // The collision body is deliberately narrower than the painted foam knife,
  // so a visible sliver of daylight is always safe.
  knifeCollisionRadius: 9,
  flyingSpeed: 720,
});

export const SAVE_KEY = 'knifeHero.save.v1';
