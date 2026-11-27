// Player controller for Anya.
// Owns the player state machine, collider registration, input timers, noise emission,
// expression hooks, and rig/animator forwarding. Does not implement physics or animation math.
import * as THREE from 'three';
import { Entity } from '../Entity.js';
import { PlayerState, createStates } from './PlayerStates.js';

const LAYER_WORLD = 1;
const LAYER_PLAYER = 2;
const LAYER_PROP = 8;

/** Player entity. */
export class Player extends Entity {
  /**
   * @param {object} config Level config, usually playerStart.
   */
  constructor(config = {}) {
    super({ type: 'player', ...config });

    this._grounded = false;
    this._facing = 1;

    this.stateName = null;
    this.currentState = null;
    this.states = null;

    this.contact = {};
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.noiseTimer = 0;

    this.runTime = 0;
    this.pantingTimer = 0;
    this.expressionTimer = 0;
    this.currentExpression = null;

    this.deadEmitted = false;
    this.airPeakY = 0;
    this.lastFallHeight = 0;
    this.feetAboveGround = 0;

    this.pendingLand = null;
    this.pushBox = null;
    this.ledge = null;

    this._unsubs = [];
    this._renderPos = new THREE.Vector3();
  }

  get config() {
    return this.game?.config ?? {};
  }

  get rig() {
    return this.game?.rig ?? null;
  }

  get animator() {
    return this.game?.animator ?? null;
  }

  get state() {
    return this.stateName;
  }

  get facing() {
    return this._facing;
  }

  get grounded() {
    return this._grounded;
  }

  /** Register physics, create states, and enter IDLE. */
  init(game) {
    this.game = game;

    const playerCfg = this.config.player ?? {};
    this.bounds.halfWidth = (playerCfg.width ?? 0) / 2;
    this.setColliderHeight(playerCfg.standHeight ?? this.bounds.halfHeight * 2, true);

    game.physics?.register?.(this, {
      solid: true,
      dynamic: true,
      layer: LAYER_PLAYER,
      collidesWith: LAYER_WORLD | LAYER_PROP,
      gravity: true
    });

    this.states = createStates();
    this.setState(PlayerState.IDLE, true);

    const info = game.physics?.getGroundInfo?.(this);
    this._grounded = info?.grounded ?? false;
    this.feetAboveGround = info?.distanceToGround ?? (this._grounded ? 0 : 99);
  }

  dispose() {
    this._unsubs.forEach((fn) => fn());
    this._unsubs = [];
    this.game?.physics?.unregister?.(this);
    this.states = null;
    this.currentState = null;
  }

  /** Fixed-step update. */
  update(dt) {
    if (!this.game) return;

    this.storePrevious();
    const input = this.readInput();

    this.updateInputTimers(dt, input);

    if (this.currentState) {
      const next = this.currentState.update(this, dt, input) ?? null;
      if (next && next !== this.stateName) this.setState(next);
    }

    this.updateFacing(input);
    this.updateCoyote(dt);
    this.updateNoise(dt);
    this.updateMood(dt);
    this.updateAnimation();
  }

  /** Interpolated render update. */
  render(alpha) {
    const pos = this.getInterpolatedPosition(alpha, this._renderPos);

    if (this.rig?.root?.position) {
      this.rig.root.position.copy(pos);
    }

    const dt = this.game?.time?.dt ?? 0;
    this.animator?.update?.(dt);
    this.rig?.update?.(dt);
    this.rig?.setGroundDistance?.(this.feetAboveGround);
  }

  readInput() {
    const s = this.game?.input?.state ?? {};
    return {
      moveX: s.moveX ?? 0,
      run: !!s.run,
      crouch: !!s.crouch,
      climb: !!s.climb,
      jump: {
        pressed: !!s.jump?.pressed,
        held: !!s.jump?.held,
        released: !!s.jump?.released
      },
      interact: {
        pressed: !!s.interact?.pressed,
        held: !!s.interact?.held
      }
    };
  }

  updateInputTimers(dt, input) {
    const playerCfg = this.config.player ?? {};

    if (input.jump.pressed) {
      this.jumpBufferTimer = playerCfg.jumpBuffer ?? 0;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (input.jump.released && this.velocity.y > 0 && this.stateName === PlayerState.JUMP) {
      this.velocity.y *= playerCfg.jumpCutMultiplier ?? 1;
    }

    if (this.expressionTimer > 0) {
      this.expressionTimer -= dt;
      if (this.expressionTimer <= 0 && this.pantingTimer <= 0) {
        this.setExpression('neutral');
      }
    }

    if (this.pantingTimer > 0) {
      this.pantingTimer -= dt;
      if (this.pantingTimer <= 0) this.setExpression('neutral');
    }
  }

  updateCoyote(dt) {
    const coyoteTime = this.config.player?.coyoteTime ?? 0;
    if (this._grounded) {
      this.coyoteTimer = coyoteTime;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
  }

  updateNoise(dt) {
    const level = this.currentState?.noiseLevel ?? 0;
    const emitInterval = this.config.noise?.emitInterval ?? 0.2;

    if (level > 0 && this._grounded) {
      this.noiseTimer -= dt;
      if (this.noiseTimer <= 0) {
        this.emitNoise(level);
        this.noiseTimer = emitInterval;
      }
    } else {
      this.noiseTimer = 0;
    }
  }

  updateMood(dt) {
    const playerCfg = this.config.player ?? {};

    if (this.stateName === PlayerState.RUN && Math.abs(this.velocity.x) > 0) {
      this.runTime += dt;
    } else if (this.stateName === PlayerState.IDLE || this.stateName === PlayerState.WALK) {
      const threshold = playerCfg.pantingRunTime ?? Infinity;
      if (this.runTime >= threshold && this.pantingTimer <= 0 && this.expressionTimer <= 0) {
        this.pantingTimer = playerCfg.pantingDuration ?? 0;
        this.setExpression('panting');
      }
      this.runTime = 0;
    } else if (this.stateName !== PlayerState.RUN) {
      this.runTime = 0;
    }

    if (this.stateName === PlayerState.FALL) {
      this.setExpression('scared');
    } else if (
      this.stateName === PlayerState.IDLE &&
      this.expressionTimer <= 0 &&
      this.pantingTimer <= 0
    ) {
      this.setExpression('neutral');
    }
  }

  updateFacing(input) {
    const locked = [
      PlayerState.PUSH,
      PlayerState.PULL,
      PlayerState.HANG,
      PlayerState.CLIMB,
      PlayerState.DEAD
    ].includes(this.stateName);

    if (locked || !this._grounded || input.moveX === 0) return;

    const face = input.moveX > 0 ? 1 : -1;
    if (face !== this._facing) {
      this._facing = face;
      this.game?.events?.emit?.('player:facingChanged', { facing: face });
      this.rig?.setFacing?.(face);
    }
  }

  updateAnimation() {
    const pose = this.currentState?.animationPose ?? 'idle';
    const info = this.game?.physics?.getGroundInfo?.(this);
    this.feetAboveGround = info?.grounded ? 0 : (info?.distanceToGround ?? 99);

    const params = {
      speed: Math.abs(this.velocity.x),
      facing: this._facing,
      grounded: this._grounded,
      fallHeight: this.lastFallHeight,
      velocity: this.velocity,
      progress: this.stateName === PlayerState.CLIMB ? (this.currentState?.progress01 ?? 0) : undefined,
      stateTime: this.currentState?.time ?? 0,
      panting: this.pantingTimer > 0
    };

    this.animator?.setPose?.(pose, params);
    this.rig?.setPoseVariant?.(this.poseVariant());
    this.rig?.setSpringTargets?.(this.velocity);
  }

  poseVariant() {
    switch (this.stateName) {
      case PlayerState.CRAWL:
        return 'crawl';
      case PlayerState.HANG:
      case PlayerState.CLIMB:
        return 'hang';
      case PlayerState.PUSH:
      case PlayerState.PULL:
        return 'push';
      default:
        return null;
    }
  }

  setExpression(name) {
    if (this.currentExpression === name) return;
    this.currentExpression = name;
    this.rig?.setExpression?.(name);
  }

  setGrounded(value) {
    this._grounded = !!value;
  }

  /**
   * Resize collider, keeping feet fixed. Uses physics.resize when available.
   * @param {number} height
   * @param {boolean} force Bypass physics.resize for initialization/respawn.
   */
  setColliderHeight(height, force = false) {
    if (!height || height <= 0) return;

    if (!force && this.game?.physics?.resize) {
      this.game.physics.resize(this, height);
      return;
    }

    const half = height / 2;
    this.bounds.halfHeight = half;
    this.bounds.offsetY = half;
  }

  /**
   * Wrap physics.move and store contact result.
   * @param {number} dx
   * @param {number} dy
   * @returns {object} contact
   */
  moveWith(dx, dy) {
    if (!this.game?.physics?.move) {
      this.position.x += dx;
      this.position.y += dy;
      this.contact = { grounded: this.position.y <= 0, surface: 'stone' };
      this._grounded = this.contact.grounded;
      return this.contact;
    }

    this.contact = this.game.physics.move(this, dx, dy) ?? {};
    this._grounded = !!this.contact.grounded;

    if (this.contact.hitCeiling && this.velocity.y > 0) {
      this.velocity.y = 0;
    }

    if ((this.contact.hitLeft && this.velocity.x < 0) ||
        (this.contact.hitRight && this.velocity.x > 0)) {
      this.velocity.x = 0;
    }

    return this.contact;
  }

  /**
   * Accelerate/decelerate horizontal velocity without instant speed changes.
   * @param {number} target
   * @param {number} accel
   * @param {number} decel
   * @param {number} dt
   */
  accelerateX(target, accel, decel, dt) {
    const current = this.velocity.x;
    const diff = target - current;

    if (Math.abs(diff) < 1e-6) {
      this.velocity.x = target;
      return;
    }

    const sameDirection = current === 0 || target === 0 || Math.sign(current) === Math.sign(target);
    const slowing = !sameDirection || Math.abs(target) < Math.abs(current);
    const rate = slowing ? (decel ?? accel) : accel;
    const maxChange = Math.max(0, rate * dt);

    const change = Math.max(-maxChange, Math.min(maxChange, diff));
    this.velocity.x += change;

    if (target === 0 && Math.abs(this.velocity.x) < 0.01) {
      this.velocity.x = 0;
    }
  }

  /**
   * Air movement: air control, gravity, max fall speed, and ledge detection.
   * @param {number} dt
   * @param {object} input
   * @returns {string|null} HANG or null.
   */
  applyAir(dt, input) {
    const playerCfg = this.config.player ?? {};
    const physicsCfg = this.config.physics ?? {};

    if (input.moveX !== 0) {
      const target = input.moveX * (input.run ? playerCfg.runSpeed : playerCfg.walkSpeed);
      this.accelerateX(target, playerCfg.airAccel, playerCfg.airAccel, dt);
    }

    this.velocity.y -= (physicsCfg.gravity ?? 0) * dt;
    const maxFall = physicsCfg.maxFallSpeed ?? Infinity;
    if (this.velocity.y < -maxFall) this.velocity.y = -maxFall;

    this.moveWith(this.velocity.x * dt, this.velocity.y * dt);
    this.airPeakY = Math.max(this.airPeakY, this.position.y);

    const wantsLedge = input.climb || (this.velocity.x * this._facing > 0);
    if (wantsLedge && this.game.physics?.findLedge) {
      const ledge = this.game.physics.findLedge(
        this,
        this._facing,
        playerCfg.ledgeReach,
        playerCfg.ledgeProbeHeight
      );

      if (ledge?.found) {
        this.ledge = ledge;
        return PlayerState.HANG;
      }
    }

    return null;
  }

  headroomFree(height) {
    return this.game?.physics?.isHeadroomFree?.(this, height) ?? true;
  }

  canJump() {
    if (this.deadEmitted) return false;

    const locked = [
      PlayerState.PUSH,
      PlayerState.PULL,
      PlayerState.HANG,
      PlayerState.CLIMB,
      PlayerState.DEAD
    ].includes(this.stateName);

    if (locked) return false;
    if (!this._grounded && this.coyoteTimer <= 0) return false;

    return this.headroomFree(this.config.player?.standHeight);
  }

  /**
   * Attempt to transition to JUMP using pressed/buffer/coyote rules.
   * @param {object} input
   * @returns {string|null}
   */
  tryJump(input) {
    if (this.jumpBufferTimer <= 0 && !input.jump?.pressed) return null;
    if (!this.canJump()) return null;

    this.jumpBufferTimer = 0;
    this.coyoteTimer = 0;
    return PlayerState.JUMP;
  }

  /**
   * Try entering PUSH or PULL if interact is held and a box is in front.
   * @param {object} input
   * @returns {string|null}
   */
  tryStartPushPull(input) {
    if (!input.interact?.held || !this._grounded) return null;

    const box = this.findPushableBox();
    if (!box) return null;

    if (input.moveX === 0) return null;

    const dirToBox = Math.sign(box.position.x - this.position.x) || this._facing;
    const moveDir = Math.sign(input.moveX);

    this.pushBox = box;
    return moveDir === dirToBox ? PlayerState.PUSH : PlayerState.PULL;
  }

  findPushableBox() {
    if (!this.game?.physics?.overlap) return null;

    const probeDistance = this.config.player?.pushProbeDistance ?? 0;
    const box = {
      x: this.position.x + this._facing * (this.bounds.halfWidth + probeDistance),
      y: this.position.y + this.bounds.offsetY,
      w: this.bounds.halfWidth * 2 + probeDistance * 2,
      h: this.bounds.halfHeight * 2
    };

    const hits = this.game.physics.overlap(box, LAYER_PROP) ?? [];
    return hits.find((entity) => entity.type === 'box') ?? null;
  }

  /**
   * Handle landing emission, landing noise, stumble/death, buffered jump, and LAND state.
   * @param {number} fallHeight
   * @param {string} surface
   * @returns {string} next state
   */
  handleLanding(fallHeight, surface) {
    const playerCfg = this.config.player ?? {};
    const noiseCfg = this.config.noise ?? {};

    this.lastFallHeight = fallHeight;
    this.game?.events?.emit?.('player:landed', { fallHeight, surface });

    const denominator = playerCfg.deathFallHeight || fallHeight || 1;
    const landingNoise = Math.min(
      noiseCfg.maxLevel ?? 1,
      (noiseCfg.landBase ?? 0) * fallHeight / denominator
    );
    this.emitNoise(landingNoise);

    if (fallHeight >= (playerCfg.deathFallHeight ?? Infinity)) {
      this.kill('fall');
      return PlayerState.DEAD;
    }

    this.pendingLand = {
      fallHeight,
      stumble: fallHeight >= (playerCfg.stumbleFallHeight ?? Infinity)
    };

    if (this.jumpBufferTimer > 0 && this.canJump()) {
      this.jumpBufferTimer = 0;
      return PlayerState.JUMP;
    }

    return PlayerState.LAND;
  }

  emitNoise(rawLevel) {
    const maxLevel = this.config.noise?.maxLevel ?? 1;
    const level = Math.max(0, Math.min(maxLevel, rawLevel));
    if (level <= 0) return;

    this.game?.events?.emit?.('player:noise', {
      level,
      position: { x: this.position.x, y: this.position.y },
      surface: this.contact?.surface ?? 'stone'
    });
  }

  /**
   * Kill player once.
   * @param {string} cause fall | caught | crushed
   */
  kill(cause) {
    if (this.deadEmitted) return;

    this.deadEmitted = true;
    this.velocity.set(0, 0);

    this.game?.events?.emit?.('player:died', { cause });
    this.setState(PlayerState.DEAD);
  }

  /**
   * Respawn silently at checkpoint. CheckpointSystem emits player:respawned.
   * @param {{x:number, y:number}} position
   */
  respawnAt(position) {
    this.position.set(position.x ?? 0, position.y ?? 0, 0);
    this.prevPosition.copy(this.position);

    this.velocity.set(0, 0);
    this.deadEmitted = false;
    this.contact = {};
    this._grounded = false;

    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.noiseTimer = 0;
    this.runTime = 0;
    this.pantingTimer = 0;
    this.expressionTimer = 0;

    this.setColliderHeight(this.config.player?.standHeight, true);
    this.setState(PlayerState.IDLE, true);
    this.setExpression('neutral');
  }

  /**
   * Change state with exit/enter and event emission.
   * @param {string} name PlayerState value.
   * @param {boolean} silent
   */
  setState(name, silent = false) {
    if (!this.states || name == null || name === this.stateName) return;

    const prev = this.stateName;

    this.currentState?.exit?.(this, name);

    this.stateName = name;
    this.currentState = this.states[name] ?? null;

    this.currentState?.enter?.(this, prev);

    if (!silent) {
      this.game?.events?.emit?.('player:stateChanged', { from: prev, to: name });
    }
  }
}
