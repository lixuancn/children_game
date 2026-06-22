// 9° is about 24px at the attachment radius: close to the painted knife width.
const separation = Object.freeze({ minSeparationDeg: 9 });

const CORE_LEVELS = [
  { id: 1, knifeCount: 6, initialDirection: 'CW', speedDegSec: { min: 65, max: 65 }, speedMode: 'CONSTANT', reversal: { mode: 'NONE', warningSec: .5, transitionSec: .4 }, speedChange: { intervalSec: 0, transitionSec: .4 }, collision: separation, introText: '顺时针转动，六把飞镖热身' },
  { id: 2, knifeCount: 6, initialDirection: 'CCW', speedDegSec: { min: 75, max: 75 }, speedMode: 'CONSTANT', reversal: { mode: 'NONE', warningSec: .5, transitionSec: .4 }, speedChange: { intervalSec: 0, transitionSec: .4 }, collision: separation, introText: '逆时针速度更快' },
  { id: 3, knifeCount: 7, initialDirection: 'CW', speedDegSec: { min: 80, max: 80 }, speedMode: 'CONSTANT', reversal: { mode: 'FIXED', intervalSec: 3.5, warningSec: .48, transitionSec: .4 }, speedChange: { intervalSec: 0, transitionSec: .4 }, collision: separation, introText: '每 3.5 秒换向' },
  { id: 4, knifeCount: 7, initialDirection: 'CCW', speedDegSec: { min: 90, max: 90 }, speedMode: 'CONSTANT', reversal: { mode: 'FIXED', intervalSec: 3, warningSec: .42, transitionSec: .38 }, speedChange: { intervalSec: 0, transitionSec: .4 }, collision: separation, introText: '换向节奏更紧凑' },
  { id: 5, knifeCount: 8, initialDirection: 'CW', speedDegSec: { min: 75, max: 105 }, speedMode: 'SMOOTH', reversal: { mode: 'NONE', warningSec: .4, transitionSec: .4 }, speedChange: { intervalSec: 2.7, transitionSec: .48 }, collision: separation, introText: '速度开始平滑变化' },
  { id: 6, knifeCount: 8, initialDirection: 'CCW', speedDegSec: { min: 100, max: 100 }, speedMode: 'CONSTANT', reversal: { mode: 'RANDOM_RANGE', intervalRangeSec: [2.5, 3.5], warningSec: .42, transitionSec: .37 }, speedChange: { intervalSec: 0, transitionSec: .4 }, collision: separation, introText: '快速转动并随机换向' },
  { id: 7, knifeCount: 9, initialDirection: 'CW', speedDegSec: { min: 85, max: 120 }, speedMode: 'SMOOTH', reversal: { mode: 'FIXED', intervalSec: 2.8, warningSec: .4, transitionSec: .36 }, speedChange: { intervalSec: 2.5, transitionSec: .45 }, collision: separation, introText: '九把飞镖，换向加变速' },
  { id: 8, knifeCount: 9, initialDirection: 'CCW', speedDegSec: { min: 115, max: 115 }, speedMode: 'CONSTANT', reversal: { mode: 'FIXED', intervalSec: 2.4, warningSec: .36, transitionSec: .34 }, speedChange: { intervalSec: 0, transitionSec: .4 }, collision: separation, introText: '高速定时换向' },
  { id: 9, knifeCount: 10, initialDirection: 'RANDOM', speedDegSec: { min: 95, max: 130 }, speedMode: 'SMOOTH', reversal: { mode: 'RANDOM_RANGE', intervalRangeSec: [2.2, 3.2], warningSec: .34, transitionSec: .33 }, speedChange: { intervalSec: 2.2, transitionSec: .42 }, collision: separation, introText: '十把飞镖综合挑战' },
  { id: 10, knifeCount: 10, initialDirection: 'CW', speedDegSec: { min: 80, max: 120 }, speedMode: 'ALTERNATING', reversal: { mode: 'NONE', warningSec: .4, transitionSec: .4 }, speedChange: { intervalSec: 3, transitionSec: .55 }, collision: separation, introText: '明显的快慢交替开始了' },
  { id: 11, knifeCount: 10, initialDirection: 'CCW', speedDegSec: { min: 80, max: 130 }, speedMode: 'ALTERNATING', reversal: { mode: 'NONE', warningSec: .4, transitionSec: .4 }, speedChange: { intervalSec: 2.8, transitionSec: .52 }, collision: separation, introText: '逆时针快慢交替' },
  { id: 12, knifeCount: 10, initialDirection: 'CW', speedDegSec: { min: 75, max: 135 }, speedMode: 'ALTERNATING', reversal: { mode: 'FIXED', intervalSec: 4, warningSec: .42, transitionSec: .38 }, speedChange: { intervalSec: 2.6, transitionSec: .5 }, collision: separation, introText: '快慢交替并定时换向' },
  { id: 13, knifeCount: 10, initialDirection: 'CCW', speedDegSec: { min: 70, max: 140 }, speedMode: 'ALTERNATING', reversal: { mode: 'FIXED', intervalSec: 3.5, warningSec: .4, transitionSec: .37 }, speedChange: { intervalSec: 2.4, transitionSec: .48 }, collision: separation, introText: '快慢速度差进一步扩大' },
  { id: 14, knifeCount: 10, initialDirection: 'RANDOM', speedDegSec: { min: 70, max: 145 }, speedMode: 'ALTERNATING', reversal: { mode: 'RANDOM_RANGE', intervalRangeSec: [3, 4.5], warningSec: .38, transitionSec: .36 }, speedChange: { intervalSec: 2.2, transitionSec: .46 }, collision: separation, introText: '随机换向配合快慢节奏' },
  { id: 15, knifeCount: 10, initialDirection: 'RANDOM', speedDegSec: { min: 65, max: 150 }, speedMode: 'ALTERNATING', reversal: { mode: 'RANDOM_RANGE', intervalRangeSec: [2.8, 4], warningSec: .37, transitionSec: .35 }, speedChange: { intervalSec: 2, transitionSec: .44 }, collision: separation, introText: '切换窗口缩短' },
  { id: 16, knifeCount: 10, initialDirection: 'RANDOM', speedDegSec: { min: 60, max: 155 }, speedMode: 'ALTERNATING', reversal: { mode: 'FIXED', intervalSec: 3.2, warningSec: .36, transitionSec: .34 }, speedChange: { intervalSec: 1.9, transitionSec: .42 }, collision: separation, introText: '数准快慢节奏再投掷' },
  { id: 17, knifeCount: 10, initialDirection: 'RANDOM', speedDegSec: { min: 60, max: 160 }, speedMode: 'ALTERNATING', reversal: { mode: 'RANDOM_RANGE', intervalRangeSec: [2.6, 3.6], warningSec: .35, transitionSec: .33 }, speedChange: { intervalSec: 1.8, transitionSec: .4 }, collision: separation, introText: '慢速阶段变得更短' },
  { id: 18, knifeCount: 10, initialDirection: 'RANDOM', speedDegSec: { min: 55, max: 165 }, speedMode: 'ALTERNATING', reversal: { mode: 'FIXED', intervalSec: 2.8, warningSec: .34, transitionSec: .32 }, speedChange: { intervalSec: 1.7, transitionSec: .38 }, collision: separation, introText: '高速与换向连续出现' },
  { id: 19, knifeCount: 10, initialDirection: 'RANDOM', speedDegSec: { min: 55, max: 170 }, speedMode: 'ALTERNATING', reversal: { mode: 'RANDOM_RANGE', intervalRangeSec: [2.3, 3.3], warningSec: .33, transitionSec: .31 }, speedChange: { intervalSec: 1.6, transitionSec: .36 }, collision: separation, introText: '观察双重变化' },
  { id: 20, knifeCount: 10, initialDirection: 'RANDOM', speedDegSec: { min: 50, max: 175 }, speedMode: 'ALTERNATING', reversal: { mode: 'RANDOM_RANGE', intervalRangeSec: [2.2, 3.2], warningSec: .32, transitionSec: .3 }, speedChange: { intervalSec: 1.5, transitionSec: .34 }, collision: separation, introText: '前二十关终极考验' },
];

const ADVANCED_LEVELS = Array.from({ length: 30 }, (_, index) => {
  const id = index + 21;
  const fast = Math.round(180 + index * 2.5);
  const slow = Math.max(40, 54 - Math.floor(index / 4) * 2);
  const speedInterval = Math.max(.8, Number((1.45 - index * .022).toFixed(2)));
  const reversalMax = Math.max(2.25, Number((3.1 - index * .028).toFixed(2)));
  const transition = Math.max(.28, Number((.4 - index * .004).toFixed(2)));
  const windLevel = Math.max(0, id - 30);
  const wind = id < 30 ? { mode: 'NONE', strength: 0, direction: 'RIGHT' }
    : {
      mode: id < 40 ? 'STEADY' : 'GUSTING',
      strength: 90 + windLevel * 4,
      direction: id % 3 === 2 ? 'RANDOM' : id % 2 === 0 ? 'RIGHT' : 'LEFT',
      frequencyHz: .42 + windLevel * .012,
    };
  const milestone = id < 30 ? '高手区：快慢差持续扩大'
    : id === 30 ? '风场开启：飞镖会被吹斜'
      : id < 40 ? '风中高手：看风向修正落点'
        : id <= 40 ? '阵风开启：风力会忽强忽弱'
      : id < 50 ? '冠军区：抓住极短的慢速窗口' : '第五十关：终极冠军挑战';
  return {
    id,
    knifeCount: 10,
    initialDirection: index % 3 === 0 ? 'CW' : index % 3 === 1 ? 'CCW' : 'RANDOM',
    speedDegSec: { min: slow, max: fast },
    speedMode: 'ALTERNATING',
    reversal: index % 2 === 0
      ? { mode: 'RANDOM_RANGE', intervalRangeSec: [2, reversalMax], warningSec: .3, transitionSec: .3 }
      : { mode: 'FIXED', intervalSec: Math.max(2, reversalMax - .15), warningSec: .3, transitionSec: .3 },
    speedChange: { intervalSec: speedInterval, transitionSec: transition },
    wind,
    collision: separation,
    introText: milestone,
  };
});

export const LEVELS = Object.freeze([...CORE_LEVELS, ...ADVANCED_LEVELS]);

export function getLevel(id) {
  return LEVELS.find((level) => level.id === Number(id));
}
