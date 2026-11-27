/**
 * Player movement controller and state machine for Anya:
 * walk, run, skid, crouch, crawl, variable jump (coyote + buffer),
 * landing recovery (light/heavy/stumble), ledge hang/climb, box grab/push/pull,
 * checkpoints, and stealth noise computation.
 */
import * as THREE from 'three';
import { Config } from '../core/Config.js';
import { AnyaModel } from './AnyaModel.js';

export class Player {
  /**
   * @param {THREE.Scene} scene
   * @param {import('../core/Input.js').Input} input
   * @param {import('../physics/PhysicsWorld.js').PhysicsWorld} physics
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(scene, input, physics, eventBus) {
    this.scene = scene;
    this.input = input;
    this.physics = physics;
    this.eventBus = eventBus;

    this.model = new AnyaModel();
    scene.add(this.model.root);

    this.activeCheckpoint = 0;
    this.respawning = false;

    this.reset();
  }

  reset() {
    this.activeCheckpoint = 0;
    this.physics.resetDynamic();
    this._placeAt(Config.player.spawnX, Config.player.spawnY);
    this.eventBus.emit('player:reset', {
      x: this.x,
      y: this.y,
      facing: this.facing,
    });
  }

  respawnAtCheckpoint() {
    const cp = Config.arena.checkpoints[this.activeCheckpoint] || {
      x: Config.player.spawnX,
      y: Config.player.spawnY,
    };
    // Reset fragile planks so bridge attempts remain fair
    for (const p of this.physics.planks) {
      p.state = 'intact';
      p.timer = 0;
      p.yOffset = 0;
      p.vy = 0;
      p.rotZ = 0;
    }
    this._placeAt(cp.x, cp.y);
    this.respawning = false;
    this.eventBus.emit('player:respawned', {
      x: this.x,
      y: this.y,
      facing: this.facing,
    });
  }

  _placeAt(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = true;
    this.groundId = null;
    this.state = 'idle';
    this.height = Config.player.standingHeight;

    this._coyoteTimer = 0;
    this._jumpBufferTimer = 0;
    this._stateTimer = 0;
    this._skidDir = 0;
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

    this.model.root.position.set(this.x, this.y, 0);
  }

  /**
   * Fixed-timestep physics update (dt = 1 / fixedHz).
   * @param {number} dt
   */
  fixedUpdate(dt) {
    if (this.respawning) return;

    this._elapsed += dt;
    const pCfg = Config.player;

    if (this._ledgeCooldown > 0) {
      this._ledgeCooldown = Math.max(0, this._ledgeCooldown - dt);
    }

    const axisX = this.input.getAxisX();
    const wantRun = this.input.isDown('run');
    const wantDown = this.input.isDown('down');
    const wantInteract = this.input.isDown('interact');

    if (this.input.justPressed('jump')) {
      this._jumpBufferTimer = pCfg.jumpBufferTime;
    } else if (this._jumpBufferTimer > 0) {
      this._jumpBufferTimer = Math.max(0, this._jumpBufferTimer - dt);
    }

    // Track panting from sustained sprinting
    if (this.state === 'run' && Math.abs(this.vx) > pCfg.walkSpeed * 1.15) {
      this._runDuration += dt;
      if (this._runDuration >= pCfg.pantRunThreshold) {
        this._pantLevel = Math.min(
          pCfg.pantMaxLevel,
          this._pantLevel + dt * 0.45
        );
      }
    } else {
      this._runDuration = Math.max(0, this._runDuration - dt * 1.5);
      this._pantLevel = Math.max(
        0,
        this._pantLevel - pCfg.pantDecayRate * dt
      );
    }

    // --- State: CLIMB ---
    if (this.state === 'climb') {
      this._stateTimer += dt;
      const t = Math.min(1, this._stateTimer / pCfg.climbDuration);
      this._climbProgress = t;
      // Smooth ease-out curve with slightly faster vertical lift first
      const vertEase = 1 - Math.pow(1 - Math.min(1, t * 1.25), 2);
      const horizEase = Math.max(0, (t - 0.35) / 0.65);
      this.x = THREE.MathUtils.lerp(
        this._climbStart.x,
        this._climbEnd.x,
        horizEase * horizEase * (3 - 2 * horizEase)
      );
      this.y = THREE.MathUtils.lerp(this._climbStart.y, this._climbEnd.y, vertEase);
      this.vx = 0;
      this.vy = 0;

      if (t >= 1) {
        this.x = this._climbEnd.x;
        this.y = this._climbEnd.y;
        this.grounded = true;
        this.state = 'idle';
        this._ledge = null;
        this._ledgeCooldown = pCfg.climbLedgeCooldown;
        this._peakAirY = this.y;
      }
      this._updateNoise();
      this._emitMove();
      return;
    }

    // --- State: HANG ---
    if (this.state === 'hang') {
      this.vx = 0;
      this.vy = 0;
      this.grounded = false;

      // Stress fragile plank if hanging on one
      if (this._ledge?.id?.startsWith('plank_')) {
        this.physics.stressPlank(
          this._ledge.id,
          dt,
          Config.arena.plankHangMultiplier
        );
        const plank = this.physics.planks.find((p) => p.id === this._ledge.id);
        if (!plank || plank.state !== 'intact') {
          this.state = 'fall';
          this._ledge = null;
          this._ledgeCooldown = pCfg.climbLedgeCooldown;
          this._peakAirY = this.y;
          this._updateNoise();
          this._emitMove();
          return;
        }
      }

      if (
        this.input.isDown('up') ||
        this.input.justPressed('jump')
      ) {
        this.state = 'climb';
        this._stateTimer = 0;
        this._climbProgress = 0;
        this._climbStart = { x: this.x, y: this.y };
        this._climbEnd = {
          x: this._ledge.edgeX + this._ledge.facing * pCfg.climbStepIn,
          y: this._ledge.ledgeY,
        };
        this.model.triggerSquash(1.2);
      } else if (this.input.justPressed('down') || axisX === -this._ledge.facing) {
        this.state = 'fall';
        this._ledge = null;
        this._ledgeCooldown = pCfg.climbLedgeCooldown;
        this._peakAirY = this.y;
      }

      this._updateNoise();
      this._emitMove();
      return;
    }

    // --- State: LANDING / STUMBLE LOCK ---
    if (
      this.state === 'landHeavy' ||
      this.state === 'stumble' ||
      this.state === 'landLight'
    ) {
      this._stateTimer -= dt;
      this.vx = this._approach(this.vx, 0, pCfg.groundDecel * 1.4, dt);
      if (this._stateTimer <= 0) {
        this.state = 'idle';
      }
    } else if (this._grabbingBox) {
      // --- Box Push / Pull ---
      if (!wantInteract || !this.grounded) {
        this._grabbingBox = false;
      } else {
        const box = this.physics.box;
        if (!box) {
          this._grabbingBox = false;
        } else {
          let targetVx = 0;
          if (axisX === this.facing) {
            targetVx = axisX * pCfg.pushSpeed;
            this.state = 'push';
          } else if (axisX === -this.facing) {
            targetVx = axisX * pCfg.pullSpeed;
            this.state = 'pull';
          } else {
            this.state = 'push';
          }

          this.vx = this._approach(this.vx, targetVx, pCfg.walkAccel, dt);
          const movedBox = this.physics.moveBoxHorizontal(this.vx * dt);

          // Also ensure player does not pull box into an obstacle behind player
          const desiredPlayerX =
            box.x -
            this.facing *
              (pCfg.width * 0.5 + box.size * 0.5 + pCfg.boxAttachmentGap);
          const stepDx = desiredPlayerX - this.x;
          const res = this.physics.movePlayer(
            this.x,
            this.y,
            stepDx,
            0,
            pCfg.width,
            pCfg.standingHeight,
            true,
            true
          );
          this.x = res.x;
          // If player was blocked from backing up while pulling, revert box movement
          if (Math.abs(res.x - desiredPlayerX) > 0.01 && Math.abs(movedBox) > 0) {
            box.x -= desiredPlayerX - res.x;
          }

          this.height = pCfg.standingHeight;
          this._updateNoise();
          this._emitMove();
          return;
        }
      }
    }

    // Try starting box grab
    if (
      !this._grabbingBox &&
      wantInteract &&
      this.grounded &&
      this.state !== 'stumble' &&
      this.state !== 'landHeavy'
    ) {
      if (this.physics.canGrabBox(this.x, this.y, this.facing, pCfg.width)) {
        this._grabbingBox = true;
        this.vx = 0;
        this.state = 'push';
        this.height = pCfg.standingHeight;
        this._updateNoise();
        this._emitMove();
        return;
      }
    }

    // --- Posture Height (Stand / Crouch / Crawl) ---
    let posture = 'stand';
    if (this.grounded) {
      if (wantDown) {
        if (
          Math.abs(axisX) > 0 ||
          !this.physics.canOccupyHeight(this.x, this.y, pCfg.width, pCfg.crouchHeight)
        ) {
          posture = 'crawl';
        } else {
          posture = 'crouch';
        }
      } else {
        if (this.physics.canOccupyHeight(this.x, this.y, pCfg.width, pCfg.standingHeight)) {
          posture = 'stand';
        } else if (this.physics.canOccupyHeight(this.x, this.y, pCfg.width, pCfg.crouchHeight)) {
          posture = 'crouch';
        } else {
          posture = 'crawl';
        }
      }
    } else {
      posture = 'stand';
    }

    this.height =
      posture === 'crawl'
        ? pCfg.crawlHeight
        : posture === 'crouch'
          ? pCfg.crouchHeight
          : pCfg.standingHeight;

    // --- Horizontal Acceleration & Skid ---
    if (
      this.state !== 'landHeavy' &&
      this.state !== 'stumble'
    ) {
      if (this.state === 'skid') {
        this._stateTimer -= dt;
        this.vx = this._approach(this.vx, 0, pCfg.skidDecel, dt);
        if (this._stateTimer <= 0 || Math.abs(this.vx) < 0.35) {
          this.state = 'idle';
          if (axisX !== 0) this.facing = axisX;
        }
      } else {
        // Trigger skid when reversing quickly from a sprint on ground
        if (
          this.grounded &&
          posture === 'stand' &&
          axisX !== 0 &&
          Math.sign(axisX) !== Math.sign(this.vx) &&
          Math.abs(this.vx) >= pCfg.skidTriggerSpeed
        ) {
          this.state = 'skid';
          this._stateTimer = pCfg.skidDuration;
          this._skidDir = axisX;
          this.facing = axisX;
          this.model.triggerSquash(-1.4);
        } else {
          let maxSpeed = pCfg.walkSpeed;
          let accel = pCfg.walkAccel;

          if (!this.grounded) {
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
            this.facing = axisX;
            this.vx = this._approach(this.vx, axisX * maxSpeed, accel, dt);
          } else {
            const decel = this.grounded ? pCfg.groundDecel : pCfg.airDecel;
            this.vx = this._approach(this.vx, 0, decel, dt);
          }
        }
      }
    }

    // --- Coyote Time & Jump ---
    if (this.grounded) {
      this._coyoteTimer = pCfg.coyoteTime;
      this._peakAirY = this.y;
    } else if (this._coyoteTimer > 0) {
      this._coyoteTimer = Math.max(0, this._coyoteTimer - dt);
    }

    const canJumpFromGround =
      this._coyoteTimer > 0 &&
      posture !== 'crawl' &&
      this.state !== 'stumble' &&
      this.state !== 'landHeavy' &&
      this.physics.canOccupyHeight(this.x, this.y, pCfg.width, pCfg.standingHeight);

    if (this._jumpBufferTimer > 0 && canJumpFromGround) {
      this.vy = pCfg.jumpVelocity;
      this.grounded = false;
      this._coyoteTimer = 0;
      this._jumpBufferTimer = 0;
      this.height = pCfg.standingHeight;
      this.state = 'jump';
      this._peakAirY = this.y;
      this.model.triggerSquash(2.4);
    }

    // Variable jump height cut when releasing jump early while ascending
    if (this.input.justReleased('jump') && this.vy > 0) {
      this.vy *= pCfg.jumpCutMultiplier;
    }

    // --- Gravity ---
    if (!this.grounded) {
      this.vy = Math.max(
        Config.physics.maxFallSpeed,
        this.vy + Config.physics.gravity * dt
      );
      if (this.y > this._peakAirY) {
        this._peakAirY = this.y;
      }
    } else {
      this.vy = Math.min(0, this.vy);
    }

    // --- Integrate & Resolve Physics ---
    const wasGrounded = this.grounded;
    const prevVy = this.vy;
    const res = this.physics.movePlayer(
      this.x,
      this.y,
      this.vx * dt,
      this.vy * dt,
      pCfg.width,
      this.height,
      wasGrounded,
      false
    );

    this.x = res.x;
    this.y = res.y;
    this.grounded = res.grounded;
    this.groundId = res.groundId;

    if (res.hitWall !== 0 && Math.sign(this.vx) === res.hitWall) {
      this.vx = 0;
    }
    if (res.hitCeiling && this.vy > 0) {
      this.vy = 0;
    }

    // Check landing transition
    if (!wasGrounded && this.grounded) {
      this.vy = 0;
      const fallHeight = Math.max(0, this._peakAirY - this.y);
      if (fallHeight >= pCfg.stumbleFallHeight) {
        this.state = 'stumble';
        this._stateTimer = pCfg.stumbleDuration;
        this.model.triggerSquash(-4.2);
      } else if (fallHeight >= pCfg.landHeavyHeight) {
        this.state = 'landHeavy';
        this._stateTimer = pCfg.landHeavyDuration;
        this.model.triggerSquash(-3.2);
      } else if (fallHeight >= pCfg.landLightHeight || prevVy < -6.5) {
        this.state = 'landLight';
        this._stateTimer = pCfg.landLightDuration;
        this.model.triggerSquash(-1.8);
      }
    }

    // Check fragile plank load while grounded
    if (this.grounded && this.groundId?.startsWith('plank_')) {
      let mult = 1.0;
      if (posture === 'crawl' || posture === 'crouch') {
        mult = Config.arena.plankCrawlMultiplier;
      } else if (wantRun && Math.abs(this.vx) > pCfg.walkSpeed * 1.1) {
        mult = Config.arena.plankRunMultiplier;
      }
      this.physics.stressPlank(this.groundId, dt, mult);
    }

    // Check ledge grab when airborne
    if (!this.grounded && this.vy < 3.2 && this._ledgeCooldown <= 0) {
      const ledge = this.physics.findLedge(this.x, this.y, this.facing, pCfg.width);
      if (ledge && axisX !== -ledge.facing) {
        this._ledge = ledge;
        this.facing = ledge.facing;
        this.x = ledge.edgeX - ledge.facing * pCfg.ledgeHangOffsetX;
        this.y = ledge.ledgeY - pCfg.ledgeHangOffsetY;
        this.vx = 0;
        this.vy = 0;
        this.state = 'hang';
        this.model.triggerSquash(-1.2);
        this._updateNoise();
        this._emitMove();
        return;
      }
    }

    // --- Derive Locomotion State ---
    if (
      this.state !== 'landHeavy' &&
      this.state !== 'stumble' &&
      this.state !== 'landLight' &&
      this.state !== 'skid'
    ) {
      if (!this.grounded) {
        this.state = this.vy > 0.5 ? 'jump' : 'fall';
      } else if (posture === 'crawl') {
        this.state = 'crawl';
      } else if (posture === 'crouch') {
        this.state = 'crouch';
      } else if (Math.abs(this.vx) > 0.18) {
        this.state = wantRun && Math.abs(this.vx) > pCfg.walkSpeed * 1.08 ? 'run' : 'walk';
      } else {
        this.state = 'idle';
      }
    }

    // Update checkpoints
    if (this.grounded) {
      Config.arena.checkpoints.forEach((cp, idx) => {
        if (idx > this.activeCheckpoint && this.x >= cp.x - 0.5 && Math.abs(this.y - cp.y) < 1.2) {
          this.activeCheckpoint = idx;
          this.eventBus.emit('player:checkpoint', { index: idx });
        }
      });
    }

    // Pit fall trigger
    if (this.y < Config.arena.pitY) {
      this.respawning = true;
      this.eventBus.emit('player:fell');
      return;
    }

    this._updateNoise();
    this._emitMove();
  }

  /**
   * Frame-rate smooth visual rig update.
   * @param {number} dt
   */
  updateVisual(dt) {
    this.model.root.position.set(this.x, this.y, 0);
    this.model.update(dt, {
      state: this.state,
      vx: this.vx,
      vy: this.vy,
      facing: this.facing,
      pant: this._pantLevel,
      time: this._elapsed,
      climbProgress: this._climbProgress,
    });
  }

  _approach(current, target, rate, dt) {
    const delta = rate * dt;
    if (Math.abs(target - current) <= delta) return target;
    return current + Math.sign(target - current) * delta;
  }

  _updateNoise() {
    const n = Config.player.noise;
    this._noise = n[this.state] ?? n.idle;
  }

  _emitMove() {
    this.eventBus.emit('player:moved', {
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      facing: this.facing,
      state: this.state,
      grounded: this.grounded,
      noise: this._noise,
    });
  }

  dispose() {
    this.model.dispose();
  }
}
