// Plain Node, no dependencies. Run: node tests/physics.test.js
import { PhysicsSystem, WORLD, PLAYER } from '../src/systems/PhysicsSystem.js';
import { Config } from '../src/core/Config.js';

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`PASS ${name}`); }
  else { failed++; console.log(`FAIL ${name}`); }
}

function makeEntity(x, y, hw = 0.225, hh = 0.65) {
  return { position: { x, y, z: 0 }, bounds: { halfWidth: hw, halfHeight: hh, offsetY: hh },
           velocity: { x: 0, y: 0 } };
}

// 1. Lands and rests without jitter
{
  const p = new PhysicsSystem(); p.init({});
  p.addStaticBox({ x: -10, y: -1, w: 20, h: 1, surface: 'stone' });
  const e = makeEntity(0, 3);
  p.register(e, { solid: true, dynamic: true, layer: PLAYER });
  const dt = Config.physics.fixedStep;
  let lastY = null, jitter = false;
  for (let i = 0; i < 300; i++) {
    p.update(dt);
    if (lastY !== null && Math.abs(e.position.y - lastY) > 1e-3 && Math.abs(e.position.y - lastY) < 1e-5) jitter = true;
    lastY = e.position.y;
  }
  check('lands without jitter', Math.abs(e.position.y - 0) < 0.02 && !jitter);
}

// 2. Stops at a wall
{
  const p = new PhysicsSystem(); p.init({});
  p.addStaticBox({ x: 1, y: 0, w: 1, h: 3 });
  const e = makeEntity(0, 0);
  p.register(e, { solid: true, dynamic: true, layer: PLAYER });
  const r = p.move(e, 5, 0);
  check('stops at wall (hitRight)', r.hitRight === true && e.position.x < 1);
}

// 3. Cannot tunnel through 0.1m wall at fall speed 18
{
  const p = new PhysicsSystem(); p.init({});
  p.addStaticBox({ x: -1, y: -0.05, w: 2, h: 0.1, surface: 'stone' });
  const e = makeEntity(0, 5);
  p.register(e, { solid: true, dynamic: true, layer: PLAYER });
  e.velocity.y = -18;
  p.update(0.1);
  check('no tunneling at 18 m/s', e.position.y >= -0.06);
}

// 4. Walk up/down slope stays grounded (basic check)
{
  const p = new PhysicsSystem(); p.init({});
  p.addStaticSlope({ x: 0, y: 0, w: 2, h: 1, direction: 'up-right', surface: 'mud' });
  const e = makeEntity(0.5, 0);
  p.register(e, { solid: true, dynamic: true, layer: PLAYER });
  p.move(e, 1, 0);
  check('walks up slope', e.position.y > 0);
}

// 5. One-way: jump up through, land on top
{
  const p = new PhysicsSystem(); p.init({});
  p.addStaticBox({ x: -1, y: 2, w: 2, h: 0.2, oneWay: true, surface: 'wood_rotten' });
  const e = makeEntity(0, 0);
  p.register(e, { solid: true, dynamic: true, layer: PLAYER });
  p.move(e, 0, 3); // up through
  const above = e.position.y;
  p.move(e, 0, -3); // down onto
  check('one-way: passes up, lands on top', above > 2.5 && Math.abs(e.position.y - 2.2) < 0.05);
}

// 6. isHeadroomFree
{
  const p = new PhysicsSystem(); p.init({});
  p.addStaticBox({ x: -1, y: 1.0, w: 2, h: 0.5 });
  const e = makeEntity(0, 0);
  p.register(e, { solid: true, dynamic: true, layer: PLAYER });
  check('headroom blocked under bar', p.isHeadroomFree(e, 1.3) === false);
  const e2 = makeEntity(5, 0);
  p.register(e2, { solid: true, dynamic: true, layer: PLAYER });
  check('headroom free in open', p.isHeadroomFree(e2, 1.3) === true);
}

// 7. findLedge: 1.2m wall found, 3m wall fails
{
  const p = new PhysicsSystem(); p.init({});
  p.addStaticBox({ x: 0.5, y: 0, w: 1, h: 1.2 });
  const e = makeEntity(0, 0);
  p.register(e, { solid: true, dynamic: true, layer: PLAYER });
  const ok = p.findLedge(e, 1, 0.5, 1.4);
  check('findLedge finds 1.2m wall', ok.found === true);
  p.removeStatic(1);
  p.addStaticBox({ x: 0.5, y: 0, w: 1, h: 3 });
  const no = p.findLedge(e, 1, 0.5, 1.4);
  check('findLedge rejects 3m wall', no.found === false);
}

// 8. raycast hits floor
{
  const p = new PhysicsSystem(); p.init({});
  p.addStaticBox({ x: -5, y: -1, w: 10, h: 1, surface: 'stone' });
  const hit = p.raycast({ x: 0, y: 5 }, { x: 0, y: -1 }, 10, WORLD);
  check('raycast hits floor', hit && Math.abs(hit.point.y - 0) < 0.01);
}

// 9. tryPush moves box, stops at wall
{
  const p = new PhysicsSystem(); p.init({});
  p.addStaticBox({ x: 2, y: 0, w: 1, h: 1 });
  const box = makeEntity(0, 0, 0.5, 0.5);
  p.register(box, { solid: true, dynamic: false, layer: 8 });
  const player = makeEntity(-1, 0);
  p.register(player, { solid: true, dynamic: true, layer: PLAYER });
  const moved = p.tryPush(player, box, 0.5);
  check('tryPush moves box', moved > 0 && box.position.x > 0);
  const moved2 = p.tryPush(player, box, 5);
  check('tryPush stops at wall', box.position.x < 2 && moved2 < 5);
}

// 10. Ceiling snap against solid body stops cleanly below without teleport (Fix 2)
{
  const p = new PhysicsSystem(); p.init({});
  const ceilingBox = makeEntity(0, 2.0, 1.0, 0.25); // bottom at y = 2.0, top at y = 2.5
  p.register(ceilingBox, { solid: true, dynamic: false, layer: WORLD });
  const e = makeEntity(0, 0); // height = 1.3 (halfHeight = 0.65, offsetY = 0.65)
  p.register(e, { solid: true, dynamic: true, layer: PLAYER, collidesWith: WORLD });

  let hitCeiling = false;
  let maxStepY = 0;
  let prevY = e.position.y;
  for (let i = 0; i < 30; i++) {
    const r = p.move(e, 0, 0.08);
    const step = Math.abs(e.position.y - prevY);
    if (step > maxStepY) maxStepY = step;
    prevY = e.position.y;
    if (r.hitCeiling) {
      hitCeiling = true;
      break;
    }
  }
  const expectedTopY = 2.0 - (e.bounds.offsetY + e.bounds.halfHeight);
  check(
    'ceiling snap stops cleanly without teleport',
    hitCeiling && Math.abs(e.position.y - expectedTopY) < 0.01 && maxStepY <= 0.081
  );
}

// 11. getGroundInfo returns signed slopeAngle in degrees (Fix 3)
{
  const p = new PhysicsSystem(); p.init({});
  p.addStaticSlope({ x: 0, y: 0, w: 2, h: 1, direction: 'up-right', surface: 'mud' });
  p.addStaticSlope({ x: 3, y: 0, w: 2, h: 1, direction: 'up-left', surface: 'stone' });

  const eUp = makeEntity(1.0, 0.5);
  p.register(eUp, { solid: true, dynamic: true, layer: PLAYER });
  const infoUp = p.getGroundInfo(eUp);
  const expectedUp = Math.atan2(1, 2) * (180 / Math.PI);

  const eDown = makeEntity(4.0, 0.5);
  p.register(eDown, { solid: true, dynamic: true, layer: PLAYER });
  const infoDown = p.getGroundInfo(eDown);

  check(
    'getGroundInfo returns signed slopeAngle',
    infoUp.grounded === true &&
      Math.abs(infoUp.slopeAngle - expectedUp) < 0.1 &&
      infoDown.grounded === true &&
      Math.abs(infoDown.slopeAngle + expectedUp) < 0.1
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
