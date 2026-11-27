/**
 * Custom kinematic AABB, slope, fragile-plank, ledge, and pushable-box
 * collision world operating in the X/Y plane at Z = 0.
 */
import { Config } from '../core/Config.js';

export class PhysicsWorld {
  constructor() {
    this.solids = [];
    this.slopes = [];
    this.planks = [];
    this.box = null;

    this._buildFromConfig();
  }

  _buildFromConfig() {
    const s = Config.arena.sections;
    const t = Config.arena.floorThickness;

    this.solids = [
      // 1. Flat start ground & islands
      this._makeFloor('startGround', s.startGround.x, s.startGround.width, s.startGround.topY, t, true),
      this._makeFloor('midIsland', s.midIsland.x, s.midIsland.width, s.midIsland.topY, t, true),
      this._makeFloor('postGapGround', s.postGapGround.x, s.postGapGround.width, s.postGapGround.topY, t, true),

      // 3. Slope crest
      this._makeFloor('slopeCrest', s.slopeCrest.x, s.slopeCrest.width, s.slopeCrest.topY, t + 1.5, false),

      // 4. Crawl area & overhead obstacles
      this._makeFloor('crawlAreaFloor', s.crawlAreaFloor.x, s.crawlAreaFloor.width, s.crawlAreaFloor.topY, t, false),
      {
        id: 'lowBar',
        minX: s.lowBar.x,
        maxX: s.lowBar.x + s.lowBar.width,
        minY: s.lowBar.bottomY,
        maxY: s.lowBar.bottomY + s.lowBar.height,
        ledgeLeft: false,
        ledgeRight: false,
      },
      {
        id: 'lowTunnel',
        minX: s.lowTunnel.x,
        maxX: s.lowTunnel.x + s.lowTunnel.width,
        minY: s.lowTunnel.bottomY,
        maxY: s.lowTunnel.bottomY + s.lowTunnel.height,
        ledgeLeft: false,
        ledgeRight: false,
      },

      // 5. Box floor & climb wall
      this._makeFloor('boxFloor', s.boxFloor.x, s.boxFloor.width, s.boxFloor.topY, t, false),
      this._makeFloor('climbWall', s.climbWall.x, s.climbWall.width, s.climbWall.topY, t + 2.25, true),

      // 6. Ledge hang & climb step
      this._makeFloor('ledgeLowerFloor', s.ledgeLowerFloor.x, s.ledgeLowerFloor.width, s.ledgeLowerFloor.topY, t + 1.1, false),
      this._makeFloor('ledgeHighPlatform', s.ledgeHighPlatform.x, s.ledgeHighPlatform.width, s.ledgeHighPlatform.topY, t + 3.05, true),

      // 8 & 9. Bridge start & end platform
      this._makeFloor('bridgeStartAnchor', s.bridgeStartAnchor.x, s.bridgeStartAnchor.width, s.bridgeStartAnchor.topY, t + 3.15, true),
      this._makeFloor('endPlatform', s.endPlatform.x, s.endPlatform.width, s.endPlatform.topY, t + 3.15, true),
    ];

    // 7. Floating beams
    s.beams.forEach((b, idx) => {
      this.solids.push({
        id: `beam_${idx}`,
        minX: b.x,
        maxX: b.x + b.width,
        minY: b.topY - b.height,
        maxY: b.topY,
        ledgeLeft: true,
        ledgeRight: true,
      });
    });

    // Slopes
    this.slopes = [
      {
        id: 'slopeUp',
        x0: s.slopeUp.x0,
        x1: s.slopeUp.x1,
        yLeft: s.slopeUp.yLeft,
        yRight: s.slopeUp.yRight,
        thickness: s.slopeUp.thickness,
      },
      {
        id: 'slopeDown',
        x0: s.slopeDown.x0,
        x1: s.slopeDown.x1,
        yLeft: s.slopeDown.yLeft,
        yRight: s.slopeDown.yRight,
        thickness: s.slopeDown.thickness,
      },
    ];

    // 8. Fragile planks
    const fb = s.fragileBridge;
    this.planks = [];
    for (let i = 0; i < fb.plankCount; i++) {
      const px = fb.startX + i * (fb.plankWidth + fb.plankGap);
      this.planks.push({
        index: i,
        id: `plank_${i}`,
        minX: px,
        maxX: px + fb.plankWidth,
        baseMinY: fb.topY - fb.height,
        baseMaxY: fb.topY,
        minY: fb.topY - fb.height,
        maxY: fb.topY,
        state: 'intact', // 'intact' | 'fallen'
        timer: 0,
        yOffset: 0,
        vy: 0,
        rotZ: 0,
        shakePhase: i * 1.7,
        ledgeLeft: true,
        ledgeRight: true,
      });
    }

    // Pushable box
    this.box = {
      id: 'pushBox',
      x: s.boxSpawn.x,
      y: s.boxSpawn.y,
      size: s.boxSpawn.size,
      vx: 0,
      vy: 0,
      grounded: true,
      get minX() {
        return this.x - this.size * 0.5;
      },
      get maxX() {
        return this.x + this.size * 0.5;
      },
      get minY() {
        return this.y;
      },
      get maxY() {
        return this.y + this.size;
      },
    };
  }

  _makeFloor(id, x, width, topY, thickness, ledges) {
    return {
      id,
      minX: x,
      maxX: x + width,
      minY: topY - thickness,
      maxY: topY,
      ledgeLeft: ledges,
      ledgeRight: ledges,
    };
  }

  /**
   * Reset dynamic world props (box and fragile planks).
   */
  resetDynamic() {
    const bs = Config.arena.boxSpawn || Config.arena.sections.boxSpawn;
    this.box.x = bs.x;
    this.box.y = bs.y;
    this.box.vx = 0;
    this.box.vy = 0;
    this.box.grounded = true;

    for (const p of this.planks) {
      p.state = 'intact';
      p.timer = 0;
      p.yOffset = 0;
      p.vy = 0;
      p.rotZ = 0;
      p.minY = p.baseMinY;
      p.maxY = p.baseMaxY;
    }
  }

  /**
   * Return all currently solid colliders (optionally excluding the pushable box).
   */
  _getActiveColliders(includeBox = true) {
    const list = [...this.solids];
    for (const p of this.planks) {
      if (p.state === 'intact') {
        list.push(p);
      }
    }
    if (includeBox && this.box) {
      list.push(this.box);
    }
    return list;
  }

  /**
   * Interpolate slope top Y at a given X if X lies within slope bounds.
   */
  getSlopeYAt(slope, x) {
    const t = Math.max(0, Math.min(1, (x - slope.x0) / (slope.x1 - slope.x0)));
    return slope.yLeft + (slope.yRight - slope.yLeft) * t;
  }

  /**
   * Step dynamic fragile planks and box gravity.
   * @param {number} dt
   */
  stepDynamics(dt) {
    for (const p of this.planks) {
      if (p.state === 'intact') {
        if (p.timer > 0) {
          const ratio = Math.min(1, p.timer / Config.arena.plankBreakTime);
          p.shakePhase += dt * (28 + ratio * 24);
          p.rotZ = Math.sin(p.shakePhase) * 0.045 * ratio;
          p.yOffset = -0.025 * ratio;
        } else {
          p.rotZ = 0;
          p.yOffset = 0;
        }
      } else if (p.state === 'fallen') {
        p.vy += Config.arena.plankFallGravity * dt;
        p.yOffset += p.vy * dt;
        p.rotZ += dt * (p.index % 2 === 0 ? 1.4 : -1.4);
        p.timer += dt;
        if (p.timer >= Config.arena.plankRespawnTime) {
          p.state = 'intact';
          p.timer = 0;
          p.yOffset = 0;
          p.vy = 0;
          p.rotZ = 0;
        }
      }
    }

    // Update box vertical settling
    this._stepBoxVertical(dt);
  }

  _stepBoxVertical(dt) {
    const box = this.box;
    if (!box) return;

    box.vy = Math.max(Config.physics.maxFallSpeed, box.vy + Config.physics.gravity * dt);
    let nextY = box.y + box.vy * dt;
    const bMinX = box.x - box.size * 0.5 + 0.01;
    const bMaxX = box.x + box.size * 0.5 - 0.01;

    box.grounded = false;
    for (const c of this.solids) {
      if (bMaxX <= c.minX || bMinX >= c.maxX) continue;
      if (box.vy <= 0 && box.y >= c.maxY - 0.05 && nextY <= c.maxY) {
        nextY = c.maxY;
        box.vy = 0;
        box.grounded = true;
      }
    }
    box.y = nextY;

    // If box fell into pit, reset it
    if (box.y < Config.arena.pitY) {
      const bs = Config.arena.sections.boxSpawn;
      box.x = bs.x;
      box.y = bs.y;
      box.vx = 0;
      box.vy = 0;
    }
  }

  /**
   * Attempt to move the pushable box horizontally by dx, respecting solid walls.
   * Returns actual displacement achieved.
   */
  moveBoxHorizontal(dx) {
    const box = this.box;
    if (!box || Math.abs(dx) < 1e-6) return 0;

    const half = box.size * 0.5;
    let targetX = box.x + dx;
    const bMinY = box.y + 0.02;
    const bMaxY = box.y + box.size - 0.02;

    // Keep box on the boxFloor / climbWall area
    for (const c of this.solids) {
      if (bMaxY <= c.minY || bMinY >= c.maxY) continue;
      if (dx > 0 && box.x + half <= c.minX + 0.01 && targetX + half > c.minX) {
        targetX = c.minX - half;
      } else if (dx < 0 && box.x - half >= c.maxX - 0.01 && targetX - half < c.maxX) {
        targetX = c.maxX + half;
      }
    }

    // Clamp inside boxFloor left edge so player can always push/pull smoothly
    const boxFloor = Config.arena.sections.boxFloor;
    const minAllowed = boxFloor.x + half + 0.05;
    if (targetX < minAllowed) {
      targetX = minAllowed;
    }

    const moved = targetX - box.x;
    box.x = targetX;
    return moved;
  }

  /**
   * Notify a fragile plank that the player is loading it.
   */
  stressPlank(plankId, dt, multiplier) {
    const p = this.planks.find((pl) => pl.id === plankId);
    if (!p || p.state !== 'intact') return;
    p.timer += dt * multiplier;
    if (p.timer >= Config.arena.plankBreakTime) {
      p.state = 'fallen';
      p.timer = 0;
      p.vy = -0.6;
    }
  }

  /**
   * Resolve player movement with separated horizontal/vertical sweeps, slope snapping,
   * and ground/ceiling detection.
   */
  movePlayer(x, y, dx, dy, width, height, wasGrounded, ignoreBox = false) {
    const skin = Config.physics.skinWidth;
    const halfW = width * 0.5;
    const colliders = this._getActiveColliders(!ignoreBox);

    let nextX = x + dx;
    let nextY = y;
    let hitWall = 0; // -1 left wall hit, +1 right wall hit

    // 1. Horizontal sweep against AABB colliders
    const pMinY = nextY + skin;
    const pMaxY = nextY + height - skin;

    for (const c of colliders) {
      if (pMaxY <= c.minY || pMinY >= c.maxY) continue;

      // Allow small step-up over tiny seams if grounded
      if (wasGrounded && c.maxY - nextY <= Config.physics.slopeMaxStepUp && c.maxY - nextY > 0) {
        const canStep = !this._overlapsAny(nextX, c.maxY, width, height, colliders, c.id);
        if (canStep) {
          continue;
        }
      }

      if (dx > 0 && x + halfW <= c.minX + 0.02 && nextX + halfW > c.minX) {
        nextX = c.minX - halfW;
        hitWall = 1;
      } else if (dx < 0 && x - halfW >= c.maxX - 0.02 && nextX - halfW < c.maxX) {
        nextX = c.maxX + halfW;
        hitWall = -1;
      }
    }

    // 2. Slope horizontal climb adjustment when moving onto/along a slope
    let onSlope = false;
    let slopeAngle = 0;
    for (const sl of this.slopes) {
      const spanMin = sl.x0 - halfW;
      const spanMax = sl.x1 + halfW;
      if (nextX >= spanMin && nextX <= spanMax) {
        const sampleX = Math.max(sl.x0, Math.min(sl.x1, nextX));
        const surfaceY = this.getSlopeYAt(sl, sampleX);
        const bottomY = surfaceY - sl.thickness;

        if (nextY >= bottomY && nextY <= surfaceY + Config.physics.groundSnapDist) {
          if (surfaceY >= nextY - Config.physics.groundSnapDist && surfaceY - nextY <= Config.physics.slopeMaxStepUp) {
            if (dy <= 0) {
              nextY = surfaceY;
              onSlope = true;
              slopeAngle = Math.atan2(sl.yRight - sl.yLeft, sl.x1 - sl.x0);
            }
          }
        }
      }
    }

    // 3. Vertical sweep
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

    // Check slope landing if descending from air onto slope
    if (!onSlope && dy <= 0) {
      for (const sl of this.slopes) {
        if (nextX + halfW <= sl.x0 || nextX - halfW >= sl.x1) continue;
        const sampleX = Math.max(sl.x0, Math.min(sl.x1, nextX));
        const surfaceY = this.getSlopeYAt(sl, sampleX);
        if (nextY >= surfaceY - 0.12 && targetY <= surfaceY) {
          targetY = surfaceY;
          grounded = true;
          groundId = sl.id;
          slopeAngle = Math.atan2(sl.yRight - sl.yLeft, sl.x1 - sl.x0);
        }
      }
    }

    // Ground snap when walking down slopes or flat ledges
    if (wasGrounded && !grounded && dy <= 0) {
      const snapDist = Config.physics.groundSnapDist;
      for (const sl of this.slopes) {
        if (nextX + halfW <= sl.x0 || nextX - halfW >= sl.x1) continue;
        const sampleX = Math.max(sl.x0, Math.min(sl.x1, nextX));
        const surfaceY = this.getSlopeYAt(sl, sampleX);
        if (targetY >= surfaceY && targetY - surfaceY <= snapDist) {
          targetY = surfaceY;
          grounded = true;
          groundId = sl.id;
          slopeAngle = Math.atan2(sl.yRight - sl.yLeft, sl.x1 - sl.x0);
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

    return {
      x: nextX,
      y: targetY,
      grounded,
      groundId,
      hitWall,
      hitCeiling,
      slopeAngle,
    };
  }

  _overlapsAny(x, y, width, height, colliders, ignoreId) {
    const skin = Config.physics.skinWidth;
    const minX = x - width * 0.5 + skin;
    const maxX = x + width * 0.5 - skin;
    const minY = y + skin;
    const maxY = y + height - skin;

    for (const c of colliders) {
      if (c.id === ignoreId) continue;
      if (maxX > c.minX && minX < c.maxX && maxY > c.minY && minY < c.maxY) {
        return true;
      }
    }
    return false;
  }

  /**
   * Check whether Anya can safely stand or crouch up to targetHeight at (x, y).
   */
  canOccupyHeight(x, y, width, targetHeight) {
    const colliders = this._getActiveColliders(true);
    return !this._overlapsAny(x, y, width, targetHeight, colliders, null);
  }

  /**
   * Detect a grabbable ledge near Anya while airborne.
   */
  findLedge(x, y, facing, width) {
    const pCfg = Config.player;
    const halfW = width * 0.5;
    const handY = y + pCfg.ledgeHangOffsetY;
    const colliders = this._getActiveColliders(false);

    for (const c of colliders) {
      // Check vertical window relative to top of ledge
      const drop = c.maxY - handY;
      if (drop < -0.18 || drop > pCfg.ledgeMaxDropBelowTop) continue;

      if (facing === 1 && c.ledgeLeft) {
        const dist = c.minX - (x + halfW);
        if (dist >= -0.14 && dist <= pCfg.ledgeGrabWallDist) {
          // Ensure space above ledge to stand/climb
          const landX = c.minX + pCfg.climbStepIn;
          if (this.canOccupyHeight(landX, c.maxY, width, pCfg.standingHeight)) {
            return {
              id: c.id,
              edgeX: c.minX,
              ledgeY: c.maxY,
              facing: 1,
            };
          }
        }
      } else if (facing === -1 && c.ledgeRight) {
        const dist = (x - halfW) - c.maxX;
        if (dist >= -0.14 && dist <= pCfg.ledgeGrabWallDist) {
          const landX = c.maxX - pCfg.climbStepIn;
          if (this.canOccupyHeight(landX, c.maxY, width, pCfg.standingHeight)) {
            return {
              id: c.id,
              edgeX: c.maxX,
              ledgeY: c.maxY,
              facing: -1,
            };
          }
        }
      }
    }

    return null;
  }

  /**
   * Check if the pushable box is within grab range of the player.
   */
  canGrabBox(playerX, playerY, facing, playerWidth) {
    const box = this.box;
    if (!box) return false;

    const pCfg = Config.player;
    const vertDiff = Math.abs(playerY - box.y);
    if (vertDiff > pCfg.boxGrabVerticalTol) return false;

    const halfP = playerWidth * 0.5;
    if (facing === 1) {
      const gap = box.minX - (playerX + halfP);
      return gap >= -0.12 && gap <= pCfg.boxGrabRange;
    } else {
      const gap = (playerX - halfP) - box.maxX;
      return gap >= -0.12 && gap <= pCfg.boxGrabRange;
    }
  }
}
