// Player state machine states and factory.
// States implement enter/update/exit and expose colliderHeight/noiseLevel/animationPose.

export const PlayerState = Object.freeze({
  IDLE: 'IDLE',
  WALK: 'WALK',
  RUN: 'RUN',
  CROUCH: 'CROUCH',
  CRAWL: 'CRAWL',
  JUMP: 'JUMP',
  FALL: 'FALL',
  LAND: 'LAND',
  HANG: 'HANG',
  CLIMB: 'CLIMB',
  PUSH: 'PUSH',
  PULL: 'PULL',
  DEAD: 'DEAD'
});

class BaseState {
  constructor() {
    this.player = null;
    this.time = 0;
  }

  get playerConfig() {
    return this.player?.config?.player ?? {};
  }

  get noiseConfig() {
    return this.player?.config?.noise ?? {};
  }

  get colliderHeight() {
    return this.playerConfig.standHeight ?? 0;
  }

  get noiseLevel() {
    return 0;
  }

  get animationPose() {
    return 'idle';
  }

  enter(player, prevState) {
    this.player = player;
    this.time = 0;
    if (this.colliderHeight > 0) player.setColliderHeight(this.colliderHeight);
  }

  update(player, dt, input) {
    return null;
  }

  exit(player, nextState) {}

  groundChecks(player, input) {
    if (!player.grounded) return PlayerState.FALL;
    if (input.crouch) return PlayerState.CROUCH;

    const prop = player.tryStartPushPull(input);
    if (prop) return prop;

    const jump = player.tryJump(input);
    if (jump) return jump;

    return null;
  }
}

class IdleState extends BaseState {
  get animationPose() {
    return 'idle';
  }

  update(player, dt, input) {
    this.time += dt;
    const next = this.groundChecks(player, input);
    if (next) return next;

    if (input.moveX !== 0) {
      return input.run ? PlayerState.RUN : PlayerState.WALK;
    }

    const pc = this.playerConfig;
    player.accelerateX(0, pc.groundAccel, pc.groundDecel, dt);
    player.moveWith(player.velocity.x * dt, 0);
    return null;
  }
}

class WalkState extends BaseState {
  get noiseLevel() {
    return this.noiseConfig.walk ?? 0;
  }

  get animationPose() {
    return 'walk';
  }

  update(player, dt, input) {
    this.time += dt;
    const next = this.groundChecks(player, input);
    if (next) return next;

    if (input.moveX === 0) return PlayerState.IDLE;
    if (input.run) return PlayerState.RUN;

    const pc = this.playerConfig;
    const target = input.moveX * pc.walkSpeed;
    player.accelerateX(target, pc.groundAccel, pc.groundDecel, dt);
    player.moveWith(player.velocity.x * dt, 0);
    return null;
  }
}

class RunState extends BaseState {
  constructor() {
    super();
    this.skidding = false;
    this.skidTimer = 0;
  }

  get noiseLevel() {
    const noise = this.noiseConfig;
    if (!noise) return 0;
    const run = noise.run ?? 0;
    if (!this.skidding) return run;
    return Math.min(noise.maxLevel ?? 1, run * (noise.skidMultiplier ?? 1));
  }

  get animationPose() {
    return this.skidding ? 'skid' : 'run';
  }

  enter(player, prevState) {
    super.enter(player, prevState);
    this.skidding = false;
    this.skidTimer = 0;
  }

  update(player, dt, input) {
    this.time += dt;
    if (!player.grounded) return PlayerState.FALL;
    if (input.crouch) return PlayerState.CROUCH;

    const push = player.tryStartPushPull(input);
    if (push) return push;

    const jump = player.tryJump(input);
    if (jump) return jump;

    const pc = this.playerConfig;
    const speed = Math.abs(player.velocity.x);

    if (input.moveX === 0) {
      if (!this.skidding && speed >= pc.skidThreshold) {
        this.skidding = true;
        this.skidTimer = pc.skidDuration;
      }

      if (this.skidding) {
        this.skidTimer -= dt;
        player.accelerateX(0, pc.groundAccel, pc.groundDecel, dt);
        player.moveWith(player.velocity.x * dt, 0);

        if (this.skidTimer <= 0 || Math.abs(player.velocity.x) < 0.01) {
          return PlayerState.IDLE;
        }
        return null;
      }

      return PlayerState.IDLE;
    }

    if (!input.run) return PlayerState.WALK;

    this.skidding = false;
    const target = input.moveX * pc.runSpeed;
    player.accelerateX(target, pc.groundAccel, pc.groundDecel, dt);
    player.moveWith(player.velocity.x * dt, 0);
    return null;
  }
}

class CrouchState extends BaseState {
  get colliderHeight() {
    return this.playerConfig.crouchHeight ?? 0;
  }

  get noiseLevel() {
    return this.noiseConfig.crouch ?? 0;
  }

  get animationPose() {
    return 'crouch';
  }

  update(player, dt, input) {
    this.time += dt;
    if (!player.grounded) return PlayerState.FALL;

    const jump = player.tryJump(input);
    if (jump) return jump;

    const pc = this.playerConfig;

    if (!input.crouch) {
      if (player.headroomFree(pc.standHeight)) {
        if (input.moveX === 0) return PlayerState.IDLE;
        return input.run ? PlayerState.RUN : PlayerState.WALK;
      }
      if (input.moveX !== 0) return PlayerState.CRAWL;
    }

    if (input.moveX !== 0) return PlayerState.CRAWL;

    player.accelerateX(0, pc.groundAccel, pc.groundDecel, dt);
    player.moveWith(player.velocity.x * dt, 0);
    return null;
  }
}

class CrawlState extends BaseState {
  get colliderHeight() {
    return this.playerConfig.crawlHeight ?? 0;
  }

  get noiseLevel() {
    return this.noiseConfig.crawl ?? 0;
  }

  get animationPose() {
    return 'crawl';
  }

  update(player, dt, input) {
    this.time += dt;
    if (!player.grounded) return PlayerState.FALL;

    const jump = player.tryJump(input);
    if (jump) return jump;

    const pc = this.playerConfig;

    if (!input.crouch) {
      if (player.headroomFree(pc.standHeight)) {
        if (input.moveX === 0) return PlayerState.IDLE;
        return input.run ? PlayerState.RUN : PlayerState.WALK;
      }
      if (input.moveX === 0) return PlayerState.CROUCH;
    }

    if (input.moveX === 0) return PlayerState.CROUCH;

    const target = input.moveX * pc.crawlSpeed;
    player.accelerateX(target, pc.groundAccel, pc.groundDecel, dt);
    player.moveWith(player.velocity.x * dt, 0);
    return null;
  }
}

class JumpState extends BaseState {
  get animationPose() {
    return 'jump';
  }

  enter(player, prevState) {
    super.enter(player, prevState);
    player.velocity.y = this.playerConfig.jumpVelocity ?? 0;
    player.airPeakY = player.position.y;
  }

  update(player, dt, input) {
    this.time += dt;
    const ledgeState = player.applyAir(dt, input);
    if (ledgeState) return ledgeState;

    if (player.velocity.y <= 0) return PlayerState.FALL;
    if (player.grounded) return PlayerState.IDLE;
    return null;
  }
}

class FallState extends BaseState {
  get animationPose() {
    return 'fall';
  }

  enter(player, prevState) {
    super.enter(player, prevState);
    if (prevState !== PlayerState.JUMP) {
      player.airPeakY = player.position.y;
    } else {
      player.airPeakY = Math.max(player.airPeakY ?? player.position.y, player.position.y);
    }
  }

  update(player, dt, input) {
    this.time += dt;
    const jump = player.tryJump(input);
    if (jump) return jump;

    const ledgeState = player.applyAir(dt, input);
    if (ledgeState) return ledgeState;

    if (player.grounded) {
      const fallHeight = Math.max(0, player.airPeakY - player.position.y);
      return player.handleLanding(fallHeight, player.contact?.surface);
    }

    return null;
  }
}

class LandState extends BaseState {
  constructor() {
    super();
    this.timer = 0;
    this.stumble = false;
  }

  get animationPose() {
    return this.stumble ? 'stumble' : 'land';
  }

  enter(player, prevState) {
    super.enter(player, prevState);

    const pc = this.playerConfig;
    const data = player.pendingLand ?? { fallHeight: 0, stumble: false };
    this.stumble = data.stumble;

    const cap = pc.progressCap ?? 1;
    const denominator = pc.stumbleFallHeight || data.fallHeight || 1;
    const ratio = Math.min(cap, data.fallHeight / denominator);

    this.timer = pc.landDurationMin + (pc.landDurationMax - pc.landDurationMin) * ratio;
    if (this.stumble) this.timer = pc.stumbleDuration;

    player.pendingLand = null;
    player.setExpression('surprised');
    player.expressionTimer = pc.landingExpressionDuration ?? 0;
  }

  update(player, dt, input) {
    this.time += dt;
    this.timer -= dt;

    const jump = player.tryJump(input);
    if (jump) return jump;

    if (this.timer <= 0) {
      if (input.moveX === 0) return PlayerState.IDLE;
      return input.run ? PlayerState.RUN : PlayerState.WALK;
    }

    const pc = this.playerConfig;
    player.accelerateX(0, pc.groundAccel, pc.groundDecel, dt);
    player.moveWith(player.velocity.x * dt, 0);
    return null;
  }
}

class HangState extends BaseState {
  get animationPose() {
    return 'hang';
  }

  enter(player, prevState) {
    this.player = player;
    this.time = 0;
    player.velocity.set(0, 0);

    if (player.ledge?.found) {
      const pc = this.playerConfig;
      player.position.x = player.ledge.edgeX;
      player.position.y = player.ledge.edgeY - (pc.hangOffsetY ?? 0);
    }
  }

  update(player, dt, input) {
    this.time += dt;
    if (input.jump?.pressed) return PlayerState.CLIMB;
    if (input.crouch) return PlayerState.FALL;
    return null;
  }
}

class ClimbState extends BaseState {
  constructor() {
    super();
    this.timer = 0;
    this.progress01 = 0;
    this.startX = 0;
    this.startY = 0;
    this.targetX = 0;
    this.targetY = 0;
  }

  get animationPose() {
    return 'climb';
  }

  enter(player, prevState) {
    super.enter(player, prevState);

    const pc = this.playerConfig;
    this.timer = pc.climbDuration ?? 0;
    this.progress01 = 0;
    this.startX = player.position.x;
    this.startY = player.position.y;

    const forward = player.facing * (pc.climbForwardOffset ?? 0);
    this.targetX = (player.ledge?.edgeX ?? player.position.x) + forward;
    this.targetY = player.ledge?.edgeY ?? player.position.y;

    player.velocity.set(0, 0);
  }

  update(player, dt, input) {
    this.time += dt;
    this.timer -= dt;

    const pc = this.playerConfig;
    const duration = pc.climbDuration || 1;
    const cap = pc.progressCap ?? 1;
    const t = Math.max(0, Math.min(cap, 1 - this.timer / duration));
    this.progress01 = t;

    player.position.x = this.startX + (this.targetX - this.startX) * t;
    player.position.y = this.startY + (this.targetY - this.startY) * t;

    if (this.timer <= 0) {
      player.setGrounded(true);
      player.moveWith(0, 0);
      return PlayerState.IDLE;
    }

    return null;
  }
}

class PushState extends BaseState {
  constructor() {
    super();
    this.box = null;
  }

  get noiseLevel() {
    return this.noiseConfig.push ?? 0;
  }

  get animationPose() {
    return 'push';
  }

  enter(player, prevState) {
    super.enter(player, prevState);
    this.box = player.pushBox;
  }

  update(player, dt, input) {
    this.time += dt;
    if (!input.interact?.held || !this.box) return PlayerState.IDLE;

    const pc = this.playerConfig;
    const dir = Math.sign(this.box.position.x - player.position.x) || player.facing;
    const dx = dir * pc.pushSpeed * dt;

    const actual = player.game.physics?.tryPush?.(player, this.box, dx) ?? 0;
    if (actual !== 0) player.moveWith(actual, 0);
    player.velocity.x = dt > 0 ? actual / dt : 0;
    player.setGrounded(true);

    return null;
  }
}

class PullState extends BaseState {
  constructor() {
    super();
    this.box = null;
  }

  get noiseLevel() {
    return this.noiseConfig.push ?? 0;
  }

  get animationPose() {
    return 'pull';
  }

  enter(player, prevState) {
    super.enter(player, prevState);
    this.box = player.pushBox;
  }

  update(player, dt, input) {
    this.time += dt;
    if (!input.interact?.held || !this.box) return PlayerState.IDLE;

    const pc = this.playerConfig;
    const dirAway = Math.sign(player.position.x - this.box.position.x) || -player.facing;
    const dx = dirAway * pc.pullSpeed * dt;

    player.moveWith(dx, 0);
    player.game.physics?.move?.(this.box, dx, 0);
    player.velocity.x = dt > 0 ? dx / dt : 0;

    return null;
  }
}

class DeadState extends BaseState {
  get animationPose() {
    return 'dead';
  }

  enter(player, prevState) {
    this.player = player;
    this.time = 0;
    player.velocity.set(0, 0);
    player.setGrounded(false);
  }

  update(player, dt, input) {
    this.time += dt;
    return null;
  }
}

/**
 * Factory for player state instances.
 * @returns {Record<string, BaseState>}
 */
export function createStates() {
  return {
    [PlayerState.IDLE]: new IdleState(),
    [PlayerState.WALK]: new WalkState(),
    [PlayerState.RUN]: new RunState(),
    [PlayerState.CROUCH]: new CrouchState(),
    [PlayerState.CRAWL]: new CrawlState(),
    [PlayerState.JUMP]: new JumpState(),
    [PlayerState.FALL]: new FallState(),
    [PlayerState.LAND]: new LandState(),
    [PlayerState.HANG]: new HangState(),
    [PlayerState.CLIMB]: new ClimbState(),
    [PlayerState.PUSH]: new PushState(),
    [PlayerState.PULL]: new PullState(),
    [PlayerState.DEAD]: new DeadState()
  };
}
