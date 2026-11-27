/**
 * Custom kinematic AABB, slope, fragile-plank, ledge, and pushable-box
 * physics system operating in the X/Y plane at Z = 0.
 */
import { Config } from '../core/Config.js';

export class PhysicsSystem {
  constructor() {
    this.solids = [];
    this.slopes = [];
    this.planks = [];
    this.box = null;
  }

  registerPlatform(platform) {
    if (platform.collider) this.solids.push(platform.collider);
    if (platform.slope) this.slopes.push(platform.slope);
  }

  registerPlank(plank) {
    this.planks.push(plank);
  }

  registerBox(box) {
    this.box = box;
  }

  resetDynamic() {
    if (this.box) this.box.reset();
    for (const p of this.planks) p.reset();
  }

  _getActiveColliders(includeBox = true) {
    const list = [...this.solids];
    for (const p of this.planks) {
      if (p.state === 'intact') list.push(p);
    }
    if (includeBox && this.box) list.push(this.box);
    return list;
  }

  _sampleSlope(slope, x) {
    const t = Math.max(0, Math.min(1, (x - slope.x0) / (slope.x1 - slope.x0)));
    return {
      surfaceY: slope.yLeft + (slope.yRight - slope.yLeft) * t,
      angle: Math.atan2(slope.yRight - slope.yLeft, slope.x1 - slope.x0),
    };
  }

  stepDynamics(dt) {
    for (const p of this.planks) p.fixedUpdate(dt);
    if (this.box) this.box.stepVertical(dt, this.solids);
  }

  moveBoxHorizontal(dx) {
    const box = this.box;
    if (!box || Math.abs(dx) < 1e-6) return 0;

    const half = box.size * 0.5;
    let targetX = box.x + dx;
    const bMinY = box.y + 0.02;
    const bMaxY = box.y + box.size - 0.02;

    for (const c of this.solids) {
      if (bMaxY <= c.minY || bMinY >= c.maxY) continue;
      if (dx > 0 && box.x + half <= c.minX + 0.01 && targetX + half > c.minX) {
        targetX = c.minX - half;
      } else if (dx < 0 && box.x - half >= c.maxX - 0.01 && targetX - half < c.maxX) {
        targetX = c.maxX + half;
      }
    }

    const minAllowed = Config.arena.sections.boxFloor.x + half + 0.05;
    if (targetX < minAllowed) targetX = minAllowed;

    const moved = targetX - box.x;
    box.x = targetX;
    return moved;
  }

  stressPlank(plankId, dt, multiplier) {
    const p = this.planks.find((pl) => pl.id === plankId);
    if (p) p.stress(dt, multiplier);
  }

  movePlayer(x, y, dx, dy, width, height, wasGrounded, ignoreBox = false) {
    const skin = Config.physics.skinWidth;
    const halfW = width * 0.5;
    const colliders = this._getActiveColliders(!ignoreBox);

    let nextX = x + dx;
    let nextY = y;
    let hitWall = 0;
    const pMinY = nextY + skin;
    const pMaxY = nextY + height - skin;

    for (const c of colliders) {
      if (pMaxY <= c.minY || pMinY >= c.maxY) continue;
      if (wasGrounded && c.maxY - nextY <= Config.physics.slopeMaxStepUp && c.maxY - nextY > 0) {
        if (!this._overlapsAny(nextX, c.maxY, width, height, colliders, c.id)) continue;
      }
      if (dx > 0 && x + halfW <= c.minX + 0.02 && nextX + halfW > c.minX) {
        nextX = c.minX - halfW;
        hitWall = 1;
      } else if (dx < 0 && x - halfW >= c.maxX - 0.02 && nextX - halfW < c.maxX) {
        nextX = c.maxX + halfW;
        hitWall = -1;
      }
    }

    let onSlope = false;
    let slopeAngle = 0;
    for (const sl of this.slopes) {
      if (nextX >= sl.x0 - halfW && nextX <= sl.x1 + halfW) {
        const { surfaceY, angle } = this._sampleSlope(sl, nextX);
        if (
          dy <= 0 &&
          nextY >= surfaceY - sl.thickness &&
          nextY <= surfaceY + Config.physics.groundSnapDist &&
          surfaceY >= nextY - Config.physics.groundSnapDist &&
          surfaceY - nextY <= Config.physics.slopeMaxStepUp
        ) {
          nextY = surfaceY;
          onSlope = true;
          slopeAngle = angle;
        }
      }
    }

    let targetY = nextY + dy;
    let grounded = onSlope;
    let groundId = onSlope ? 'slope' : null;
    let hitCeiling = false;
    const hMinX = nextX - halfW + skin;
    const hMaxX = nextX + halfW - skin;

    for (const c of colliders) {
      if (hMaxX <= c.minX || hMinX >= c.maxX) continue;
      if (dy <= 0 && nextY >= c.maxY - Config.physics.slopeMaxStepUp && targetY <= c.maxY) {
        targetY = c.maxY;
        grounded = true;
        groundId = c.id;
      } else if (dy > 0 && nextY + height <= c.minY + 0.05 && targetY + height > c.minY) {
        targetY = c.minY - height;
        hitCeiling = true;
      }
    }

    if (!onSlope && dy <= 0) {
      for (const sl of this.slopes) {
        if (nextX + halfW <= sl.x0 || nextX - halfW >= sl.x1) continue;
        const { surfaceY, angle } = this._sampleSlope(sl, nextX);
        if (nextY >= surfaceY - 0.12 && targetY <= surfaceY) {
          targetY = surfaceY;
          grounded = true;
          groundId = sl.id;
          slopeAngle = angle;
        }
      }
    }

    if (wasGrounded && !grounded && dy <= 0) {
      const snapDist = Config.physics.groundSnapDist;
      for (const sl of this.slopes) {
        if (nextX + halfW <= sl.x0 || nextX - halfW >= sl.x1) continue;
        const { surfaceY, angle } = this._sampleSlope(sl, nextX);
        if (targetY >= surfaceY && targetY - surfaceY <= snapDist) {
          targetY = surfaceY;
          grounded = true;
          groundId = sl.id;
          slopeAngle = angle;
        }
      }
      if (!grounded) {
        for (const c of colliders) {
          if (hMaxX <= c.minX || hMinX >= c.maxX) continue;
          if (targetY >= c.maxY && targetY - c.maxY <= snapDist) {
            targetY = c.maxY;
            grounded = true;
            groundId = c.id;
          }
        }
      }
    }

    return { x: nextX, y: targetY, grounded, groundId, hitWall, hitCeiling, slopeAngle };
  }

  _overlapsAny(x, y, width, height, colliders, ignoreId) {
    const skin = Config.physics.skinWidth;
    const minX = x - width * 0.5 + skin;
    const maxX = x + width * 0.5 - skin;
    const minY = y + skin;
    const maxY = y + height - skin;

    for (const c of colliders) {
      if (c.id === ignoreId) continue;
      if (maxX > c.minX && minX < c.maxX && maxY > c.minY && minY < c.maxY) return true;
    }
    return false;
  }

  canOccupyHeight(x, y, width, targetHeight) {
    return !this._overlapsAny(x, y, width, targetHeight, this._getActiveColliders(true), null);
  }

  getGroundHeightBelow(x, y, width) {
    const halfW = width * 0.35;
    const minX = x - halfW;
    const maxX = x + halfW;
    const minValidY = y - Config.physics.groundProbeDepth;
    let bestY = null;

    for (const c of this._getActiveColliders(true)) {
      if (maxX <= c.minX || minX >= c.maxX) continue;
      if (c.maxY <= y + 0.08 && c.maxY >= minValidY && (bestY === null || c.maxY > bestY)) {
        bestY = c.maxY;
      }
    }

    for (const sl of this.slopes) {
      if (maxX <= sl.x0 || minX >= sl.x1) continue;
      const { surfaceY } = this._sampleSlope(sl, x);
      if (surfaceY <= y + 0.08 && surfaceY >= minValidY && (bestY === null || surfaceY > bestY)) {
        bestY = surfaceY;
      }
    }
    return bestY;
  }

  findLedge(x, y, facing, width) {
    const pCfg = Config.player;
    const halfW = width * 0.5;
    const handY = y + pCfg.ledgeHangOffsetY;

    for (const c of this._getActiveColliders(false)) {
      const drop = c.maxY - handY;
      if (drop < -0.18 || drop > pCfg.ledgeMaxDropBelowTop) continue;

      if (facing === 1 && c.ledgeLeft) {
        const dist = c.minX - (x + halfW);
        if (dist >= -0.14 && dist <= pCfg.ledgeGrabWallDist &&
          this.canOccupyHeight(c.minX + pCfg.climbStepIn, c.maxY, width, pCfg.standingHeight)) {
          return { id: c.id, edgeX: c.minX, ledgeY: c.maxY, facing: 1 };
        }
      } else if (facing === -1 && c.ledgeRight) {
        const dist = x - halfW - c.maxX;
        if (dist >= -0.14 && dist <= pCfg.ledgeGrabWallDist &&
          this.canOccupyHeight(c.maxX - pCfg.climbStepIn, c.maxY, width, pCfg.standingHeight)) {
          return { id: c.id, edgeX: c.maxX, ledgeY: c.maxY, facing: -1 };
        }
      }
    }
    return null;
  }

  canGrabBox(playerX, playerY, facing, playerWidth) {
    const box = this.box;
    if (!box) return false;
    const pCfg = Config.player;
    if (Math.abs(playerY - box.y) > pCfg.boxGrabVerticalTol) return false;

    const halfP = playerWidth * 0.5;
    const gap = facing === 1 ? box.minX - (playerX + halfP) : playerX - halfP - box.maxX;
    return gap >= -0.12 && gap <= pCfg.boxGrabRange;
  }
}
