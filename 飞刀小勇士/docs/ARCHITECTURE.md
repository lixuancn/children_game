# 《飞刀小勇士》技术架构设计

## 1. 文档信息

| 项目 | 内容 |
| --- | --- |
| 对应需求 | `docs/PRD.md` V1.0 |
| 技术方案 | 原生 HTML + CSS + JavaScript ES Modules + Canvas 2D |
| 运行方式 | 无构建步骤，通过任意静态 HTTP 服务器直接运行 |
| 目标浏览器 | 当前主流 Chrome、Edge、Safari，桌面与移动端 |
| 文档版本 | V1.0 |
| 更新日期 | 2026-06-20 |

## 2. 架构目标与边界

### 2.1 目标

1. 游戏规则、关卡参数、渲染和浏览器能力解耦，便于调参、测试与替换美术资源。
2. 所有运动按时间计算，不依赖屏幕刷新率；60 Hz、120 Hz 和掉帧设备上保持相同难度。
3. 输入、命中、失败和通关均最多结算一次，不产生排队投掷或跨关残留。
4. 碰撞体与绘制使用同一套逻辑坐标和姿态数据，并提供调试碰撞体可视化。
5. 资源、音频或本地存储失败时，核心游戏仍可运行或给出可恢复的错误页面。
6. 不引入框架、打包器或运行时第三方依赖；核心逻辑可以直接用 Node 内置测试器测试。

### 2.2 非目标

- 不实现服务端、账号、联网同步、排行榜或支付。
- 不实现真实刚体物理；游戏只需要确定性的旋转、直线飞行与几何碰撞。
- 不在本架构中规定最终美术格式；PNG、WebP、SVG 均可通过资源清单接入。
- 不支持直接双击 `index.html` 的 `file://` 运行方式。ES Modules 应通过静态 HTTP 服务器加载。

## 3. 总体结构

系统分为五层，依赖方向必须自上而下，底层不得反向依赖 UI：

```text
DOM Shell / Accessibility
          |
Application Controller（页面、弹层、状态编排）
          |
Game Engine（循环、输入命令、关卡运行时）
       /       \
Pure Domain     Browser Adapters
状态机/运动/碰撞   Canvas/Audio/Storage/Assets
```

核心原则：

- `domain` 中只使用普通数据和纯函数，不读取 DOM、时间、随机数或本地存储。
- 时间由游戏循环显式传入；随机数由带种子的生成器显式传入。
- Canvas 仅负责游戏场景，按钮、菜单、弹层、提示和可访问文本使用 DOM/CSS。
- 运行时对象可变以降低每帧分配，但对外只暴露只读渲染快照或明确的命令 API。

## 4. 推荐文件结构

```text
飞刀小勇士/
├── index.html
├── package.json                 # 仅声明 type=module 和测试脚本，无构建依赖
├── styles/
│   ├── tokens.css               # 色彩、字号、间距、焦点样式
│   ├── layout.css               # 响应式、安全区、画布容器
│   └── components.css           # 菜单、HUD、弹层、按钮
├── js/
│   ├── app.js                   # 唯一启动入口和顶层错误边界
│   ├── config/
│   │   ├── constants.js         # 逻辑尺寸、时间步、碰撞基准
│   │   ├── levels.js            # 50 关数据，只放配置
│   │   └── assets.js            # 资源清单与降级描述
│   ├── core/
│   │   ├── game-engine.js       # 关卡生命周期和命令入口
│   │   ├── game-loop.js         # requestAnimationFrame + 固定时间步
│   │   ├── state-machine.js     # 状态、事件和合法迁移
│   │   ├── level-runtime.js     # 当前关的可变运行数据
│   │   └── scheduler.js         # 基于模拟时间的换向/变速计划
│   ├── domain/
│   │   ├── angles.js            # 角度归一化、环形距离
│   │   ├── geometry.js          # 向量、线段距离、胶囊体碰撞
│   │   ├── collision.js         # 飞行碰撞和插入判定
│   │   ├── motion.js            # 靶盘旋转、换向、平滑变速
│   │   ├── level-validator.js   # 配置合法性和理论容量检查
│   │   └── rng.js               # 可复现 PRNG
│   ├── input/
│   │   └── input-controller.js  # 键盘、pointer、可见性事件 -> 命令
│   ├── render/
│   │   ├── canvas-renderer.js   # Canvas 生命周期、分层绘制
│   │   ├── layout.js            # 竖屏/横屏逻辑布局
│   │   ├── sprite-atlas.js      # 图片姿态和源矩形
│   │   ├── effects.js           # 粒子、震动、短反馈
│   │   └── debug-renderer.js    # 碰撞体/FPS，可由查询参数启用
│   ├── ui/
│   │   ├── ui-controller.js     # DOM 页面、HUD、弹层同步
│   │   ├── focus-manager.js     # 弹层焦点进入与恢复
│   │   └── announcements.js     # aria-live 的短文本反馈
│   └── adapters/
│       ├── asset-loader.js      # 图片/音频预载与降级
│       ├── audio-manager.js     # Web Audio 解锁、播放、静音
│       ├── storage.js           # localStorage 安全读写、校验和迁移
│       └── preferences.js       # reduced-motion、视口与安全区偏好
├── assets/
│   ├── images/
│   └── audio/
├── tests/
│   ├── unit/
│   ├── simulation/
│   ├── integration/
│   └── fixtures/
└── docs/
    ├── PRD.md
    └── ARCHITECTURE.md
```

`package.json` 不代表需要构建工具。建议只包含：

```json
{
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test tests/**/*.test.js" }
}
```

## 5. 游戏状态机

### 5.1 状态定义

使用 PRD 的九个互斥状态：

```js
const GameState = Object.freeze({
  MENU: 'MENU',
  TUTORIAL: 'TUTORIAL',
  READY: 'READY',
  PLAYING: 'PLAYING',
  KNIFE_FLYING: 'KNIFE_FLYING',
  PAUSED: 'PAUSED',
  LEVEL_FAILED: 'LEVEL_FAILED',
  LEVEL_CLEARED: 'LEVEL_CLEARED',
  GAME_COMPLETED: 'GAME_COMPLETED'
});
```

`PAUSED` 额外保存 `resumeState`，只允许从 `PLAYING` 或 `KNIFE_FLYING` 进入。恢复时回到原状态，所有模拟计时保持冻结。

### 5.2 事件与合法迁移

| 当前状态 | 事件 | 下一状态 | 原子副作用 |
| --- | --- | --- | --- |
| `MENU` | `SHOW_TUTORIAL` | `TUTORIAL` | 显示安全提示 |
| `MENU` | `START_LEVEL` | `READY` | 创建全新 LevelRuntime |
| `TUTORIAL` | `TUTORIAL_DONE` | `MENU`/`READY` | 保存引导完成 |
| `READY` | `COUNTDOWN_DONE` | `PLAYING` | 重置上一帧时间 |
| `PLAYING` | `THROW` | `KNIFE_FLYING` | 仅创建一把飞行刀 |
| `PLAYING`/`KNIFE_FLYING` | `PAUSE` | `PAUSED` | 记录 resumeState |
| `PAUSED` | `RESUME` | 原状态 | 重置 rAF 时间，丢弃暂停时差 |
| `KNIFE_FLYING` | `HIT_OK` | `PLAYING` | 插入、剩余数减一 |
| `KNIFE_FLYING` | `HIT_LAST` | `LEVEL_CLEARED`/`GAME_COMPLETED` | 插入、解锁、保存一次 |
| `KNIFE_FLYING` | `COLLISION` | `LEVEL_FAILED` | 锁定结算、停止模拟 |
| 结果状态 | `RETRY` | `READY` | 销毁旧运行时，创建新运行时 |
| 任意关卡状态 | `EXIT_TO_MENU` | `MENU` | 清理关卡与效果 |

`transition(event, payload)` 必须验证迁移表。非法事件返回 `{ accepted: false, reason }`，开发模式记录警告，生产模式静默忽略，不抛出导致白屏。

### 5.3 状态进入/退出约束

- 状态监听器只注册一次，输入控制器读取当前状态决定是否发命令；不要在每次状态变化重复绑定 DOM 事件。
- 每个关卡有单调递增的 `sessionId`。异步资源回调、动画结束回调和 UI 操作携带该 ID；ID 不匹配时丢弃，防止重试后旧回调结算新关卡。
- `resultCommitted` 是关卡级一次性闩锁。碰撞或通关首先原子设置闩锁，再发状态事件。
- 离开关卡时清空飞行刀、已插刀、换向计划、效果池、累计时间和输入按下状态。
- 弹层动画不控制游戏状态；状态先改变，UI 只是状态的投影。

## 6. 运行时数据模型

```js
/** @typedef {Object} LevelRuntime
 * @property {number} sessionId
 * @property {number} levelId
 * @property {number} seed
 * @property {number} simTimeMs
 * @property {number} remainingKnives
 * @property {TargetRuntime} target
 * @property {null|FlyingKnife} flyingKnife
 * @property {InsertedKnife[]} insertedKnives
 * @property {MotionSchedule} schedule
 * @property {boolean} resultCommitted
 * @property {FeedbackEvent[]} feedbackQueue
 */

/** @typedef {Object} TargetRuntime
 * @property {number} angleRad             // 当前盘面角，连续更新后归一化
 * @property {1|-1} direction
 * @property {number} angularSpeedRadSec   // 当前速度的绝对值
 * @property {number} targetSpeedRadSec    // 平滑过渡目标值
 * @property {'NONE'|'WARN'|'REVERSING'} phase
 */

/** @typedef {Object} FlyingKnife
 * @property {number} id
 * @property {number} x
 * @property {number} y                   // 刀尖世界坐标
 * @property {number} previousX
 * @property {number} previousY
 * @property {number} angleRad             // 风造成的当前飞行倾角
 */

/** @typedef {Object} InsertedKnife
 * @property {number} id
 * @property {number} localAngleRad       // 相对盘面角，插入后永不变化
 * @property {number} tiltRad             // 相对径向的斜插角，插入后永不变化
 */
```

飞镖插入后保存 `localAngleRad` 与 `tiltRad`，不逐帧修改它的位置。渲染和碰撞时统一由盘面姿态计算：

```js
worldAngle = normalizeAngle(target.angleRad + knife.localAngleRad);
attachPoint = center + polar(attachRadius, worldAngle);
outwardEnd = center + polar(attachRadius + exposedLength, worldAngle);
drawAngle = worldAngle + Math.PI / 2 + knife.tiltRad;
```

这能从数据模型上保证已插刀与靶盘同角速度、同方向，不发生浮点漂移。

## 7. requestAnimationFrame 游戏循环

### 7.1 固定时间步

模拟使用 `1/120 秒` 固定步长，绘制跟随显示刷新率：

```js
const STEP_MS = 1000 / 120;
const MAX_FRAME_DELTA_MS = 50;
const MAX_STEPS_PER_FRAME = 6;

function frame(nowMs) {
  if (!running) return;

  const rawDelta = nowMs - lastNowMs;
  lastNowMs = nowMs;

  if (rawDelta > 250) {
    requestAutoPause('FRAME_GAP');
    accumulatorMs = 0;
  } else if (stateAllowsSimulation()) {
    accumulatorMs += Math.min(rawDelta, MAX_FRAME_DELTA_MS);
    let steps = 0;
    while (accumulatorMs >= STEP_MS && steps < MAX_STEPS_PER_FRAME) {
      updateSimulation(STEP_MS / 1000);
      accumulatorMs -= STEP_MS;
      steps += 1;
    }
    if (steps === MAX_STEPS_PER_FRAME) accumulatorMs = 0;
  }

  render(makeRenderSnapshot(accumulatorMs / STEP_MS));
  rafId = requestAnimationFrame(frame);
}
```

- 固定步长使碰撞和关卡时间在不同刷新率下保持一致。
- 超过 250 ms 的帧间隔通常代表切后台或严重卡顿，自动暂停而不是让游戏瞬移。
- `visibilitychange`、`pagehide`、窗口失焦也进入暂停；恢复可见时必须由玩家明确继续。
- `READY` 倒数可使用同一个模拟时钟；`PAUSED` 和结果状态不推进模拟时钟。
- `alpha` 只用于视觉插值，不参与碰撞和规则判断。

### 7.2 更新顺序

每个固定步必须保持以下顺序，避免结果因代码重排变化：

1. 消费本步开始前已接受的命令。
2. 更新换向/变速调度器和靶盘角度。
3. 若有飞行刀，保存上一步位置并更新刀尖位置。
4. 检查飞行途中胶囊体碰撞。
5. 检查是否穿过命中判定线；若穿过，插值到精确交点并进行插入角碰撞。
6. 只提交一次 `HIT_OK`、`HIT_LAST` 或 `COLLISION`。
7. 更新纯视觉反馈的寿命，不让反馈反向影响规则。

## 8. 坐标、角度与碰撞模型

### 8.1 坐标系

- Canvas 逻辑坐标原点位于左上角，x 向右，y 向下。
- 角度使用弧度；0 指向右侧，`Math.PI / 2` 指向下方，`-Math.PI / 2` 指向上方。
- 正方向按 Canvas 坐标表现为顺时针。因此顺时针 `direction = +1`，逆时针 `direction = -1`。
- 所有配置输入可读的“度/秒”，加载配置时一次性转成弧度/秒；核心循环只用弧度。

```js
normalizeAngle(a) => [0, 2 * Math.PI)
circularDistance(a, b) => [0, Math.PI]
```

### 8.2 逻辑布局

渲染器提供两套布局配置，但物理与绘制共享同一个 `LayoutMetrics`：

```js
/** @typedef {Object} LayoutMetrics
 * @property {number} logicalWidth
 * @property {number} logicalHeight
 * @property {{x:number,y:number}} targetCenter
 * @property {number} targetRadius
 * @property {number} attachRadius
 * @property {{x:number,y:number}} knifeSpawnTip
 * @property {number} hitLineY
 * @property {number} knifeVisualWidth
 * @property {number} knifeCollisionRadius
 * @property {number} knifeExposedLength
 */
```

推荐基准：竖屏 `720 × 1280`，横屏 `1280 × 720`。横竖屏切换时只在安全状态（菜单、准备、暂停、结果）立即重排；游戏进行中先自动暂停，再重建布局。关卡难度参数不随 CSS 缩放改变。

### 8.3 插入落点与风偏

第 1～29 关飞镖垂直向下；第 30 关起由风场给刀尖增加横向速度，并按速度向量计算飞行倾角。命中不再使用固定水平线，而是求本固定步轨迹线段与靶盘圆周的首次交点：

```js
hitPoint = segmentCircleFirstIntersection(previousTip, currentTip, center, attachRadius);
hitWorldAngle = atan2(hitPoint.y - center.y, hitPoint.x - center.x);
```

命中后计算局部插入角和相对径向的倾角：

```js
newLocalAngle = normalizeAngle(hitWorldAngle - targetAngleAtHit);
tiltRad = normalizeSignedAngle(flyingAngle - (hitWorldAngle + Math.PI / 2));
```

### 8.4 边缘插入角碰撞

每个关卡配置一个中心角最小间距 `minSeparationDeg`，首版建议 26°，且必须小于 36°以容纳 10 把刀。新刀与任一已插刀满足下式即失败：

```js
circularDistance(newLocalAngle, oldKnife.localAngleRad)
  < degToRad(level.collision.minSeparationDeg)
```

边界统一约定：等于最小间距视为安全，测试中使用很小的 `EPSILON` 处理浮点误差。该配置必须与美术尺寸联动校验：

```js
visualHalfAngle = Math.asin((knifeVisualWidth / 2) / attachRadius);
collisionHalfAngle = Math.asin(knifeCollisionRadius / attachRadius);
// 实际碰撞宽度应为视觉宽度的 75%～85%
```

`level-validator` 在开发启动时检查：碰撞直径角不能大于视觉直径角、`knifeCount * minSeparationDeg <= 360`，否则拒绝该关配置并显示配置错误。

### 8.5 飞行途中碰撞

仅做命中角判定会漏掉“已插飞刀旋转到下落路径”的规则，因此每个固定步还要做胶囊体相交：

- 飞行刀碰撞体：沿飞刀中心线的线段 + `knifeCollisionRadius`。
- 已插刀碰撞体：从靶盘边缘向外延伸的中心线段 + 同一碰撞半径。
- 两胶囊体相交条件：两条线段的最短距离小于两半径之和。
- 靶盘内部的刀段不参与碰撞，避免与盘面接触本身被误判。

```js
function isFlightCollision(flyingKnife, target, inserted, metrics) {
  const flyingSegment = makeFlyingKnifeSegment(flyingKnife, metrics);
  for (const knife of inserted) {
    const installedSegment = makeInstalledKnifeSegment(knife, target, metrics);
    if (segmentDistance(flyingSegment, installedSegment)
        < metrics.knifeCollisionRadius * 2) return true;
  }
  return false;
}
```

120 Hz 固定步下仍需防止极端速度穿透。配置验证必须保证每步刀尖位移不超过碰撞体直径的一半；若未来提高飞刀速度，则 `collision.js` 按以下公式对子步细分，而不是提高全局刷新率：

```js
substeps = ceil(max(linearDisplacement / (radius * 0.5),
                    angularDisplacement / degToRad(1)));
```

每个子步都按插值后的靶盘角和刀尖位置检查。调试模式绘制两类胶囊体、命中线、插入中心角和最小安全扇区。

## 9. 靶盘运动和关卡调度

### 9.1 配置结构

```js
/** @typedef {Object} LevelConfig
 * @property {number} id                         // 1..50
 * @property {number} knifeCount                 // 5..10
 * @property {'CW'|'CCW'|'RANDOM'} initialDirection
 * @property {{min:number,max:number}} speedDegSec
 * @property {'CONSTANT'|'STEPPED'|'SMOOTH'|'ALTERNATING'} speedMode
 * @property {{
 *   mode:'NONE'|'FIXED'|'RANDOM_RANGE',
 *   intervalSec?:number,
 *   intervalRangeSec?:[number,number],
 *   warningSec:number,
 *   transitionSec:number
 * }} reversal
 * @property {{intervalSec?:number, transitionSec:number}} speedChange
 * @property {{mode:'NONE'|'STEADY'|'GUSTING',strength:number,direction:string,frequencyHz?:number}} wind
 * @property {{minSeparationDeg:number}} collision
 * @property {string} introText
 */
```

示例：

```js
{
  id: 3,
  knifeCount: 6,
  initialDirection: 'CW',
  speedDegSec: { min: 60, max: 60 },
  speedMode: 'CONSTANT',
  reversal: {
    mode: 'FIXED', intervalSec: 4,
    warningSec: 0.5, transitionSec: 0.4
  },
  speedChange: { transitionSec: 0.4 },
  collision: { minSeparationDeg: 26 },
  introText: '注意：靶盘会提前减速并换方向'
}
```

`levels.js` 必须完整承载 50 关配置，不允许在 `game-engine.js` 中使用关卡特判。第 10～50 关使用 `ALTERNATING` 模式，在最小与最大速度之间依次平滑切换。

### 9.2 调度器

- 创建关卡时生成 `seed`，用 PRNG 决定随机初始方向、下一次换向间隔和目标速度。
- 同一局内所有随机结果确定且可重放。测试与调试可显式传 seed；普通重试允许生成新 seed。
- 随机换向间隔下限为 2 秒；取样后立即写入 `nextReversalAtMs`，不得每帧重新随机。
- 到达 `nextReversalAt - warning` 时进入 `WARN`，发一次视觉/音效事件并平滑减速。
- 到达换向点后方向乘以 -1，再在 300～500 ms 内平滑恢复目标速度。
- 平滑速度使用有确定起止时间的插值，如 `smoothstep`；不要使用依赖帧率的 `speed += k * delta` 无限趋近。

```js
t = clamp((simTime - transitionStart) / transitionDuration, 0, 1);
speed = lerp(startSpeed, endSpeed, t * t * (3 - 2 * t));
angle += direction * speed * fixedDt;
```

### 9.3 配置校验

启动时对全部关卡执行：

- ID 唯一且连续为 1～50。
- 飞刀数为整数且在 5～10。
- 速度为有限正数，最小值不大于最大值。
- 换向间隔最小值不低于 2 秒。
- 预告时间大于 0 且小于换向间隔。
- 过渡时间位于 0.3～0.5 秒建议范围；若超出记录警告。
- 理论角容量满足飞刀数要求。
- 随机配置在固定 seed 集合上模拟，确保不会生成非法间隔或速度。

## 10. 输入与节流

### 10.1 统一命令

键盘、鼠标、触摸和 DOM 按钮最终只产生统一命令：

```js
engine.dispatch({ type: 'THROW', source: 'keyboard'|'pointer', atMs });
engine.dispatch({ type: 'PAUSE' });
engine.dispatch({ type: 'RESUME' });
```

输入控制器不直接创建飞刀，也不修改状态。

### 10.2 接受规则

`THROW` 仅在状态严格等于 `PLAYING`、不存在 `flyingKnife` 且 `resultCommitted === false` 时接受。命令一旦接受，状态同步切到 `KNIFE_FLYING`，因此同一事件循环中的第二次输入也会被拒绝。

- 键盘监听 `keydown`，只接受 `event.code === 'Space'` 且 `event.repeat === false`。
- 游戏获得控制权时对空格调用 `preventDefault()`，避免页面滚动。
- `keyup` 只清除按下标志，不触发投掷。
- 指针使用 `pointerdown`，主投掷区只接受主指针/主按钮，并设置 `touch-action: manipulation`。
- HUD、弹层和按钮容器调用 `stopPropagation()` 或通过 `closest('[data-no-throw]')` 排除。
- 不建立输入队列。飞行期间额外输入直接返回拒绝结果。
- 页面隐藏、失焦和横竖屏切换时清除所有 pressed/pointer 状态。

为避免同一次触屏同时触发 `pointerdown` 和合成 `click`，投掷只绑定 `pointerdown`；按钮的普通 UI 操作仍使用 `click`。

## 11. Canvas 渲染、DPR 与响应式

### 11.1 Canvas 尺寸

CSS 决定画布显示尺寸，Canvas backing store 按 DPR 设置：

```js
const dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.style.width = `${cssWidth}px`;
canvas.style.height = `${cssHeight}px`;
canvas.width = Math.round(cssWidth * dpr);
canvas.height = Math.round(cssHeight * dpr);

ctx.setTransform(
  dpr * cssWidth / logicalWidth, 0,
  0, dpr * cssHeight / logicalHeight,
  0, 0
);
```

DPR 上限建议为 2，避免高分屏像素面积过大。每次 resize 都从单位矩阵重新 `setTransform`，禁止累乘缩放。

画布容器保持布局宽高比，宽度不小于 320 px 视口的可用区域，桌面最大 CSS 宽度建议 900 px。DOM 外层使用 `env(safe-area-inset-*)` 避让刘海和手势区。

### 11.2 绘制分层

固定顺序：

1. 背景和训练场装饰。
2. 换向提示/轨迹等靶盘后层。
3. 第 30 关起的风线与风场提示。
4. 已插飞刀的后半层。
5. 靶盘本体及旋转纹理。
6. 已插飞刀前景和飞行刀。
7. 角色握镖/快速下投帧。
8. 粒子、命中环、短消息。
9. 调试层。

HUD 和弹层使用 DOM，不绘进 Canvas。这样可保留键盘焦点、屏幕阅读器标签和响应式排版能力。

### 11.3 Resize 与布局稳定性

- 使用 `ResizeObserver` 监听容器，不在每帧读取布局。
- resize 回调只标记 `resizePending`，在下一帧绘制前统一重算，避免布局抖动。
- 物理使用逻辑坐标，CSS 缩放不改变碰撞。
- 横竖屏布局重建会改变世界位置，因此在进行中先自动暂停；恢复后从相同盘面角、已插刀局部角和剩余数量继续。
- `prefers-reduced-motion: reduce` 时关闭屏幕震动，粒子数量至少减少 70%，非必要缩放动画缩短或取消。

## 12. 资源加载与降级

### 12.1 资源清单

```js
const ASSET_MANIFEST = {
  essential: [
    { id: 'characterIdle', type: 'image', url: 'assets/images/character-idle.webp' },
    { id: 'target', type: 'image', url: 'assets/images/target.webp' },
    { id: 'knife', type: 'image', url: 'assets/images/foam-knife.webp' }
  ],
  optional: [
    { id: 'bgm', type: 'audio', url: 'assets/audio/bgm.mp3' },
    { id: 'hitSfx', type: 'audio', url: 'assets/audio/hit.mp3' }
  ]
};
```

图片通过 `Image` + `decode()` 预载；音频可先 fetch 为 ArrayBuffer，待首次用户手势创建/恢复 AudioContext 后解码。加载器返回：

```js
{ assets: Map<string, AssetHandle>, failures: AssetFailure[] }
```

### 12.2 降级层级

1. 单张图片失败：Canvas 用内置几何图形绘制对应角色、彩色圆盘或圆头练习飞刀，游戏仍可玩。
2. 音频失败或浏览器禁止播放：静默运行，UI 仍通过文字和图形反馈；音效按钮标记不可用或保持静音。
3. 可选装饰失败：直接省略。
4. 清单整体超时：展示“部分资源未加载，使用简洁模式继续”和“重新加载”选项，不能无限等待。
5. JavaScript 入口加载失败：`index.html` 中保留 `<noscript>` 和静态错误说明。

资源句柄不能散落在规则逻辑中，只能由渲染器和音频管理器访问。

## 13. 本地存储

### 13.1 数据结构

使用单一命名空间键 `knifeHero.save.v1`：

```js
{
  version: 1,
  progress: {
    unlockedLevel: 1,
    clearedLevels: []
  },
  tutorialCompleted: false,
  audio: {
    muted: false,
    musicEnabled: true,
    sfxEnabled: true
  },
  motionPreference: 'SYSTEM' // SYSTEM | REDUCED | FULL
}
```

### 13.2 安全读写

- 所有 `localStorage` 访问放在 `try/catch`，Storage 不可用时使用内存默认值继续。
- 读取后逐字段校验，不使用不可信值直接索引关卡数组。
- `unlockedLevel` clamp 到 1～50；`clearedLevels` 仅保留 1～50 的唯一整数。
- 通关保存是幂等操作：`unlockedLevel = max(old, min(levelId + 1, 50))`。
- 同一存档命名空间保存金币、已解锁商品与当前装备；旧版存档缺少字段时自动补默认值。
- 通关事件一次性增加 20 金币；购买、盲盒扣款和重复返还均通过存储适配器原子更新。
- JSON 解析失败、版本未知或数据不完整时迁移到默认结构，不阻塞启动。
- 存储写入失败只发一次非阻塞诊断，不重复弹窗打扰儿童。

接口：

```js
loadSave(): { value: SaveData, persistenceAvailable: boolean, warnings: string[] }
updateSave(mutator: (draft: SaveData) => void): SaveData
resetSave(): SaveData
```

## 14. 音效策略

- 使用一个 `AudioManager` 封装 Web Audio API；首个用户手势调用 `unlock()`，此前的音效不排队补播。
- 背景音乐、音效分两个 GainNode，再接 Master GainNode。统一静音立即把 Master gain 设为 0，并停止或暂停 BGM。
- 音效事件是语义化名称：`throw`、`hit`、`collision`、`reversalWarning`、`levelClear`、`button`；规则层不引用音频文件。
- 高频事件设置最短重播间隔，换向提示和结算事件按 `sessionId + eventId` 去重。
- 页面隐藏或进入 `PAUSED` 时暂停 BGM；恢复后仅在用户明确继续且未静音时恢复。
- 音量上限保守，避免多个音效叠加削波；建议 SFX 0.6、BGM 0.25、Master 0.8。
- `AudioContext` 创建、resume、decode 和播放全部捕获异常；音频永远不能让游戏状态失败。

接口：

```js
audio.unlock(): Promise<boolean>
audio.playSfx(name, { eventId, volume } = {}): void
audio.startMusic(): void
audio.pauseMusic(): void
audio.setMuted(boolean): void
audio.dispose(): void
```

## 15. 关键 API 契约

### 15.1 GameEngine

```js
createGameEngine({ levels, rngFactory, onEvent }): GameEngine

engine.startLevel(levelId, { seed } = {}): { sessionId, seed }
engine.dispatch(command): { accepted: boolean, reason?: string }
engine.update(fixedDtSec): void
engine.getSnapshot(): RenderSnapshot
engine.pause(reason): void
engine.resume(): void
engine.destroyLevel(): void
```

约束：

- `update` 只接受固定步长，开发模式下对异常值抛出明确错误。
- `getSnapshot` 不允许调用方修改引擎内部数据；可返回冻结浅对象和新数组，或只读视图。
- `onEvent` 只发离散语义事件，UI/音频不得通过回调修改引擎内部状态。

### 15.2 状态机

```js
machine.getState(): GameState
machine.can(eventType): boolean
machine.transition(eventType, payload): TransitionResult
machine.subscribe(listener): () => void
```

`TransitionResult` 包含 `{ accepted, from, to, reason? }`。一次 `transition` 同步完成，监听器在状态写入后调用。

### 15.3 碰撞纯函数

```js
checkFlightCollision({ previousPose, currentPose, targetPose, inserted, metrics })
  => { collided: boolean, knifeId?: number, point?: Vec2 }

checkInsertionCollision({ newLocalAngleRad, inserted, minSeparationRad })
  => { collided: boolean, knifeId?: number, separationRad?: number }
```

相同输入必须得到相同输出，不读取全局状态。

### 15.4 渲染快照

```js
{
  state,
  sessionId,
  levelId,
  remainingKnives,
  target: { angleRad, direction, speedRadSec, phase },
  flyingKnife: null | { x, y },
  insertedKnives: [{ id, worldAngleRad }],
  effects: [...],
  reducedMotion: boolean
}
```

渲染器只能消费快照，不向引擎写回。

### 15.5 UI 事件

引擎向应用层发出的事件至少包括：

```text
STATE_CHANGED, THROW_STARTED, KNIFE_INSERTED, COLLISION,
REVERSAL_WARNING, LEVEL_CLEARED, GAME_COMPLETED, SAVE_REQUIRED
```

每个事件包含 `eventId`、`sessionId` 和必要载荷。UI、音频和存储分别订阅，使用 eventId 去重。

## 16. 错误边界与恢复

### 16.1 启动边界

`app.js` 的 `bootstrap()` 包围配置校验、存储加载、资源加载和控制器创建。未预期异常时：

1. 停止 rAF 和音频。
2. 记录安全诊断信息到控制台，不显示堆栈给儿童。
3. 用独立于 Canvas 的 DOM 错误卡片显示“游戏暂时没有准备好”，提供“重新加载”按钮。

### 16.2 游戏循环边界

rAF 回调顶层使用一次 `try/catch`。发生异常后必须取消下一帧、进入不可投掷的安全状态并显示恢复 UI，不能继续在损坏状态下循环刷错。

### 16.3 可预期失败

| 失败 | 处理 |
| --- | --- |
| 单个资源加载失败 | 使用几何占位或静音 |
| Storage 读取/写入失败 | 内存模式继续 |
| AudioContext 被拒绝 | 静音继续 |
| 非法输入/非法状态迁移 | 拒绝命令，开发模式警告 |
| 非法关卡 ID | 返回菜单并显示友好提示 |
| 页面长时间停顿 | 自动暂停，清空累计帧差 |
| Resize 得到 0 尺寸 | 暂停绘制但保留状态，尺寸恢复后重绘 |
| 重复结算 | `resultCommitted` 拒绝后续结果 |

全局 `error` 和 `unhandledrejection` 只用于诊断与最后兜底，不替代局部错误处理。

## 17. 性能目标与预算

| 指标 | 目标 |
| --- | --- |
| 输入到投掷状态改变 | 同一事件循环内，通常 < 16 ms，必须 < 100 ms |
| 桌面/中端移动设备帧率 | 目标 60 FPS |
| 低性能设备 | 可接受不低于 30 FPS |
| 每帧脚本 + 绘制 | 60 FPS 时平均 < 10 ms，P95 < 16 ms |
| 首屏关键资源 | 建议压缩后总计 < 2 MB |
| Canvas backing store | DPR 上限 2，像素面积建议 < 4 百万 |
| 活跃碰撞对象 | 最多 1 把飞行刀 + 10 把已插刀，O(n) 扫描 |
| 每帧垃圾分配 | 正常玩法接近 0；复用向量、效果和数组 |

性能策略：

- 预计算图片尺寸、角度常量和关卡弧度值。
- 目标纹理等静态复杂图形可绘制到离屏 Canvas 缓存，旋转时复用。
- 粒子使用固定容量对象池，减少动态效果时降低数量。
- 不在循环中访问 DOM 布局属性、创建音频节点树或 JSON 序列化。
- HUD 文本只在值变化时更新 DOM，不每帧写入。
- 调试 FPS 与碰撞绘制默认关闭，可用 `?debug=collision` 启用。

## 18. 可测试性设计

### 18.1 单元测试

使用 `node:test` 和 `node:assert/strict`，不依赖浏览器：

- `angles`：跨 0/2π 的环形距离、归一化、边界相等。
- `geometry`：平行、垂直、相交和零长度线段的最短距离。
- `collision`：明显分离必成功、明显重叠必失败、等于阈值成功、飞行途中扫碰。
- `state-machine`：全部合法迁移和非法迁移；重复 THROW、重复结算被拒绝。
- `motion`：固定 seed 下换向时刻、预告时刻和速度插值精确。
- `level-validator`：飞刀上限、最短换向间隔和容量约束。
- `storage`：损坏 JSON、越界值、未知字段、写入异常和幂等解锁。

### 18.2 确定性模拟测试

提供不渲染的 `SimulationHarness`：

```js
const sim = createSimulationHarness({ levelId: 7, seed: 12345 });
sim.advanceMs(1000, { stepMs: 1000 / 120 });
sim.throw();
sim.runUntil(s => s.state !== 'KNIFE_FLYING');
assert.deepEqual(sim.events, expectedEvents);
```

同一 seed、同一命令时间线必须产生相同盘面角、事件序列和结算结果。分别用 30、60、120 Hz 的“渲染调用频率”驱动相同固定步模拟，最终结果必须一致。

### 18.3 关卡可行性测试

- 每关运行固定 seed 集合（建议至少 100 个），验证配置不会生成非法速度、过短换向或 NaN。
- 自动求解器不需要模拟儿童最优策略，可按候选时间网格搜索安全落点；每关至少找到一组完整插入序列。
- 对发布候选至少做 PRD 要求的每关 20 次自动/人工完整通关验证。
- 10 刀关重点检查 `10 * minSeparationDeg <= 360` 及可视间距。

### 18.4 浏览器集成测试

即使首版不引入自动化框架，也必须保留可注入适配器：假时钟、内存 Storage、静默 Audio、假 AssetLoader。浏览器手工/后续 E2E 覆盖：

- 快速连按空格、按住空格、pointer 与 click 重复事件。
- 飞行中暂停/继续，标签页隐藏后恢复。
- 失败和成功弹层只出现一次，焦点正确移动和恢复。
- 刷新后解锁关卡与静音保留。
- 资源 404、Storage 抛异常和 AudioContext 拒绝时仍可游玩。
- 320 px 竖屏、常见平板、桌面和横屏切换。
- Chrome、Edge、Safari 当前主流版本。
- 系统减少动态效果、键盘全流程和空格不滚动页面。

### 18.5 调试能力

开发模式支持：

- `?debug=collision`：绘制胶囊体、安全扇区、命中线和碰撞点。
- `?seed=123`：固定随机序列。
- `?level=10`：仅开发环境直达指定关卡，不写入解锁进度。
- FPS、固定步数、丢弃累计时间和当前状态的小型面板。

调试开关不得影响碰撞参数或生产存档。

## 19. 编码顺序与完成定义

建议编码 Agent 按以下顺序实现，以便每一步可验证：

1. `angles`、`geometry`、`collision`、`rng` 和对应单测。
2. 关卡配置、校验器、运动调度器和确定性测试。
3. 状态机、LevelRuntime、GameEngine 和无渲染模拟测试。
4. game-loop、输入控制器与页面自动暂停。
5. Canvas 基础几何降级渲染；先完成全部玩法再接美术资源。
6. DOM 菜单、HUD、弹层、键盘焦点和 aria-live。
7. 资源加载、精灵、动画、音频与本地存储。
8. 响应式、DPR、减少动态效果和跨浏览器验证。

架构层面的完成定义：

- 游戏规则不依赖 Canvas/DOM，核心测试可由 Node 直接执行。
- 50 个关卡完全配置化，启动时全部通过校验。
- 所有结算路径具有一次性闩锁和 sessionId 隔离。
- 60/120 Hz 与模拟掉帧测试结果一致。
- 碰撞调试层证明视觉体大于实际碰撞体，临界角测试稳定。
- 资源、音频、本地存储分别故障时无白屏。
- 移动、桌面、键盘和触控均通过 PRD 验收清单。

## 20. 关键决策摘要

1. 选择 Canvas 2D + DOM 混合 UI：Canvas 保证旋转和碰撞共用坐标，DOM 保证按钮、弹层和无障碍能力。
2. 使用 120 Hz 固定模拟步长和 rAF 绘制：消除刷新率差异，并降低高速飞刀穿透风险。
3. 已插飞刀只保存相对盘面的局部角：天然保证与靶盘同步，避免逐帧位置漂移。
4. 碰撞采用“飞行胶囊体 + 插入最小中心角”双阶段模型：覆盖飞行途中碰撞和边缘落点重叠。
5. 状态机、`resultCommitted` 和 `sessionId` 三重保护：防止重复投掷、重复结算与重试后的异步污染。
6. 带种子 PRNG 驱动随机关卡：普通游戏保留变化，测试和问题复现保持确定性。
7. 图片、音频和 Storage 全部通过适配器隔离并可降级：任何单项能力失败都不应破坏核心玩法。
