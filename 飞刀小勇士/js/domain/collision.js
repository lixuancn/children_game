import { circularDistance } from './angles.js';
import { closestSegmentPoints, segmentDistance } from './geometry.js';

const EPSILON = 1e-9;

export function checkInsertionCollision({ newLocalAngleRad, inserted, minSeparationRad }) {
  for (const knife of inserted) {
    const separationRad = circularDistance(newLocalAngleRad, knife.localAngleRad);
    if (separationRad + EPSILON < minSeparationRad) {
      return { collided: true, knifeId: knife.id, separationRad };
    }
  }
  return { collided: false };
}

function pointOnRadius(center, radius, angle) {
  return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
}

function knifeBodyEnd(tip, length, drawAngleRad) {
  return {
    x: tip.x + Math.sin(drawAngleRad) * length,
    y: tip.y - Math.cos(drawAngleRad) * length,
  };
}

export function checkFlightCollision({ flyingKnife, targetAngleRad, inserted, metrics }) {
  const flyingEnd = { x: flyingKnife.x, y: flyingKnife.y };
  const flyingStart = knifeBodyEnd(flyingEnd, metrics.knifeLength, flyingKnife.angleRad || 0);
  for (const knife of inserted) {
    const worldAngle = targetAngleRad + knife.localAngleRad;
    const installedStart = pointOnRadius(metrics.targetCenter, metrics.attachRadius, worldAngle);
    const installedDrawAngle = worldAngle + Math.PI / 2 + (knife.tiltRad || 0);
    const installedEnd = knifeBodyEnd(installedStart, metrics.knifeLength, installedDrawAngle);
    if (segmentDistance(flyingStart, flyingEnd, installedStart, installedEnd)
      < metrics.knifeCollisionRadius * 2 - EPSILON) {
      const closest = closestSegmentPoints(flyingStart, flyingEnd, installedStart, installedEnd);
      return {
        collided: true,
        knifeId: knife.id,
        separation: Math.sqrt(closest.distanceSquared),
        flyingPoint: closest.first,
        insertedPoint: closest.second,
        collisionPoint: {
          x: (closest.first.x + closest.second.x) / 2,
          y: (closest.first.y + closest.second.y) / 2,
        },
      };
    }
  }
  return { collided: false };
}
