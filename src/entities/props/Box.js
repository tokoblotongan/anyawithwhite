/**
 * Pushable/pullable composite slate-and-steel crate entity.
 * Manages its own physics bounding box, vertical settling, and visual sync.
 */
import * as THREE from 'three';
import { Config } from '../../core/Config.js';
import { Entity } from '../Entity.js';

export class Box extends Entity {
  /**
   * @param {{ x: number, y: number, size: number }} spawnCfg
   * @param {{ boxMain: THREE.Material, boxTrim: THREE.Material }} materials
   */
  constructor(spawnCfg, materials) {
    const half = spawnCfg.size * 0.5;
    super({
      id: 'pushBox',
      type: 'box',
      x: spawnCfg.x,
      y: spawnCfg.y,
      halfWidth: half,
      halfHeight: half,
      offsetY: half,
    });
    this.spawnX = spawnCfg.x;
    this.spawnY = spawnCfg.y;
    this.size = spawnCfg.size;
    this.x = spawnCfg.x;
    this.y = spawnCfg.y;
    this.vx = 0;
    this.vy = 0;
    this.grounded = true;

    this._buildMesh(materials);
    this.sync();
  }

  get minX() {
    return this.x - this.size * 0.5;
  }

  get maxX() {
    return this.x + this.size * 0.5;
  }

  get minY() {
    return this.y;
  }

  get maxY() {
    return this.y + this.size;
  }

  _buildMesh(materials) {
    const s = this.size;
    const coreGeo = this.track(new THREE.BoxGeometry(s * 0.94, s * 0.94, s * 0.94));
    const core = new THREE.Mesh(coreGeo, materials.boxMain);
    core.castShadow = true;
    core.receiveShadow = true;
    this.group.add(core);

    const railThick = 0.09;
    const edgeGeoX = this.track(new THREE.BoxGeometry(s, railThick, railThick));
    const edgeGeoY = this.track(new THREE.BoxGeometry(railThick, s, railThick));
    const edgeGeoZ = this.track(new THREE.BoxGeometry(railThick, railThick, s));

    const off = s * 0.5 - railThick * 0.5;
    for (const sy of [-off, off]) {
      for (const sz of [-off, off]) {
        const rx = new THREE.Mesh(edgeGeoX, materials.boxTrim);
        rx.position.set(0, sy, sz);
        rx.castShadow = true;
        this.group.add(rx);
      }
    }
    for (const sx of [-off, off]) {
      for (const sz of [-off, off]) {
        const ry = new THREE.Mesh(edgeGeoY, materials.boxTrim);
        ry.position.set(sx, 0, sz);
        ry.castShadow = true;
        this.group.add(ry);
      }
    }
    for (const sx of [-off, off]) {
      for (const sy of [-off, off]) {
        const rz = new THREE.Mesh(edgeGeoZ, materials.boxTrim);
        rz.position.set(sx, sy, 0);
        rz.castShadow = true;
        this.group.add(rz);
      }
    }

    const braceGeo = this.track(new THREE.BoxGeometry(s * 1.12, 0.07, 0.04));
    for (const sz of [-s * 0.47, s * 0.47]) {
      const brace = new THREE.Mesh(braceGeo, materials.boxTrim);
      brace.position.set(0, 0, sz);
      brace.rotation.z = Math.PI * 0.25;
      this.group.add(brace);
    }
  }

  reset() {
    this.x = this.spawnX;
    this.y = this.spawnY;
    this.position.set(this.x, this.y, 0);
    this.prevPosition.copy(this.position);
    this.vx = 0;
    this.vy = 0;
    this.grounded = true;
    this.sync();
  }

  /**
   * Step vertical gravity and floor settling against static solids.
   * @param {number} dt
   * @param {Array} solids
   */
  stepVertical(dt, solids) {
    this.x = this.position.x;
    this.y = this.position.y;
    const g = -Math.abs(Config.physics.gravity);
    const maxFall = -Math.abs(Config.physics.maxFallSpeed);
    this.vy = Math.max(maxFall, this.vy + g * dt);
    let nextY = this.y + this.vy * dt;
    const bMinX = this.x - this.size * 0.5 + 0.01;
    const bMaxX = this.x + this.size * 0.5 - 0.01;

    this.grounded = false;
    for (const c of solids) {
      if (bMaxX <= c.minX || bMinX >= c.maxX) continue;
      if (this.vy <= 0 && this.y >= c.maxY - 0.05 && nextY <= c.maxY) {
        nextY = c.maxY;
        this.vy = 0;
        this.grounded = true;
      }
    }
    this.y = nextY;
    this.position.set(this.x, this.y, 0);

    if (this.y < Config.arena.pitY) {
      this.reset();
    }
  }

  sync() {
    this.x = this.position.x;
    this.y = this.position.y;
    this.group.position.set(this.x, this.y + this.size * 0.5, 0);
  }
}
