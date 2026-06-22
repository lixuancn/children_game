import test from 'node:test';
import assert from 'node:assert/strict';
import { degToRad } from '../js/domain/angles.js';
import { checkFlightCollision, checkInsertionCollision } from '../js/domain/collision.js';
import { closestSegmentPoints, segmentCircleFirstIntersection, segmentDistance } from '../js/domain/geometry.js';

test('线段最短距离覆盖相交、平行和零长度情况', () => {
  assert.equal(segmentDistance({x:0,y:0},{x:10,y:10},{x:0,y:10},{x:10,y:0}), 0);
  assert.equal(segmentDistance({x:0,y:0},{x:10,y:0},{x:0,y:5},{x:10,y:5}), 5);
  assert.equal(segmentDistance({x:0,y:0},{x:0,y:0},{x:3,y:4},{x:3,y:4}), 5);
});

test('能返回两条线段之间可视化用的最近点', () => {
  const closest = closestSegmentPoints({x:0,y:0},{x:10,y:0},{x:4,y:5},{x:4,y:12});
  assert.deepEqual(closest.first, {x:4,y:0});
  assert.deepEqual(closest.second, {x:4,y:5});
  assert.equal(closest.distanceSquared, 25);
});

test('斜向飞行轨迹能找到首次圆周命中点', () => {
  const hit = segmentCircleFirstIntersection({x:0,y:-10},{x:4,y:2},{x:0,y:0},5);
  assert.ok(hit);
  assert.ok(hit.t > 0 && hit.t < 1);
  assert.ok(Math.abs(Math.hypot(hit.x, hit.y) - 5) < 1e-9);
});

test('插入角只在接近可见刀身宽度时失败，等于阈值安全', () => {
  const inserted = [{ id: 7, localAngleRad: 0 }];
  assert.equal(checkInsertionCollision({ newLocalAngleRad: degToRad(8), inserted, minSeparationRad: degToRad(9) }).collided, true);
  assert.equal(checkInsertionCollision({ newLocalAngleRad: degToRad(9), inserted, minSeparationRad: degToRad(9) }).collided, false);
  assert.equal(checkInsertionCollision({ newLocalAngleRad: degToRad(12), inserted, minSeparationRad: degToRad(9) }).collided, false);
});

test('飞行胶囊体能碰到竖直路径上的已插飞刀', () => {
  const metrics = { targetCenter: {x:100,y:200}, attachRadius:50, knifeLength:60, knifeCollisionRadius:5 };
  const result = checkFlightCollision({
    flyingKnife: {x:100,y:110}, targetAngleRad: 0,
    inserted: [{id:1, localAngleRad:-Math.PI/2}], metrics,
  });
  assert.equal(result.collided, true);
  assert.equal(result.knifeId, 1);
  assert.ok(Number.isFinite(result.collisionPoint.x));
  assert.ok(Number.isFinite(result.collisionPoint.y));
});

test('碰撞检测会保留飞行与已插飞镖的倾斜角', () => {
  const metrics = { targetCenter: {x:100,y:200}, attachRadius:50, knifeLength:60, knifeCollisionRadius:6 };
  const result = checkFlightCollision({
    flyingKnife: {x:100,y:118,angleRad:-.16}, targetAngleRad: 0,
    inserted: [{id:1, localAngleRad:-Math.PI/2, tiltRad:.12}], metrics,
  });
  assert.equal(result.collided, true);
});
