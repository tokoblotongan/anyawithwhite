/**
 * Player entity coordinating input, PhysicsSystem collision, PlayerStates,
 * PlayerAnimator, CutoutRig, checkpoints, and stealth noise events.
 */
import { Config } from '../../core/Config.js';
import { Entity } from '../Entity.js';
import { CutoutRig } from './CutoutRig.js';
import { PlayerAnimator } from './PlayerAnimator.js';
import {
  PlayerState,
  applyLandingImpact,
  approachValue,
  computeHorizontalStep,
  computeNoise,
  deriveLocomotionState,
  isRecoveryLocked,
  resolvePosture,
  stepBoxState,
  stepClimbState,
  stepHangState,
} from './PlayerStates.js';

export class Player extends Entity {
  /**
   * @param {import('three').Scene} scene
   * @param {import('../../core/Input.js').Input} input
   * @param {import('../../systems/PhysicsSystem.js').PhysicsSystem} physics
   * @param {import('../../core/EventBus.js').EventBus} eventBus
   */
  constructor(scene, input, physics, eventBus) {
    super('anya');
    this.scene = scene;
    this.input = input;
    this.physics = physics;
    this.eventBus = eventBus;

    this.rig = new CutoutRig(Config.character.id);
    this.animator = new PlayerAnimator(this.rig);
    this.group = this.rig.root;
    scene.add(this.group);

    this._onConfigChanged = () => {
      this.rig.syncConfig();
    };
    this.eventBus.on('config:changed', this._onConfigChanged);

    this.activeCheckpoint = -1;
    this.respawning = false;
    this._groundY = Config.player.spawnY;

    this.reset();
  }

  reset() {
    this.activeCheckpoint = -1;
    this.physics.resetDynamic();
    this._placeAt(Config.player.spawnX, Config.player.spawnY);
    this.eventBus.emit('player:reset', { x: this.x, y: this.y, facing: this.facing });
  }

  respawnAtCheckpoint() {
    const cp =
      this.activeCheckpoint >= 0
        ? Config.arena.checkpoints[this.activeCheckpoint]
        : { x: Config.player.spawnX, y: Config.player.spawnY };

    for (const p of this.physics.planks) p.reset();
    this._placeAt(cp.x, cp.y);
    this.respawning = false;
    this.eventBus.emit('player:respawned', { x: this.x, y: this.y, facing: this.facing });
  }

  _placeAt(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = true;
    this.groundId = null;
    this._groundY = y;
    this.state = PlayerState.IDLE;
    this.height = Config.player.standingHeight;

    this._coyoteTimer = 0;
    this._jumpBufferTimer = 0;
    this._stateTimer = 0;
    this._runDuration = 0;
    this._pantLevel = 0;
    this._peakAirY = y;
    this._ledge = null;
    this._ledgeCooldown = 0;
    this._climbStart = { x, y };
    this._climbEnd = { x, y };
    this._climbProgress = 0;
    this._grabbingBox = false;
    this._elapsed = 0;
    this._noise = Config.player.noise.idle;
    this.group.position.set(this.x, this.y, 0);
  }

  fixedUpdate(dt) {
    if (this.respawning) return;

    this._elapsed += dt;
    const pCfg = Config.player;
    if (this._ledgeCooldown > 0) this._ledgeCooldown = Math.max(0, this._ledgeCooldown - dt);

    const axisX = this.input.getAxisX();
    const wantRun = this.input.isDown('run');
    const wantDown = this.input.isDown('down');
    const wantInteract = this.input.isDown('interact');

    if (this.input.justPressed('jump')) {
      this._jumpBufferTimer = pCfg.jumpBufferTime;
    } else if (this._jumpBufferTimer > 0) {
      this._jumpBufferTimer = Math.max(0, this._jumpBufferTimer - dt);
    }

    if (this.state === PlayerState.RUN && Math.abs(this.vx) > pCfg.walkSpeed * 1.15) {
      this._runDuration += dt;
      if (this._runDuration >= pCfg.pantRunThreshold) {
        this._pantLevel = Math.min(pCfg.pantMaxLevel, this._pantLevel + dt * 0.45);
      }
    } else {
      this._runDuration = Math.max(0, this._runDuration - dt * 1.5);
      this._pantLevel = Math.max(0, this._pantLevel - pCfg.pantDecayRate * dt);
    }

    if (this.state === PlayerState.CLIMB) {
      stepClimbState(this, dt);
      return this._finishStep();
    }
    if (this.state === PlayerState.HANG) {
      stepHangState(this, dt, axisX);
      return this._finishStep();
    }

    if (isRecoveryLocked(this.state)) {
      this._stateTimer -= dt;
      this.vx = approachValue(this.vx, 0, pCfg.groundDecel * 1.4, dt);
      if (this._stateTimer <= 0) this.state = PlayerState.IDLE;
    } else if (this._grabbingBox && stepBoxState(this, dt, axisX, wantInteract)) {
      return this._finishStep();
    }

    if (
      !this._grabbingBox &&
      wantInteract &&
      this.grounded &&
      !isRecoveryLocked(this.state) &&
      this.physics.canGrabBox(this.x, this.y, this.facing, pCfg.width)
    ) {
      this._grabbingBox = true;
      this.vx = 0;
      this.state = PlayerState.PUSH;
      this.height = pCfg.standingHeight;
      return this._finishStep();
    }

    const { posture, height } = resolvePosture(this.physics, this.x, this.y, this.grounded, wantDown, axisX);
    this.height = height;

    computeHorizontalStep(this, dt, axisX, posture, wantRun);
    this._stepJumpAndGravity(dt, posture, pCfg);

    const wasGrounded = this.grounded;
    const prevVy = this.vy;
    const res = this.physics.movePlayer(
      this.x, this.y, this.vx * dt, this.vy * dt, pCfg.width, this.height, wasGrounded, false
    );

    this.x = res.x;
    this.y = res.y;
    this.grounded = res.grounded;
    this.groundId = res.groundId;

    if (res.hitWall !== 0 && Math.sign(this.vx) === res.hitWall) this.vx = 0;
    if (res.hitCeiling && this.vy > 0) this.vy = 0;

    if (!wasGrounded && this.grounded) applyLandingImpact(this, prevVy);

    if (this.grounded && this.groundId?.startsWith('plank_')) {
      let mult = 1.0;
      if (posture === 'crawl' || posture === 'crouch') mult = Config.arena.plankCrawlMultiplier;
      else if (wantRun && Math.abs(this.vx) > pCfg.walkSpeed * 1.1) mult = Config.arena.plankRunMultiplier;
      this.physics.stressPlank(this.groundId, dt, mult);
    }

    if (!this.grounded && this.vy < 3.2 && this._ledgeCooldown <= 0) {
      const ledge = this.physics.findLedge(this.x, this.y, this.facing, pCfg.width);
      if (ledge && axisX !== -ledge.facing) {
        this._ledge = ledge;
        this.facing = ledge.facing;
        this.x = ledge.edgeX - ledge.facing * pCfg.ledgeHangOffsetX;
        this.y = ledge.ledgeY - pCfg.ledgeHangOffsetY;
        this.vx = 0;
        this.vy = 0;
        this.state = PlayerState.HANG;
        this.animator.triggerSquash(-1.2);
        return this._finishStep();
      }
    }

    this.state = deriveLocomotionState(this.state, this.grounded, posture, this.vx, this.vy, wantRun);
    this._updateCheckpointsAndPit();
    this._finishStep();
  }

  _stepJumpAndGravity(dt, posture, pCfg) {
    if (this.grounded) {
      this._coyoteTimer = pCfg.coyoteTime;
      this._peakAirY = this.y;
    } else if (this._coyoteTimer > 0) {
      this._coyoteTimer = Math.max(0, this._coyoteTimer - dt);
    }

    const canJump =
      this._coyoteTimer > 0 &&
      posture !== 'crawl' &&
      !isRecoveryLocked(this.state) &&
      this.physics.canOccupyHeight(this.x, this.y, pCfg.width, pCfg.standingHeight);

    if (this._jumpBufferTimer > 0 && canJump) {
      this.vy = pCfg.jumpVelocity;
      this.grounded = false;
      this._coyoteTimer = 0;
      this._jumpBufferTimer = 0;
      this.height = pCfg.standingHeight;
      this.state = PlayerState.JUMP;
      this._peakAirY = this.y;
      this.animator.triggerSquash(2.4);
    }

    if (this.input.justReleased('jump') && this.vy > 0) {
      this.vy *= pCfg.jumpCutMultiplier;
    }

    if (!this.grounded) {
      this.vy = Math.max(Config.physics.maxFallSpeed, this.vy + Config.physics.gravity * dt);
      if (this.y > this._peakAirY) this._peakAirY = this.y;
    } else {
      this.vy = Math.min(0, this.vy);
    }
  }

  _updateCheckpointsAndPit() {
    if (this.grounded) {
      Config.arena.checkpoints.forEach((cp, idx) => {
        if (idx > this.activeCheckpoint && this.x >= cp.x - 0.5 && Math.abs(this.y - cp.y) < 1.2) {
          this.activeCheckpoint = idx;
          this.eventBus.emit('player:checkpoint', { index: idx });
        }
      });
    }
    if (this.y < Config.arena.pitY) {
      this.respawning = true;
      this.eventBus.emit('player:fell');
    }
  }

  _finishStep() {
    this._groundY = this.grounded
      ? this.y
      : this.physics.getGroundHeightBelow(this.x, this.y, Config.player.width);
    this._noise = computeNoise(this.state);
    this.eventBus.emit('player:moved', {
      x: this.x, y: this.y, vx: this.vx, vy: this.vy,
      facing: this.facing, state: this.state, grounded: this.grounded, noise: this._noise,
    });
  }

  sync(dt) {
    this.group.position.set(this.x, this.y, 0);
    this.animator.update(dt, {
      state: this.state, x: this.x, y: this.y, groundY: this._groundY,
      vx: this.vx, vy: this.vy, facing: this.facing, pant: this._pantLevel,
      time: this._elapsed, climbProgress: this._climbProgress,
    });
  }

  dispose() {
    this.eventBus.off('config:changed', this._onConfigChanged);
    this.rig.dispose();
    super.dispose();
  }
}
