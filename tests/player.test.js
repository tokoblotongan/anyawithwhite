// Plain Node, no dependencies beyond core/systems. Run: node tests/player.test.js
import { EventBus } from '../src/core/EventBus.js';
import { Config } from '../src/core/Config.js';
import { PhysicsSystem, WORLD, PROP } from '../src/systems/PhysicsSystem.js';
import { Player } from '../src/entities/player/Player.js';
import { PlayerState } from '../src/entities/player/PlayerStates.js';

let passed = 0;
let failed = 0;
function check(name, cond) {
  if (cond) {
    passed++;
    console.log(`PASS ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}`);
  }
}

function makeHarness({
  x = 0,
  y = 0,
  floor = { x: -20, y: -1, w: 40, h: 1, surface: 'stone' },
  rig = null,
  animator = null,
} = {}) {
  const events = new EventBus();
  const physics = new PhysicsSystem();
  physics.init({});
  if (floor) physics.addStaticBox(floor);

  const inputState = {
    moveX: 0,
    run: false,
    crouch: false,
    climb: false,
    jump: { pressed: false, held: false, released: false },
    interact: { pressed: false, held: false },
  };

  const game = {
    config: Config,
    events,
    physics,
    rig,
    animator,
    time: { dt: Config.physics.fixedStep },
    input: {
      get state() {
        return inputState;
      },
    },
  };

  const player = new Player({ x, y });
  player.init(game);

  const step = (dt = Config.physics.fixedStep, frames = 1) => {
    for (let i = 0; i < frames; i++) {
      player.update(dt);
      // Clear single-frame edge flags if caller forgot
      inputState.jump.pressed = false;
      inputState.jump.released = false;
      inputState.interact.pressed = false;
    }
  };

  return { events, physics, inputState, game, player, step };
}

// 1. IDLE -> WALK -> RUN acceleration (no instant speed jump)
{
  const h = makeHarness();
  h.inputState.moveX = 1;
  h.step(1 / 60, 2); // frame 1: IDLE -> WALK, frame 2: WalkState accelerates
  const v1 = h.player.velocity.x;
  const walkStateAfter = h.player.state;
  h.step(1 / 60, 30);
  const walkSpeed = h.player.velocity.x;

  h.inputState.run = true;
  h.step(1 / 60, 2); // frame 1: WALK -> RUN, frame 2: RunState accelerates
  const runFirstFrame = h.player.velocity.x;
  h.step(1 / 60, 40);
  const runSpeed = h.player.velocity.x;

  check(
    '1. IDLE -> WALK -> RUN accelerates without instant speed jump',
    walkStateAfter === PlayerState.WALK &&
      v1 > 0 &&
      v1 < Config.player.walkSpeed &&
      Math.abs(walkSpeed - Config.player.walkSpeed) < 0.05 &&
      h.player.state === PlayerState.RUN &&
      runFirstFrame < Config.player.runSpeed &&
      Math.abs(runSpeed - Config.player.runSpeed) < 0.05
  );
}

// 2. Variable jump height: held vs early release
{
  const hFull = makeHarness();
  hFull.inputState.jump = { pressed: true, held: true, released: false };
  let peakFull = 0;
  for (let i = 0; i < 60; i++) {
    hFull.step(1 / 60, 1);
    if (hFull.player.position.y > peakFull) peakFull = hFull.player.position.y;
  }

  const hShort = makeHarness();
  hShort.inputState.jump = { pressed: true, held: true, released: false };
  hShort.step(1 / 60, 3);
  hShort.inputState.jump = { pressed: false, held: false, released: true };
  let peakShort = 0;
  for (let i = 0; i < 60; i++) {
    hShort.step(1 / 60, 1);
    if (hShort.player.position.y > peakShort) peakShort = hShort.player.position.y;
  }

  check(
    '2. Variable jump height (held higher than early release)',
    peakFull > peakShort + 0.5
  );
}

// 3. Coyote time: 0.08 s succeeds, 0.2 s fails
{
  const ledgeFloor = { x: -5, y: -1, w: 5, h: 1, surface: 'stone' };
  const hOk = makeHarness({ x: -0.1, y: 0, floor: ledgeFloor });
  hOk.step(1 / 60, 1); // grounded frame: charges coyoteTimer
  hOk.player.position.x = 0.3; // step past ledge x = 0
  hOk.step(0.02, 4); // 0.08s airborne (< coyoteTime 0.13)
  const wasFallingOk = hOk.player.state === PlayerState.FALL;
  hOk.inputState.jump = { pressed: true, held: true, released: false };
  hOk.step(1 / 60, 1);
  const jumpedInTime = hOk.player.state === PlayerState.JUMP;

  const hLate = makeHarness({ x: -0.1, y: 0, floor: ledgeFloor });
  hLate.step(1 / 60, 1);
  hLate.player.position.x = 0.3;
  hLate.step(0.05, 4); // 0.20s airborne (> coyoteTime 0.13)
  hLate.inputState.jump = { pressed: true, held: true, released: false };
  hLate.step(1 / 60, 1);
  const jumpedTooLate = hLate.player.state === PlayerState.JUMP;

  check(
    '3. Coyote time (0.08s succeeds, 0.2s fails)',
    wasFallingOk && jumpedInTime && !jumpedTooLate
  );
}

// 4. Jump buffer: pressed 0.1 s before landing triggers jump on landing
{
  const h = makeHarness({ x: 0, y: 0.5 });
  h.player.setState(PlayerState.FALL, true);
  h.player.velocity.y = -4.0;
  // ~0.125s to fall 0.5m at ~4-5 m/s; press jump at 0.1s before impact
  h.inputState.jump = { pressed: true, held: true, released: false };
  let jumpedOnLanding = false;
  for (let i = 0; i < 20; i++) {
    h.step(1 / 60, 1);
    if (h.player.state === PlayerState.JUMP) {
      jumpedOnLanding = true;
      break;
    }
  }
  check('4. Jump buffer triggers jump on landing', jumpedOnLanding);
}

// 5. Blocked headroom keeps player in CROUCH/CRAWL
{
  const h = makeHarness();
  h.physics.addStaticBox({ x: -2, y: 1.0, w: 4, h: 1.0 }); // ceiling at y = 1.0 (< standHeight 1.38)
  h.inputState.crouch = true;
  h.step(1 / 60, 2);
  const crouched = h.player.state === PlayerState.CROUCH;

  h.inputState.crouch = false; // release crouch under low ceiling
  h.step(1 / 60, 3);
  const stillLowIdle = h.player.state === PlayerState.CROUCH;

  h.inputState.moveX = 1;
  h.step(1 / 60, 3);
  const crawlsUnderCeiling = h.player.state === PlayerState.CRAWL;

  check(
    '5. Blocked headroom keeps player in CROUCH/CRAWL',
    crouched && stillLowIdle && crawlsUnderCeiling
  );
}

// 6. High fall emits player:landed (with fallHeight + stumble) and very high fall emits player:died ('fall')
{
  const hStumble = makeHarness({ x: 0, y: 6.0 }); // > stumbleFallHeight (4.8), < deathFallHeight (8.5)
  let landedPayload = null;
  hStumble.events.on('player:landed', (p) => { landedPayload = p; });
  hStumble.player.setState(PlayerState.FALL, true);
  let sawStumblePose = false;
  for (let i = 0; i < 120; i++) {
    hStumble.step(1 / 60, 1);
    if (hStumble.player.state === PlayerState.LAND && hStumble.player.currentState?.animationPose === 'stumble') {
      sawStumblePose = true;
      break;
    }
  }

  const hDeath = makeHarness({ x: 0, y: 10.0 }); // > deathFallHeight (8.5)
  let diedPayload = null;
  hDeath.events.on('player:died', (p) => { diedPayload = p; });
  hDeath.player.setState(PlayerState.FALL, true);
  for (let i = 0; i < 120; i++) {
    hDeath.step(1 / 60, 1);
    if (diedPayload) break;
  }

  check(
    '6. High fall stumbles and very high fall kills with cause fall',
    landedPayload &&
      landedPayload.fallHeight >= Config.player.stumbleFallHeight &&
      sawStumblePose &&
      diedPayload &&
      diedPayload.cause === 'fall' &&
      hDeath.player.state === PlayerState.DEAD
  );
}

// 7. player:stateChanged emitted once per transition with { from, to }
{
  const h = makeHarness();
  const changes = [];
  h.events.on('player:stateChanged', (p) => changes.push(p));
  h.inputState.moveX = 1;
  h.step(1 / 60, 1); // IDLE -> WALK
  h.inputState.run = true;
  h.step(1 / 60, 1); // WALK -> RUN
  h.step(1 / 60, 5); // stay RUN (no duplicate event)

  check(
    '7. player:stateChanged emitted once per transition',
    changes.length === 2 &&
      changes[0].from === PlayerState.IDLE &&
      changes[0].to === PlayerState.WALK &&
      changes[1].from === PlayerState.WALK &&
      changes[1].to === PlayerState.RUN
  );
}

// 8. Noise: none when idle, RUN > WALK
{
  const h = makeHarness();
  const idleNoise = [];
  const walkNoise = [];
  const runNoise = [];

  const offIdle = h.events.on('player:noise', (p) => idleNoise.push(p.level));
  h.step(1 / 60, 20);
  offIdle();

  h.inputState.moveX = 1;
  const offWalk = h.events.on('player:noise', (p) => walkNoise.push(p.level));
  h.step(1 / 60, 20);
  offWalk();

  h.inputState.run = true;
  const offRun = h.events.on('player:noise', (p) => runNoise.push(p.level));
  h.step(1 / 60, 20);
  offRun();

  check(
    '8. Noise: none when idle, RUN > WALK',
    idleNoise.length === 0 &&
      walkNoise.length > 0 &&
      runNoise.length > 0 &&
      Math.max(...runNoise) > Math.max(...walkNoise)
  );
}

// 9. kill('caught') called twice emits player:died only once
{
  const h = makeHarness();
  const deaths = [];
  h.events.on('player:died', (p) => deaths.push(p));
  h.player.kill('caught');
  h.player.kill('caught');

  check(
    '9. kill("caught") twice emits player:died once',
    deaths.length === 1 && deaths[0].cause === 'caught' && h.player.state === PlayerState.DEAD
  );
}

// 10. Player works headless without rig and animator
{
  const h = makeHarness({ rig: null, animator: null });
  h.inputState.moveX = 1;
  h.step(1 / 60, 5);
  h.inputState.jump = { pressed: true, held: true, released: false };
  h.step(1 / 60, 10);
  h.player.render(0.5);

  check(
    '10. Headless mode without rig and animator works cleanly',
    h.player.position.x > 0 && h.player.position.y > 0
  );
}

// 11. HANG then CLIMB ends in IDLE on top of ledge
{
  const h = makeHarness({ x: 0.4, y: 0.4 });
  h.physics.addStaticBox({
    x: 0.8,
    y: 0,
    w: 2.0,
    h: 1.4,
    surface: 'stone',
    ledgeLeft: true,
    ledgeRight: true,
  });
  h.player.setState(PlayerState.JUMP, true);
  h.player.velocity.set(1.5, 1.0);
  h.inputState.climb = true;
  h.step(1 / 60, 10);
  const enteredHang = h.player.state === PlayerState.HANG;

  h.inputState.jump = { pressed: true, held: true, released: false };
  h.step(1 / 60, 1);
  const enteredClimb = h.player.state === PlayerState.CLIMB;

  for (let i = 0; i < 60; i++) {
    h.step(1 / 60, 1);
    if (h.player.state === PlayerState.IDLE) break;
  }

  check(
    '11. HANG then CLIMB ends in IDLE on top of ledge',
    enteredHang &&
      enteredClimb &&
      h.player.state === PlayerState.IDLE &&
      Math.abs(h.player.position.y - 1.4) < 0.05 &&
      h.player.position.x > 0.8
  );
}

// 12. PUSH and PULL move box and block against wall
{
  const h = makeHarness({ x: 0, y: 0 });
  h.physics.addStaticBox({ x: 2.0, y: 0, w: 1.0, h: 2.0 }); // right wall at x = 2.0
  h.physics.addStaticBox({ x: -2.0, y: 0, w: 1.0, h: 2.0 }); // left wall at x = -1.0

  const box = {
    type: 'box',
    position: { x: 0.8, y: 0, z: 0 },
    bounds: { halfWidth: 0.46, halfHeight: 0.46, offsetY: 0.46 },
    velocity: { x: 0, y: 0 },
  };
  h.physics.register(box, { solid: true, dynamic: false, layer: PROP, collidesWith: WORLD });

  // Push right toward wall
  const startBoxX = box.position.x;
  h.inputState.interact.held = true;
  h.inputState.moveX = 1;
  h.step(1 / 60, 1);
  const enteredPush = h.player.state === PlayerState.PUSH;
  h.step(1 / 60, 90);
  const pushedX = box.position.x;
  const blockedRight = pushedX > startBoxX && pushedX + box.bounds.halfWidth <= 2.01;

  // Pull left toward left wall
  h.inputState.moveX = -1;
  h.player.setState(PlayerState.IDLE, true);
  h.step(1 / 60, 1);
  const enteredPull = h.player.state === PlayerState.PULL;
  h.step(1 / 60, 120);
  const pulledX = box.position.x;
  const blockedLeft = pulledX < pushedX && h.player.position.x - h.player.bounds.halfWidth >= -1.01;

  check(
    '12. PUSH and PULL move box and block against wall',
    enteredPush && enteredPull && blockedRight && blockedLeft
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
