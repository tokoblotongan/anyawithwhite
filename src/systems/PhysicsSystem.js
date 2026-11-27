/**
 * PhysicsSystem — custom kinematic 2D physics for the 2.5D side-scroller.
 *
 * COORDINATE CONVENTION (documented here per task):
 *   entity.position is the FEET CENTER (x, y).
 *   The entity AABB center is (position.x, position.y + bounds.offsetY),
 *   with half extents (bounds.halfWidth, bounds.halfHeight).
 *   Therefore offsetY === halfHeight places the feet at position.y.
 *   All collision math uses bottom-left based boxes internally.
 *
 * No THREE dependency except reading entity.position.x / .y.
 * Emits no events. Never throws on bad input (warn once, ignore).
 */
import { Config } from '../core/Config.js';
import { ArenaPhysics } from './ArenaPhysics.js';

export const WORLD   = 1;
export const PLAYER  = 2;
export const ENEMY   = 4;
export const PROP    = 8;
export const TRIGGER = 16;

const EPS = 1e-6;

export class PhysicsSystem {
  /** @param {object} [game] */
  constructor(game = null) {
    this.game = game;
    this._bodies = new Map();     // entity -> body record
    this._statics = [];           // static boxes + slopes
    this._staticById = new Map(); // handle -> static
    this._nextStaticId = 1;
    this._grid = new Map();       // cellKey -> Set<bodyRecord>
    this._cellSize = 2;
    this._maxStep = 0.25;
    this._slopeMaxAngle = 50;
    this._groundProbe = 0.05;
    this._skin = 0.01;
    this._warned = false;
    this._arena = new ArenaPhysics();
  }

  get planks() { return this._arena.planks; }
  get box() { return this._arena.box; }
  get solids() { return this._arena.solids; }
  get slopes() { return this._arena.slopes; }

  registerPlatform(p) {
    this._arena.registerPlatform(p);
    if (p.collider) {
      this.addStaticBox({
        x: p.collider.minX,
        y: p.collider.minY,
        w: p.collider.maxX - p.collider.minX,
        h: p.collider.maxY - p.collider.minY,
        surface: 'stone',
        oneWay: false,
        ledgeLeft: p.collider.ledgeLeft ?? false,
        ledgeRight: p.collider.ledgeRight ?? false,
      });
    }
    if (p.slope) {
      const dir = p.slope.yRight >= p.slope.yLeft ? 'up-right' : 'up-left';
      const yMin = Math.min(p.slope.yLeft, p.slope.yRight);
      const h = Math.abs(p.slope.yRight - p.slope.yLeft);
      this.addStaticSlope({
        x: p.slope.x0,
        y: yMin,
        w: p.slope.x1 - p.slope.x0,
        h,
        direction: dir,
        surface: 'stone',
      });
    }
  }

  registerPlank(p) {
    this._arena.registerPlank(p);
    p._staticHandle = this.addStaticBox({
      x: p.minX,
      y: p.minY,
      w: p.maxX - p.minX,
      h: p.maxY - p.minY,
      surface: 'wood_rotten',
      oneWay: false,
      ledgeLeft: true,
      ledgeRight: true,
    });
  }

  registerBox(b) {
    this._arena.registerBox(b);
    this.register(b, { solid: true, dynamic: false, layer: PROP, collidesWith: WORLD });
  }

  resetDynamic() {
    this._arena.resetDynamic();
    for (const p of this._arena.planks) {
      if (p.state === 'intact' && !p._staticHandle) {
        p._staticHandle = this.addStaticBox({
          x: p.minX,
          y: p.minY,
          w: p.maxX - p.minX,
          h: p.maxY - p.minY,
          surface: 'wood_rotten',
          oneWay: false,
          ledgeLeft: true,
          ledgeRight: true,
        });
      }
    }
  }

  stepDynamics(dt) {
    this._arena.stepDynamics(dt);
    for (const p of this._arena.planks) {
      if (p.state === 'fallen' && p._staticHandle) {
        this.removeStatic(p._staticHandle);
        p._staticHandle = null;
      } else if (p.state === 'intact' && !p._staticHandle) {
        p._staticHandle = this.addStaticBox({
          x: p.minX,
          y: p.minY,
          w: p.maxX - p.minX,
          h: p.maxY - p.minY,
          surface: 'wood_rotten',
          oneWay: false,
          ledgeLeft: true,
          ledgeRight: true,
        });
      }
    }
  }
  moveBoxHorizontal(dx) { return this._arena.moveBoxHorizontal(dx); }
  stressPlank(id, dt, m) { this._arena.stressPlank(id, dt, m); }
  movePlayer(x, y, dx, dy, w, h, wg, ib) { return this._arena.movePlayer(x, y, dx, dy, w, h, wg, ib); }
  canOccupyHeight(x, y, w, h) { return this._arena.canOccupyHeight(x, y, w, h); }
  getGroundHeightBelow(x, y, w) { return this._arena.getGroundHeightBelow(x, y, w); }
  canGrabBox(px, py, f, pw) { return this._arena.canGrabBox(px, py, f, pw); }

  /** @param {object} game */
  init(game) {
    this.game = game;
    const c = Config.physics || {};
    this._cellSize = c.cellSize ?? 2;
    this._maxStep = c.maxStep ?? 0.25;
    this._slopeMaxAngle = c.slopeMaxAngleDeg ?? 50;
    this._groundProbe = c.groundProbe ?? 0.05;
    this._skin = c.skin ?? 0.01;
  }

  // ---------- registration ----------

  /**
   * Register an entity body.
   * @param {object} entity
   * @param {{solid?:boolean,dynamic?:boolean,layer?:number,collidesWith?:number,oneWay?:boolean,gravity?:boolean}} opts
   */
  register(entity, opts = {}) {
    if (!entity || !entity.bounds) return this._warn('register: bad entity');
    const b = {
      entity,
      solid: opts.solid !== false,
      dynamic: !!opts.dynamic,
      layer: opts.layer ?? PROP,
      collidesWith: opts.collidesWith ?? (WORLD | PROP),
      oneWay: !!opts.oneWay,
      gravity: opts.gravity !== false,
    };
    this._bodies.set(entity, b);
    this._reindexBody(b);
    return b;
  }

  /** @param {object} entity */
  unregister(entity) {
    const b = this._bodies.get(entity);
    if (!b) return;
    this._deindexBody(b);
    this._bodies.delete(entity);
  }

  /**
   * Add a static axis-aligned box. x,y = bottom-left corner.
   * @returns {number} handle
   */
  addStaticBox({ x, y, w, h, surface = null, oneWay = false, ledgeLeft = true, ledgeRight = true }) {
    const s = { id: this._nextStaticId++, kind: 'box', x, y, w, h, surface, oneWay, ledgeLeft, ledgeRight };
    this._statics.push(s);
    this._staticById.set(s.id, s);
    return s.id;
  }

  /** Add a right-triangle slope. direction: 'up-right' | 'up-left'. */
  addStaticSlope({ x, y, w, h, direction, surface = null }) {
    const s = { id: this._nextStaticId++, kind: 'slope', x, y, w, h,
      direction: direction === 'up-left' ? 'up-left' : 'up-right', surface, oneWay: false };
    this._statics.push(s);
    this._staticById.set(s.id, s);
    return s.id;
  }

  /** @param {number} handle */
  removeStatic(handle) {
    const s = this._staticById.get(handle);
    if (!s) return;
    this._staticById.delete(handle);
    const i = this._statics.indexOf(s);
    if (i >= 0) this._statics.splice(i, 1);
  }

  // ---------- queries ----------

  /**
   * @param {{x:number,y:number}} origin
   * @param {{x:number,y:number}} dir  (normalized or not)
   * @param {number} maxDist
   * @param {number} layerMask
   * @returns {{hit:true,point:{x,y},normal:{x,y},entity:object|null}|null}
   */
  raycast(origin, dir, maxDist, layerMask = WORLD) {
    if (!origin || !dir || !isFinite(maxDist)) return this._warn('raycast: bad input');
    const dl = Math.hypot(dir.x, dir.y) || 1;
    const dx = dir.x / dl, dy = dir.y / dl;
    let best = null;

    for (const s of this._statics) {
      if (!(layerMask & WORLD) && !(layerMask & PROP)) continue;
      const t = this._rayBox(origin.x, origin.y, dx, dy, maxDist, s.x, s.y, s.w, s.h);
      if (t !== null && (!best || t < best.t)) {
        best = { t, x: origin.x + dx * t, y: origin.y + dy * t,
                 nx: (dx > 0 ? -1 : 1), ny: 0, entity: null };
      }
    }

    for (const b of this._bodies.values()) {
      if (!b.solid) continue;
      if (!(layerMask & b.layer)) continue;
      const bb = this._entityAABB(b.entity);
      const t = this._rayBox(origin.x, origin.y, dx, dy, maxDist, bb.x, bb.y, bb.w, bb.h);
      if (t !== null && (!best || t < best.t)) {
        best = { t, x: origin.x + dx * t, y: origin.y + dy * t,
                 nx: (dx > 0 ? -1 : 1), ny: 0, entity: b.entity };
      }
    }
    if (!best) return null;
    return { hit: true, point: { x: best.x, y: best.y },
             normal: { x: best.nx, y: best.ny }, entity: best.entity };
  }

  /**
   * @param {{x:number,y:number,w:number,h:number}} box bottom-left based
   * @param {number} layerMask
   * @returns {object[]} entities
   */
  overlap(box, layerMask = 0xffff) {
    if (!box) return this._warn('overlap: bad box') || [];
    const out = [];
    for (const b of this._bodies.values()) {
      if (!(layerMask & b.layer)) continue;
      const bb = this._entityAABB(b.entity);
      if (this._aabb(box, bb)) out.push(b.entity);
    }
    return out;
  }

  /** @param {object} entity @param {number} newHeight */
  isHeadroomFree(entity, newHeight) {
    const b = this._bodies.get(entity);
    if (!b || !entity.bounds) return false;
    const feetY = entity.position.y;
    const probe = {
      x: entity.position.x - entity.bounds.halfWidth,
      y: feetY,
      w: entity.bounds.halfWidth * 2,
      h: newHeight,
    };
    return !this._overlapsSolid(probe, b.layer);
  }

  /** @returns {boolean} true on success */
  resize(entity, newHeight) {
    if (!this.isHeadroomFree(entity, newHeight)) return false;
    entity.bounds.halfHeight = newHeight / 2;
    entity.bounds.offsetY = newHeight / 2;
    this._reindexBody(this._bodies.get(entity));
    return true;
  }

  /**
   * @returns {{found:true,edgeX:number,edgeY:number}|{found:false}|object|null}
   */
  findLedge(entity, facing, reach, probeHeight) {
    if (typeof entity === 'number') {
      return this._arena.findLedge(entity, facing, reach, probeHeight);
    }
    const b = this._bodies.get(entity);
    if (!b || !entity.bounds) return { found: false };
    const h = entity.bounds.halfHeight * 2;
    const midY = entity.position.y + h * 0.5;
    const topY = entity.position.y + probeHeight;
    const dir = facing >= 0 ? 1 : -1;
    const probeMinX = dir > 0
      ? entity.position.x + entity.bounds.halfWidth - EPS
      : entity.position.x - entity.bounds.halfWidth - reach;
    const probeMaxX = dir > 0
      ? entity.position.x + entity.bounds.halfWidth + reach
      : entity.position.x - entity.bounds.halfWidth + EPS;

    let best = null;
    for (const s of this._statics) {
      if (s.oneWay) continue;
      if (s.kind === 'slope') continue;
      if (dir > 0 && s.ledgeLeft === false) continue;
      if (dir < 0 && s.ledgeRight === false) continue;
      if (probeMaxX < s.x - EPS || probeMinX > s.x + s.w + EPS) continue;
      const top = s.y + s.h;
      if (top < midY || top > topY) continue;
      const above = { x: entity.position.x - entity.bounds.halfWidth, y: top, w: entity.bounds.halfWidth * 2, h };
      if (this._overlapsSolid(above, b.layer)) continue;
      if (!best || top > best.edgeY) best = { edgeX: s.x + s.w * (dir > 0 ? 0 : 1), edgeY: top };
    }
    if (!best) return { found: false };
    return { found: true, edgeX: best.edgeX, edgeY: best.edgeY };
  }

  /** @returns {{grounded:boolean,surface:string|null,slopeAngle:number,distanceToGround:number}} */
  getGroundInfo(entity) {
    const b = this._bodies.get(entity);
    if (!b || !entity.bounds) return { grounded: false, surface: null, slopeAngle: 0, distanceToGround: Infinity };
    const leftX = entity.position.x - entity.bounds.halfWidth;
    const rightX = entity.position.x + entity.bounds.halfWidth;
    const feet = { x: leftX, y: entity.position.y - this._groundProbe, w: entity.bounds.halfWidth * 2, h: this._groundProbe };
    let grounded = false;
    let surface = null;
    let slopeAngle = 0;
    let minDist = Infinity;

    for (const s of this._statics) {
      if (s.kind === 'box') {
        if (s.oneWay) continue;
        if (rightX <= s.x || leftX >= s.x + s.w) continue;
        const top = s.y + s.h;
        if (feet.y <= top + EPS && feet.y + feet.h >= top - EPS) {
          grounded = true;
          surface = s.surface;
          slopeAngle = 0;
          minDist = 0;
          break;
        }
        if (top <= entity.position.y + EPS) {
          minDist = Math.min(minDist, Math.max(0, entity.position.y - top));
        }
      } else if (s.kind === 'slope') {
        if (entity.position.x < s.x || entity.position.x > s.x + s.w) continue;
        const t = Math.max(0, Math.min(1, (entity.position.x - s.x) / (s.w || 1)));
        const top = s.direction === 'up-right' ? s.y + s.h * t : s.y + s.h * (1 - t);
        if (Math.abs(entity.position.y - top) <= this._groundProbe + 0.05) {
          grounded = true;
          surface = s.surface;
          const signedH = s.direction === 'up-right' ? s.h : -s.h;
          slopeAngle = Math.atan2(signedH, s.w || 1) * (180 / Math.PI);
          minDist = 0;
          break;
        }
        if (top <= entity.position.y + EPS) {
          minDist = Math.min(minDist, Math.max(0, entity.position.y - top));
        }
      }
    }
    return { grounded, surface, slopeAngle, distanceToGround: minDist };
  }

  // ---------- movement ----------

  /**
   * Swept, axis-separated move. X first, then Y.
   * @returns {{grounded:boolean,hitLeft:boolean,hitRight:boolean,hitCeiling:boolean,surface:string|null,impactSpeed:number}}
   */
  move(entity, dx, dy) {
    const b = this._bodies.get(entity);
    const out = { grounded: false, hitLeft: false, hitRight: false, hitCeiling: false, surface: null, impactSpeed: 0 };
    if (!b || !entity.bounds) { this._warn('move: bad entity'); return out; }

    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / this._maxStep));
    const sx = dx / steps, sy = dy / steps;

    for (let i = 0; i < steps; i++) {
      this._moveAxis(entity, b, sx, 0, out, 'x');
      this._moveAxis(entity, b, 0, sy, out, 'y');
    }

    const probe = { x: entity.position.x - entity.bounds.halfWidth,
                    y: entity.position.y - this._groundProbe,
                    w: entity.bounds.halfWidth * 2, h: this._groundProbe };
    for (const s of this._statics) {
      if (s.oneWay) continue;
      if (s.kind === 'box' && this._aabb(probe, s)) { out.grounded = true; out.surface = s.surface; break; }
    }
    return out;
  }

  /** Applies gravity to dynamic bodies and integrates through move(). */
  update(dt) {
    const c = Config.physics || {};
    const g = Math.abs(c.gravity ?? 22);
    const maxFall = Math.abs(c.maxFallSpeed ?? 18);
    for (const b of this._bodies.values()) {
      if (!b.dynamic || !b.gravity) continue;
      const e = b.entity;
      if (!e.velocity) e.velocity = { x: 0, y: 0 };
      e.velocity.y = Math.max(-maxFall, e.velocity.y - g * dt);
      this.move(e, e.velocity.x * dt, e.velocity.y * dt);
    }
  }

  /** Move pushed by dx if free. Returns actual dx moved. */
  tryPush(pusher, pushed, dx) {
    const b = this._bodies.get(pushed);
    if (!b || !pushed.bounds) return 0;
    const before = { x: pushed.position.x, y: pushed.position.y };
    const res = this.move(pushed, dx, 0);
    if (res.hitLeft || res.hitRight) {
      pushed.position.x = before.x; pushed.position.y = before.y;
      return 0;
    }
    return pushed.position.x - before.x;
  }

  dispose() {
    this._bodies.clear();
    this._statics.length = 0;
    this._staticById.clear();
    this._grid.clear();
  }

  // ---------- internals ----------

  _moveAxis(entity, b, dx, dy, out, axis) {
    if (dx === 0 && dy === 0) return;
    const e = entity;
    const beforeX = e.position.x, beforeY = e.position.y;
    e.position.x += dx; e.position.y += dy;
    const aabb = this._entityAABB(e);

    for (const s of this._statics) {
      if (s.oneWay && axis === 'y' && dy > 0) continue;
      if (!this._aabb(aabb, s)) continue;
      if (s.kind === 'slope') { this._resolveSlope(e, b, s, dx, dy, out); continue; }
      if (axis === 'x') {
        if (dx > 0) { e.position.x = s.x - e.bounds.halfWidth - EPS; out.hitRight = true; }
        else { e.position.x = s.x + s.w + e.bounds.halfWidth + EPS; out.hitLeft = true; }
      } else {
        if (dy > 0) { e.position.y = s.y - (e.bounds.offsetY + e.bounds.halfHeight) - EPS; out.hitCeiling = true; }
        else {
          e.position.y = s.y + s.h + EPS;
          out.grounded = true; out.surface = s.surface;
          if (e.velocity && e.velocity.y < 0) { out.impactSpeed = -e.velocity.y; e.velocity.y = 0; }
        }
      }
      aabb.x = e.position.x - e.bounds.halfWidth;
      aabb.y = e.position.y + e.bounds.offsetY - e.bounds.halfHeight;
    }

    for (const ob of this._bodies.values()) {
      if (ob === b || !ob.solid) continue;
      if (!(b.collidesWith & ob.layer) && !(ob.collidesWith & b.layer)) continue;
      const obb = this._entityAABB(ob.entity);
      if (!this._aabb(aabb, obb)) continue;
      if (axis === 'x') {
        if (dx > 0) { e.position.x = obb.x - e.bounds.halfWidth - EPS; out.hitRight = true; }
        else { e.position.x = obb.x + obb.w + e.bounds.halfWidth + EPS; out.hitLeft = true; }
      } else {
        if (dy > 0) { e.position.y = obb.y - (e.bounds.offsetY + e.bounds.halfHeight) - EPS; out.hitCeiling = true; }
        else {
          e.position.y = obb.y + obb.h + EPS;
          out.grounded = true;
          if (e.velocity && e.velocity.y < 0) { out.impactSpeed = -e.velocity.y; e.velocity.y = 0; }
        }
      }
      aabb.x = e.position.x - e.bounds.halfWidth;
      aabb.y = e.position.y + e.bounds.offsetY - e.bounds.halfHeight;
    }

    if (Math.abs(e.position.x - beforeX) < EPS && Math.abs(e.position.y - beforeY) < EPS && axis === 'y' && e.velocity) {
      e.velocity.y = 0;
    }
  }

  _resolveSlope(e, b, s, dx, dy, out) {
    const slope = s.direction === 'up-right' ? s.h / s.w : -s.h / s.w;
    const localX = e.position.x - s.x;
    const topY = s.direction === 'up-right'
      ? s.y + slope * Math.max(0, Math.min(s.w, localX))
      : s.y + s.h + slope * Math.max(0, Math.min(s.w, localX));
    const feetY = e.position.y;
    if (feetY < topY - 0.1) {
      e.position.y = topY;
      out.grounded = true; out.surface = s.surface;
      if (e.velocity && e.velocity.y < 0) e.velocity.y = 0;
    }
  }

  _entityAABB(e) {
    const hw = e.bounds.halfWidth, hh = e.bounds.halfHeight, oy = e.bounds.offsetY;
    return { x: e.position.x - hw, y: e.position.y + oy - hh, w: hw * 2, h: hh * 2 };
  }

  _aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  _overlapsSolid(box) {
    for (const s of this._statics) {
      if (s.oneWay) continue;
      if (s.kind === 'box' && this._aabb(box, s)) return true;
    }
    return false;
  }

  _rayBox(ox, oy, dx, dy, maxT, bx, by, bw, bh) {
    const invx = dx !== 0 ? 1 / dx : Infinity;
    const invy = dy !== 0 ? 1 / dy : Infinity;
    const t1 = (bx - ox) * invx, t2 = (bx + bw - ox) * invx;
    const t3 = (by - oy) * invy, t4 = (by + bh - oy) * invy;
    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax < 0 || tmin > tmax || tmin > maxT) return null;
    return tmin >= 0 ? tmin : 0;
  }

  _reindexBody(b) {
    this._deindexBody(b);
    const a = this._entityAABB(b.entity);
    const cells = this._cellsFor(a);
    for (const k of cells) {
      if (!this._grid.has(k)) this._grid.set(k, new Set());
      this._grid.get(k).add(b);
    }
  }

  _deindexBody(b) {
    for (const set of this._grid.values()) set.delete(b);
  }

  _cellsFor(a) {
    const s = this._cellSize, out = [];
    const x0 = Math.floor(a.x / s), x1 = Math.floor((a.x + a.w) / s);
    const y0 = Math.floor(a.y / s), y1 = Math.floor((a.y + a.h) / s);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push(`${x},${y}`);
    return out;
  }

  _warn(msg) {
    if (!this._warned) { console.warn(`[PhysicsSystem] ${msg}`); this._warned = true; }
    return null;
  }
}
