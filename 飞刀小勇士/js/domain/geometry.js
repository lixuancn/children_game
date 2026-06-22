const sq = (value) => value * value;
const distanceSquared = (a, b) => sq(a.x - b.x) + sq(a.y - b.y);

export function closestPointOnSegment(point, start, end) {
  const lengthSquared = distanceSquared(start, end);
  if (lengthSquared === 0) return { ...start };
  const t = Math.max(0, Math.min(1,
    ((point.x - start.x) * (end.x - start.x) + (point.y - start.y) * (end.y - start.y)) / lengthSquared,
  ));
  return {
    x: start.x + t * (end.x - start.x),
    y: start.y + t * (end.y - start.y),
  };
}

export function pointSegmentDistanceSquared(point, start, end) {
  return distanceSquared(point, closestPointOnSegment(point, start, end));
}

export function segmentCircleFirstIntersection(start, end, center, radius) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const fx = start.x - center.x;
  const fy = start.y - center.y;
  const a = dx * dx + dy * dy;
  if (a === 0) return null;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radius * radius;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const candidates = [(-b - root) / (2 * a), (-b + root) / (2 * a)]
    .filter((value) => value >= 0 && value <= 1)
    .sort((left, right) => left - right);
  if (!candidates.length) return null;
  const t = candidates[0];
  return { x: start.x + dx * t, y: start.y + dy * t, t };
}

export function closestSegmentPoints(a, b, c, d) {
  const candidates = [
    { first: a, second: closestPointOnSegment(a, c, d) },
    { first: b, second: closestPointOnSegment(b, c, d) },
    { first: closestPointOnSegment(c, a, b), second: c },
    { first: closestPointOnSegment(d, a, b), second: d },
  ];
  return candidates.reduce((best, candidate) => {
    const candidateDistance = distanceSquared(candidate.first, candidate.second);
    return candidateDistance < best.distanceSquared
      ? { ...candidate, distanceSquared: candidateDistance }
      : best;
  }, { ...candidates[0], distanceSquared: distanceSquared(candidates[0].first, candidates[0].second) });
}

function orientation(a, b, c) {
  const value = (b.y - a.y) * (c.x - b.x) - (b.x - a.x) * (c.y - b.y);
  return Math.abs(value) < 1e-9 ? 0 : (value > 0 ? 1 : 2);
}
function onSegment(a, b, c) {
  return b.x <= Math.max(a.x, c.x) && b.x >= Math.min(a.x, c.x)
    && b.y <= Math.max(a.y, c.y) && b.y >= Math.min(a.y, c.y);
}
export function segmentsIntersect(a, b, c, d) {
  const o1 = orientation(a, b, c); const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a); const o4 = orientation(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  return (o1 === 0 && onSegment(a, c, b)) || (o2 === 0 && onSegment(a, d, b))
    || (o3 === 0 && onSegment(c, a, d)) || (o4 === 0 && onSegment(c, b, d));
}
export function segmentDistance(a, b, c, d) {
  if (segmentsIntersect(a, b, c, d)) return 0;
  return Math.sqrt(Math.min(
    pointSegmentDistanceSquared(a, c, d), pointSegmentDistanceSquared(b, c, d),
    pointSegmentDistanceSquared(c, a, b), pointSegmentDistanceSquared(d, a, b),
  ));
}
