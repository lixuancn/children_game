import { TAU } from '../config/constants.js';

export function degToRad(degrees) { return degrees * Math.PI / 180; }
export function radToDeg(radians) { return radians * 180 / Math.PI; }
export function normalizeAngle(angle) {
  const value = angle % TAU;
  return value < 0 ? value + TAU : value;
}
export function normalizeSignedAngle(angle) {
  const normalized = normalizeAngle(angle);
  return normalized > Math.PI ? normalized - TAU : normalized;
}
export function circularDistance(a, b) {
  const distance = Math.abs(normalizeAngle(a) - normalizeAngle(b));
  return Math.min(distance, TAU - distance);
}
export function lerp(a, b, amount) { return a + (b - a) * amount; }
export function smoothstep(amount) {
  const t = Math.max(0, Math.min(1, amount));
  return t * t * (3 - 2 * t);
}
