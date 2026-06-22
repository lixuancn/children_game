import { TOTAL_LEVELS } from '../config/constants.js';

export function validateLevels(levels) {
  const errors = [];
  if (levels.length !== TOTAL_LEVELS) errors.push(`必须恰好配置 ${TOTAL_LEVELS} 个关卡`);
  levels.forEach((level, index) => {
    if (level.id !== index + 1) errors.push(`关卡 ID 不连续：${level.id}`);
    if (!Number.isInteger(level.knifeCount) || level.knifeCount < 5 || level.knifeCount > 10) errors.push(`第 ${level.id} 关飞刀数非法`);
    if (!(level.speedDegSec.min > 0) || level.speedDegSec.min > level.speedDegSec.max) errors.push(`第 ${level.id} 关速度非法`);
    if (level.id >= 10 && level.speedMode !== 'ALTERNATING') errors.push(`第 ${level.id} 关必须启用快慢交替`);
    if (level.id >= 30 && (!level.wind || !['STEADY', 'GUSTING'].includes(level.wind.mode) || !(level.wind.strength > 0))) errors.push(`第 ${level.id} 关必须启用有效风场`);
    if (level.speedMode !== 'CONSTANT' && !(level.speedChange.intervalSec > 0)) errors.push(`第 ${level.id} 关变速间隔非法`);
    const intervals = level.reversal.mode === 'FIXED' ? [level.reversal.intervalSec]
      : level.reversal.mode === 'RANDOM_RANGE' ? level.reversal.intervalRangeSec : [];
    if (intervals.some((value) => value < 2)) errors.push(`第 ${level.id} 关换向间隔小于 2 秒`);
    if (level.knifeCount * level.collision.minSeparationDeg > 360) errors.push(`第 ${level.id} 关理论容量不足`);
  });
  return { valid: errors.length === 0, errors };
}
