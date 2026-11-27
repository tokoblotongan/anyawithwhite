/**
 * Fragile wooden bridge plank that shakes under load, breaks after a timer,
 * falls into the pit, and respawns cleanly.
 */
import * as THREE from 'three';
import { Config } from '../../core/Config.js';
import { Entity } from '../Entity.js';

export class FragilePlank extends Entity {
  /**
   * @param {number} index
   * @param {{ x: number, width: number, topY: number, height: number }} cfg
   * @param {{ plank: THREE.Material, steel: THREE.Material }} materials
   */
  constructor(index, cfg, materials) {
    super(`plank_${index}`);
    this.index = index;
    this.minX = cfg.x;
    this.maxX = cfg.x + cfg.width;
    this.baseMinY = cfg.topY - cfg.height;
    this.baseMaxY = cfg.topY;
    this.minY = this.baseMinY;
    this.maxY = this.baseMaxY;
    this.ledgeLeft = true;
    this.ledgeRight = true;

    this.state = 'intact';
    this.timer = 0;
    this.yOffset = 0;
    this.vy = 0;
    this.rotZ = 0;
    this.shakePhase = index * 1.7;
    this.baseY = cfg.topY - cfg.height * 0.5;

    this._buildMesh(cfg, materials);
    this.sync();
  }

  _buildMesh(cfg, materials) {
    const depth = Config.arena.platformDepth;
    this.group.position.set(cfg.x + cfg.width * 0.5, this.baseY, 0);

    const plankGeo = this.track(new THREE.BoxGeometry(cfg.width, cfg.height, depth * 0.78));
    this.plankMat = this.track(materials.plank.clone());
    this.plankMesh = new THREE.Mesh(plankGeo, this.plankMat);
    this.plankMesh.castShadow = true;
    this.plankMesh.receiveShadow = true;
    this.group.add(this.plankMesh);

    const bracketGeo = this.track(new THREE.BoxGeometry(0.12, cfg.height + 0.03, depth * 0.8));
    const bL = new THREE.Mesh(bracketGeo, materials.steel);
    bL.position.x = -cfg.width * 0.5 + 0.08;
    this.group.add(bL);

    const bR = new THREE.Mesh(bracketGeo, materials.steel);
    bR.position.x = cfg.width * 0.5 - 0.08;
    this.group.add(bR);
  }

  reset() {
    this.state = 'intact';
    this.timer = 0;
    this.yOffset = 0;
    this.vy = 0;
    this.rotZ = 0;
    this.minY = this.baseMinY;
    this.maxY = this.baseMaxY;
    this.sync();
  }

  /**
   * Accumulate structural stress when loaded by Anya.
   * @param {number} dt
   * @param {number} multiplier
   */
  stress(dt, multiplier) {
    if (this.state !== 'intact') return;
    this.timer += dt * multiplier;
    if (this.timer >= Config.arena.plankBreakTime) {
      this.state = 'fallen';
      this.timer = 0;
      this.vy = -0.6;
    }
  }

  fixedUpdate(dt) {
    if (this.state === 'intact') {
      if (this.timer > 0) {
        const ratio = Math.min(1, this.timer / Config.arena.plankBreakTime);
        this.shakePhase += dt * (28 + ratio * 24);
        this.rotZ = Math.sin(this.shakePhase) * 0.045 * ratio;
        this.yOffset = -0.025 * ratio;
      } else {
        this.rotZ = 0;
        this.yOffset = 0;
      }
    } else if (this.state === 'fallen') {
      this.vy += Config.arena.plankFallGravity * dt;
      this.yOffset += this.vy * dt;
      this.rotZ += dt * (this.index % 2 === 0 ? 1.4 : -1.4);
      this.timer += dt;
      if (this.timer >= Config.arena.plankRespawnTime) {
        this.reset();
      }
    }
  }

  sync() {
    this.group.position.y = this.baseY + this.yOffset;
    this.group.rotation.z = this.rotZ;
    this.plankMat.color.setHex(
      this.state === 'fallen' || this.timer > Config.arena.plankBreakTime * 0.55
        ? Config.colors.plankBroken
        : 0xffffff
    );
    this.group.visible = this.yOffset > -12;
  }
}
