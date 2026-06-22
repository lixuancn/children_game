import { METRICS } from '../config/constants.js';

const SOURCE = Object.freeze({ knife: [0, 0], target: [512, 0], heroReady: [0, 512], heroThrow: [512, 512], heroWin: [1024, 512] });

export function createCanvasRenderer(canvas, image, { reducedMotion = false, debug = false } = {}) {
  const ctx = canvas.getContext('2d');
  let heroPose = 'heroReady';
  let heroPoseUntil = 0;
  let targetPulseUntil = 0;
  let collisionEvidence = null;
  let cosmetics = { sizeScale: 1, skin: 'classic' };
  const effects = [];

  function drawSprite(name, x, y, width, height = width) {
    if (!image) return false;
    const [sx, sy] = SOURCE[name];
    ctx.drawImage(image, sx, sy, 512, 512, x, y, width, height);
    return true;
  }
  function drawKnifeAt(x, y, angle = 0, size = 116, alpha = 1) {
    const paintedSize = size * cosmetics.sizeScale;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(angle);
    if (cosmetics.skin === 'star') ctx.filter = 'hue-rotate(35deg) saturate(1.35) brightness(1.08)';
    else if (cosmetics.skin === 'rainbow') ctx.filter = `hue-rotate(${Math.round((x + y) % 360)}deg) saturate(1.55)`;
    if (!drawSprite('knife', -paintedSize / 2, -paintedSize, paintedSize, paintedSize)) {
      ctx.lineWidth = 9; ctx.strokeStyle = '#17324d'; ctx.fillStyle = '#f26a4f';
      ctx.beginPath(); ctx.roundRect(-14 * cosmetics.sizeScale, -90 * cosmetics.sizeScale, 28 * cosmetics.sizeScale, 78 * cosmetics.sizeScale, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2878c8'; ctx.fillRect(-17 * cosmetics.sizeScale, -108 * cosmetics.sizeScale, 34 * cosmetics.sizeScale, 25 * cosmetics.sizeScale);
    }
    ctx.filter = 'none';
    if (cosmetics.skin === 'star') {
      ctx.fillStyle = '#ffd45c'; ctx.strokeStyle = '#17324d'; ctx.lineWidth = 2;
      ctx.font = `900 ${Math.max(14, paintedSize * .16)}px sans-serif`; ctx.textAlign = 'center';
      ctx.strokeText('★', 0, -paintedSize * .47); ctx.fillText('★', 0, -paintedSize * .47);
    }
    ctx.restore();
  }
  function setCosmetics(next = {}) {
    cosmetics = {
      sizeScale: Number.isFinite(next.sizeScale) ? Math.max(.65, Math.min(1.35, next.sizeScale)) : 1,
      skin: ['classic', 'star', 'rainbow'].includes(next.skin) ? next.skin : 'classic',
    };
  }
  function addEffect(type, payload = {}) {
    const now = performance.now();
    if (type === 'throw') { heroPose = 'heroThrow'; heroPoseUntil = now + 115; }
    if (type === 'hit') { targetPulseUntil = now + 140; effects.push({ type: 'stars', start: now, duration: reducedMotion ? 180 : 600 }); }
    if (type === 'collision') {
      const point = payload.collisionPoint || { x: METRICS.knifeSpawnTip.x, y: METRICS.targetCenter.y - METRICS.attachRadius };
      collisionEvidence = { ...payload, collisionPoint: point };
      effects.push({ type: 'collisionPulse', start: now, duration: reducedMotion ? 250 : 900, ...point });
    }
    if (type === 'clear') heroPose = 'heroWin';
  }
  function clearCollisionEvidence() {
    collisionEvidence = null;
    for (let index = effects.length - 1; index >= 0; index -= 1) {
      if (effects[index].type === 'collisionPulse') effects.splice(index, 1);
    }
  }
  function drawCollisionEvidence(now) {
    if (!collisionEvidence) return;
    const { collisionPoint, flyingPoint, insertedPoint, flyingKnife } = collisionEvidence;
    if (flyingKnife) drawKnifeAt(flyingKnife.x, flyingKnife.y, flyingKnife.angleRad || 0, 116, .82);

    ctx.save();
    ctx.strokeStyle = '#e8872e';
    ctx.fillStyle = 'rgb(255 255 255 / 92%)';
    ctx.lineWidth = 7;
    if (flyingPoint && insertedPoint) {
      ctx.setLineDash([9, 7]);
      ctx.beginPath(); ctx.moveTo(flyingPoint.x, flyingPoint.y); ctx.lineTo(insertedPoint.x, insertedPoint.y); ctx.stroke();
      ctx.setLineDash([]);
    }
    const pulse = reducedMotion ? 0 : Math.sin(now / 110) * 3;
    ctx.beginPath(); ctx.arc(collisionPoint.x, collisionPoint.y, 24 + pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e8872e';
    ctx.beginPath(); ctx.arc(collisionPoint.x, collisionPoint.y, 7, 0, Math.PI * 2); ctx.fill();

    const labelWidth = 176; const labelHeight = 48;
    const labelX = Math.max(14, Math.min(METRICS.width - labelWidth - 14, collisionPoint.x - labelWidth / 2));
    const labelY = Math.max(92, collisionPoint.y - 88);
    ctx.strokeStyle = '#17324d'; ctx.lineWidth = 5; ctx.fillStyle = '#fff7e5';
    ctx.beginPath(); ctx.roundRect(labelX, labelY, labelWidth, labelHeight, 18); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(collisionPoint.x, labelY + labelHeight); ctx.lineTo(collisionPoint.x, collisionPoint.y - 28); ctx.stroke();
    ctx.fillStyle = '#17324d'; ctx.font = '900 23px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('碰到了这里', labelX + labelWidth / 2, labelY + labelHeight / 2 + 1);
    ctx.restore();
  }
  function drawWind(wind, now) {
    if (!wind?.enabled) return;
    const direction = wind.direction || 1;
    const speed = Math.abs(wind.velocity);
    const count = reducedMotion ? 5 : 10;
    ctx.save();
    ctx.strokeStyle = 'rgb(255 255 255 / 74%)';
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let index = 0; index < count; index += 1) {
      const laneY = 300 + (index * 53) % 420;
      const travel = reducedMotion ? index * 83 : now * (.08 + speed / 1800) + index * 97;
      const x = ((travel % 850) - 65) * direction + (direction < 0 ? METRICS.width : 0);
      const length = 48 + (index % 3) * 22;
      ctx.beginPath();
      ctx.moveTo(x, laneY);
      ctx.quadraticCurveTo(x + direction * length * .52, laneY - 9, x + direction * length, laneY);
      ctx.stroke();
    }
    ctx.restore();
  }
  function background(wind, now) {
    const gradient = ctx.createLinearGradient(0, 0, 0, METRICS.height);
    gradient.addColorStop(0, '#bfeaff'); gradient.addColorStop(.72, '#e9f9ff'); gradient.addColorStop(1, '#9edb8e');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, METRICS.width, METRICS.height);
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    [[85,170,60],[600,210,48],[110,500,34]].forEach(([x,y,r]) => { ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill(); });
    ctx.fillStyle = '#86c978'; ctx.fillRect(0, 870, METRICS.width, 90);
    drawWind(wind, now);
  }
  function draw(snapshot) {
    const now = performance.now();
    if (heroPoseUntil && now >= heroPoseUntil) { heroPose = 'heroReady'; heroPoseUntil = 0; }
    ctx.clearRect(0, 0, METRICS.width, METRICS.height); background(snapshot?.wind, now);
    if (!snapshot?.runtime && !snapshot?.target) return;
    const target = snapshot.target;
    const pulse = targetPulseUntil > now && !reducedMotion ? 1.035 : 1;
    for (const knife of snapshot.insertedKnives) {
      const x = METRICS.targetCenter.x + Math.cos(knife.worldAngleRad) * METRICS.attachRadius;
      const y = METRICS.targetCenter.y + Math.sin(knife.worldAngleRad) * METRICS.attachRadius;
      drawKnifeAt(x, y, knife.worldAngleRad + Math.PI / 2 + (knife.tiltRad || 0));
    }
    ctx.save(); ctx.translate(METRICS.targetCenter.x, METRICS.targetCenter.y); ctx.rotate(target.angleRad); ctx.scale(pulse, pulse);
    if (!drawSprite('target', -174, -174, 348, 348)) {
      ctx.fillStyle = '#ffd45c'; ctx.strokeStyle = '#17324d'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(0,0,METRICS.targetRadius,0,Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#f26a4f'; ctx.lineWidth = 24; for (let i=0;i<8;i+=2) { ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(METRICS.targetRadius*Math.cos(i*Math.PI/4),METRICS.targetRadius*Math.sin(i*Math.PI/4)); ctx.stroke(); }
    }
    ctx.restore();
    if (snapshot.flyingKnife && heroPose !== 'heroThrow') drawKnifeAt(snapshot.flyingKnife.x, snapshot.flyingKnife.y, snapshot.flyingKnife.angleRad || 0, 116);
    ctx.save(); ctx.translate(360, 188);
    if (!drawSprite(heroPose, -118, -118, 236, 236)) {
      ctx.fillStyle='#ffd45c'; ctx.strokeStyle='#17324d'; ctx.lineWidth=8; ctx.beginPath();ctx.arc(0,0,75,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
    ctx.restore();
    for (let index = effects.length - 1; index >= 0; index -= 1) {
      const effect = effects[index]; const progress = (now - effect.start) / effect.duration;
      if (progress >= 1) { effects.splice(index, 1); continue; }
      ctx.save(); ctx.globalAlpha = 1 - progress;
      if (effect.type === 'stars') {
        ctx.fillStyle = '#ffd45c'; ctx.font = 'bold 36px sans-serif'; ctx.textAlign = 'center';
        const count = reducedMotion ? 1 : 5;
        for (let i=0;i<count;i++) ctx.fillText('★', 360 + Math.cos(i*1.7)*55*(.4+progress), 470 + Math.sin(i*1.7)*35*(.4+progress));
      } else if (effect.type === 'collisionPulse') {
        ctx.strokeStyle='#e8872e';ctx.lineWidth=8;ctx.beginPath();ctx.arc(effect.x,effect.y,22+progress*48,0,Math.PI*2);ctx.stroke();
      }
      ctx.restore();
    }
    drawCollisionEvidence(now);
    if (debug) {
      ctx.save(); ctx.strokeStyle='#e000c0'; ctx.setLineDash([7,7]); ctx.beginPath(); ctx.moveTo(0,METRICS.targetCenter.y-METRICS.attachRadius); ctx.lineTo(METRICS.width,METRICS.targetCenter.y-METRICS.attachRadius); ctx.stroke(); ctx.restore();
    }
  }
  return { draw, addEffect, clearCollisionEvidence, setCosmetics };
}
