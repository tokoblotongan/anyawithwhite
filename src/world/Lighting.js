/**
 * Atmospheric night lighting rig: ambient fill, hemisphere sky/ground gradient,
 * player-tracking directional moonlight shadow caster, and flickering overhead lamp.
 */
import * as THREE from 'three';
import { Config } from '../core/Config.js';

export class Lighting {
  /**
   * @param {THREE.Scene} scene
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(scene, eventBus) {
    this.scene = scene;
    this.eventBus = eventBus;
    this.playerX = Config.player.spawnX;
    this.playerY = Config.player.spawnY;

    const l = Config.light;

    this.ambient = new THREE.AmbientLight(l.ambientColor, l.ambientIntensity);
    scene.add(this.ambient);

    this.hemi = new THREE.HemisphereLight(
      l.hemiSkyColor,
      l.hemiGroundColor,
      l.hemiIntensity
    );
    scene.add(this.hemi);

    // Primary shadow-casting moonlight
    this.dirLight = new THREE.DirectionalLight(l.dirColor, l.dirIntensity);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(l.shadowMapSize, l.shadowMapSize);
    this.dirLight.shadow.bias = l.shadowBias;
    this.dirLight.shadow.normalBias = l.shadowNormalBias;
    this.dirLight.shadow.radius = l.shadowRadius;
    this._updateShadowFrustum();
    scene.add(this.dirLight);
    scene.add(this.dirLight.target);

    // Overhead flickering lamp pool
    this.lamp = new THREE.PointLight(
      l.lampColor,
      l.lampIntensity,
      l.lampDistance,
      l.lampDecay
    );
    this.lamp.position.set(l.lampPosX, l.lampPosY, l.lampPosZ);
    scene.add(this.lamp);

    this._bulbMaterial = null;

    this._updateDirLightPosition();

    this.eventBus.on('player:moved', ({ x, y }) => {
      this.playerX = x;
      this.playerY = y;
    });

    this.eventBus.on('player:reset', ({ x, y }) => {
      this.playerX = x;
      this.playerY = y;
      this._updateDirLightPosition();
    });

    this.eventBus.on('player:respawned', ({ x, y }) => {
      this.playerX = x;
      this.playerY = y;
      this._updateDirLightPosition();
    });

    this.eventBus.on('config:changed', () => {
      this.syncConfig();
    });
  }

  /**
   * Register the physical lamp bulb material so its emissive tracks flicker.
   * @param {THREE.MeshStandardMaterial} mat
   */
  setLampBulbMaterial(mat) {
    this._bulbMaterial = mat;
  }

  _updateShadowFrustum() {
    const b = Config.light.shadowBounds;
    const cam = this.dirLight.shadow.camera;
    cam.left = -b;
    cam.right = b;
    cam.top = b;
    cam.bottom = -b;
    cam.near = 1;
    cam.far = 55;
    cam.updateProjectionMatrix();
  }

  _updateDirLightPosition() {
    const l = Config.light;
    this.dirLight.target.position.set(this.playerX + 1.5, this.playerY + 0.5, 0);
    this.dirLight.position.set(
      this.playerX + 1.5 + l.dirOffsetX,
      this.playerY + 0.5 + l.dirOffsetY,
      l.dirOffsetZ
    );
    this.dirLight.target.updateMatrixWorld();
  }

  syncConfig() {
    const l = Config.light;
    this.ambient.color.setHex(l.ambientColor);
    this.ambient.intensity = l.ambientIntensity;

    this.hemi.color.setHex(l.hemiSkyColor);
    this.hemi.groundColor.setHex(l.hemiGroundColor);
    this.hemi.intensity = l.hemiIntensity;

    this.dirLight.color.setHex(l.dirColor);
    this.dirLight.intensity = l.dirIntensity;
    this.dirLight.shadow.bias = l.shadowBias;
    this.dirLight.shadow.normalBias = l.shadowNormalBias;
    this.dirLight.shadow.radius = l.shadowRadius;
    this._updateShadowFrustum();

    this.lamp.color.setHex(l.lampColor);
    this.lamp.distance = l.lampDistance;
    this.lamp.decay = l.lampDecay;
    this.lamp.position.set(l.lampPosX, l.lampPosY, l.lampPosZ);
  }

  /**
   * Update directional shadow anchor and subtle fluorescent lamp flicker.
   * @param {number} elapsedTime
   */
  update(elapsedTime) {
    this._updateDirLightPosition();

    const l = Config.light;
    const t = elapsedTime * l.lampFlickerSpeed;
    // Layered organic flicker with occasional brief dip
    const wave =
      Math.sin(t) * 0.45 +
      Math.sin(t * 2.37 + 1.2) * 0.35 +
      Math.sin(t * 5.13 + 2.7) * 0.2;
    const stutter = Math.sin(elapsedTime * 1.9) > 0.92 ? -0.45 : 0;
    const factor = Math.max(0.2, 1.0 + (wave * 0.5 + stutter) * l.lampFlickerAmount);

    this.lamp.intensity = l.lampIntensity * factor;
    if (this._bulbMaterial) {
      this._bulbMaterial.emissiveIntensity = 1.6 * factor;
    }
  }
}
