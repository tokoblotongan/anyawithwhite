/**
 * Player locomotion state constants, posture resolution,
 * velocity/climb/hang/box/landing state transitions, and stealth noise lookup.
 */
import * as THREE from 'three';
import { Config } from '../../core/Config.js';

export const PlayerState = Object.freeze({
  IDLE: 'idle',
  WALK: 'walk',
  RUN: 'run',
  SKID: 'skid',
  CROUCH: 'crouch',
  CRAWL: 'crawl',
  JUMP: 'jump',
  FALL: 'fall',
  LAND_LIGHT: 'landLight',
  LAND_HEAVY: 'landHeavy',
  STUMBLE: 'stumble',
  HANG: 'hang',
  CLIMB: 'climb',
  PUSH: 'push',
  PULL: 'pull',
});

export function isRecoveryLocked(state) {
  return (
    state === PlayerState.LAND_HEAVY ||
    state === PlayerState.STUMBLE ||
    state === PlayerState.LAND_LIGHT
  );
}

export function approachValue(current, target, rate, dt) {
  const delta = rate * dt;
  if (Math.abs(target - current) <= delta) return target;
  return current + Math.sign(target - current) * delta;
}

export function resolvePosture(physics, x, y, grounded, wantDown, axisX) {
  const pCfg = Config.player;
  if (!grounded) return { posture: 'stand', height: pCfg.standingHeight };

  let posture = 'stand';
  if (wantDown) {
    const canCrouch = physics.canOccupyHeight(x, y, pCfg.width, pCfg.crouchHeight);
    posture = Math.abs(axisX) > 0 || !canCrouch ? 'crawl' : 'crouch';
  } else if (physics.canOccupyHeight(x, y, pCfg.width, pCfg.standingHeight)) {
    posture = 'stand';
  } else if (physics.canOccupyHeight(x, y, pCfg.width, pCfg.crouchHeight)) {
    posture = 'crouch';
  } else {
    posture = 'crawl';
  }

  const height =
    posture === 'crawl'
      ? pCfg.crawlHeight
      : posture === 'crouch'
        ? pCfg.crouchHeight
        : pCfg.standingHeight;

  return { posture, height };
}

export function stepClimbState(player, dt) {
  const pCfg = Config.player;
  player._stateTimer += dt;
  const t = Math.min(1, player._stateTimer / pCfg.climbDuration);
  player._climbProgress = t;
  const vertEase = 1 - Math.pow(1 - Math.min(1, t * 1.25), 2);
  const hT = Math.max(0, (t - 0.35) / 0.65);
  player.x = THREE.MathUtils.lerp(player._climbStart.x, player._climbEnd.x, hT * hT * (3 - 2 * hT));
  player.y = THREE.MathUtils.lerp(player._climbStart.y, player._climbEnd.y, vertEase);
  player.vx = 0;
  player.vy = 0;

  if (t >= 1) {
    player.x = player._climbEnd.x;
    player.y = player._climbEnd.y;
    player.grounded = true;
    player.state = PlayerState.IDLE;
    player._ledge = null;
    player._ledgeCooldown = pCfg.climbLedgeCooldown;
    player._peakAirY = player.y;
  }
}

export function stepHangState(player, dt, axisX) {
  const pCfg = Config.player;
  player.vx = 0;
  player.vy = 0;
  player.grounded = false;

  if (player._ledge?.id?.startsWith('plank_')) {
    player.physics.stressPlank(player._ledge.id, dt, Config.arena.plankHangMultiplier);
    const plank = player.physics.planks.find((p) => p.id === player._ledge.id);
    if (!plank || plank.state !== 'intact') {
      player.state = PlayerState.FALL;
      player._ledge = null;
      player._ledgeCooldown = pCfg.climbLedgeCooldown;
      player._peakAirY = player.y;
      return;
    }
  }

  if (player.input.isDown('up') || player.input.justPressed('jump')) {
    player.state = PlayerState.CLIMB;
    player._stateTimer = 0;
    player._climbProgress = 0;
    player._climbStart = { x: player.x, y: player.y };
    player._climbEnd = {
      x: player._ledge.edgeX + player._ledge.facing * pCfg.climbStepIn,
      y: player._ledge.ledgeY,
    };
    player.animator.triggerSquash(1.2);
  } else if (player.input.justPressed('down') || axisX === -player._ledge.facing) {
    player.state = PlayerState.FALL;
    player._ledge = null;
    player._ledgeCooldown = pCfg.climbLedgeCooldown;
    player._peakAirY = player.y;
  }
}

export function stepBoxState(player, dt, axisX, wantInteract) {
  const pCfg = Config.player;
  const box = player.physics.box;
  if (!wantInteract || !player.grounded || !box) {
    player._grabbingBox = false;
    return false;
  }

  let targetVx = 0;
  if (axisX === player.facing) {
    targetVx = axisX * pCfg.pushSpeed;
    player.state = PlayerState.PUSH;
  } else if (axisX === -player.facing) {
    targetVx = axisX * pCfg.pullSpeed;
    player.state = PlayerState.PULL;
  } else {
    player.state = PlayerState.PUSH;
  }

  player.vx = approachValue(player.vx, targetVx, pCfg.walkAccel, dt);
  const movedBox = player.physics.moveBoxHorizontal(player.vx * dt);
  const desiredPlayerX =
    box.x - player.facing * (pCfg.width * 0.5 + box.size * 0.5 + pCfg.boxAttachmentGap);
  const res = player.physics.movePlayer(
    player.x, player.y, desiredPlayerX - player.x, 0, pCfg.width, pCfg.standingHeight, true, true
  );
  player.x = res.x;
  if (Math.abs(res.x - desiredPlayerX) > 0.01 && Math.abs(movedBox) > 0) {
    box.x -= desiredPlayerX - res.x;
  }
  player.height = pCfg.standingHeight;
  return true;
}

export function computeHorizontalStep(player, dt, axisX, posture, wantRun) {
  const pCfg = Config.player;
  if (player.state === PlayerState.LAND_HEAVY || player.state === PlayerState.STUMBLE) return;

  if (player.state === PlayerState.SKID) {
    player._stateTimer -= dt;
    player.vx = approachValue(player.vx, 0, pCfg.skidDecel, dt);
    if (player._stateTimer <= 0 || Math.abs(player.vx) < 0.35) {
      player.state = PlayerState.IDLE;
      if (axisX !== 0) player.facing = axisX;
    }
    return;
  }

  if (
    player.grounded &&
    posture === 'stand' &&
    axisX !== 0 &&
    Math.sign(axisX) !== Math.sign(player.vx) &&
    Math.abs(player.vx) >= pCfg.skidTriggerSpeed
  ) {
    player.state = PlayerState.SKID;
    player._stateTimer = pCfg.skidDuration;
    player.facing = axisX;
    player.animator.triggerSquash(-1.4);
    return;
  }

  let maxSpeed = pCfg.walkSpeed;
  let accel = pCfg.walkAccel;
  if (!player.grounded) {
    maxSpeed = wantRun ? pCfg.runSpeed : pCfg.walkSpeed;
    accel = axisX !== 0 ? pCfg.airAccel : pCfg.airDecel;
  } else if (posture === 'crawl') {
    maxSpeed = pCfg.crawlSpeed;
    accel = pCfg.crawlAccel;
  } else if (posture === 'crouch') {
    maxSpeed = pCfg.crouchSpeed;
    accel = pCfg.crouchAccel;
  } else if (wantRun) {
    maxSpeed = pCfg.runSpeed;
    accel = pCfg.runAccel;
  }

  if (axisX !== 0) {
    player.facing = axisX;
    player.vx = approachValue(player.vx, axisX * maxSpeed, accel, dt);
  } else {
    player.vx = approachValue(player.vx, 0, player.grounded ? pCfg.groundDecel : pCfg.airDecel, dt);
  }
}

export function applyLandingImpact(player, prevVy) {
  const pCfg = Config.player;
  player.vy = 0;
  const fallHeight = Math.max(0, player._peakAirY - player.y);
  if (fallHeight >= pCfg.stumbleFallHeight) {
    player.state = PlayerState.STUMBLE;
    player._stateTimer = pCfg.stumbleDuration;
    player.animator.triggerSquash(-4.2);
  } else if (fallHeight >= pCfg.landHeavyHeight) {
    player.state = PlayerState.LAND_HEAVY;
    player._stateTimer = pCfg.landHeavyDuration;
    player.animator.triggerSquash(-3.2);
  } else if (fallHeight >= pCfg.landLightHeight || prevVy < -6.5) {
    player.state = PlayerState.LAND_LIGHT;
    player._stateTimer = pCfg.landLightDuration;
    player.animator.triggerSquash(-1.8);
  }
}

export function deriveLocomotionState(currentState, grounded, posture, vx, vy, wantRun) {
  if (isRecoveryLocked(currentState) || currentState === PlayerState.SKID) return currentState;
  if (!grounded) return vy > 0.5 ? PlayerState.JUMP : PlayerState.FALL;
  if (posture === 'crawl') return PlayerState.CRAWL;
  if (posture === 'crouch') return PlayerState.CROUCH;
  if (Math.abs(vx) > 0.18) {
    return wantRun && Math.abs(vx) > Config.player.walkSpeed * 1.08 ? PlayerState.RUN : PlayerState.WALK;
  }
  return PlayerState.IDLE;
}

export function computeNoise(state) {
  return Config.player.noise[state] ?? Config.player.noise.idle;
}
