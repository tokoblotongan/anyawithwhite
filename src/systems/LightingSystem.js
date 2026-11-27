/**
 * Atmospheric cool lighting rig:
 * ambient + hemisphere fill, one hard upper-left key shadow caster,
 * a thin cool rim light behind Anya for silhouette separation,
 * and a flickering cool overhead lamp. Red jacket (#B8474B) stays the only warm color.
 */
import * as THREE from 'three';
import { Config } from '../core/Config.js';

export class LightingSystem {
  /**
   * @param {THREE.Scene} scene
   * @param {import('../core/EventBus.js').EventBus} eventBus
   * @param {boolean} isSoftwareGl
   */
  constructor(scene, eventBus, isSoftwareGl = false) {
    this.scene = scene;
    this.eventBus = eventBus;
    this.playerX = Config.player.spawnX;
    this.playerY = Config.player.spawnY;

    const l = Config.light;

    this.ambient = new THREE.AmbientLight(l.ambientColor, l.ambientIntensity);
    scene.add(this.ambient);

    this.hemi = new THREE.HemisphereLight(l.hemiSkyColor, l.hemiGroundColor, l.hemiIntensity);
    scene.add(this.hemi);

    // One hard key light from upper-left casting PCFSoft/PCF shadows
    const mapSize = isSoftwareGl ? l.shadowMapSizeSoftware : l.shadowMapSize;
    this.dirLight = new THREE.DirectionalLight(l.dirColor, l.dirIntensity);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(mapSize, mapSize);
    this.dirLight.shadow.bias = l.shadowBias;
    this.dirLight.shadow.normalBias = l.shadowNormalBias;
    this.dirLight.shadow.radius = l.shadowRadius;
    this._updateShadowFrustum();
    scene.add(this.dirLight);
    scene.add(this.dirLight.target);

    // Thin cool rim light behind character to separate dark silhouette from background
    this.rimLight = new THREE.DirectionalLight(l.rimColor, l.rimIntensity);
    this.rimLight.castShadow = false;
    scene.add(this.rimLight);
    scene.add(this.rimLight.target);

    // Flickering overhead cool cyan-silver lamp
    this.lamp = new THREE.PointLight(l.lampColor, l.lampIntensity, l.lampDistance, l.lampDecay);
    this.lamp.position.set(l.lampPosX, l.lampPosY, l.lampPosZ);
    scene.add(this.lamp);

    this._bulbMaterial = null;
    this._updateTrackedLightPositions();

    this.eventBus.on('player:moved', (p) => {
      this.playerX = p.position?.x ?? p.x ?? 0;
      this.playerY = p.position?.y ?? p.y ?? 0;
    });

    this.eventBus.on('level:reset', (p = {}) => {
      this.playerX = p.x ?? Config.player.spawnX;
      this.playerY = p.y ?? Config.player.spawnY;
      this._updateTrackedLightPositions();
    });

    this.eventBus.on('player:respawned', (p = {}) => {
      this.playerX = p.x ?? Config.player.spawnX;
      this.playerY = p.y ?? Config.player.spawnY;
      this._updateTrackedLightPositions();
    });

    this.eventBus.on('config:changed', () => {
      this.syncConfig();
    });
  }

  /**
   * Register physical lamp bulb material so its emissive tracks flicker.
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
    cam.far = 48;
    cam.updateProjectionMatrix();
  }

  _updateTrackedLightPositions() {
    const l = Config.light;
    this.dirLight.target.position.set(this.playerX + 1.0, this.playerY + 0.5, 0);
    this.dirLight.position.set(
      this.playerX + 1.0 + l.dirOffsetX,
      this.playerY + 0.5 + l.dirOffsetY,
      l.dirOffsetZ
    );
    this.dirLight.target.updateMatrixWorld();

    this.rimLight.target.position.set(this.playerX, this.playerY + 0.75, 0);
    this.rimLight.position.set(
      this.playerX + l.rimOffsetX,
      this.playerY + 0.75 + l.rimOffsetY,
      l.rimOffsetZ
    );
    this.rimLight.target.updateMatrixWorld();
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

    this.rimLight.color.setHex(l.rimColor);
    this.rimLight.intensity = l.rimIntensity;

    this.lamp.color.setHex(l.lampColor);
    this.lamp.distance = l.lampDistance;
    this.lamp.decay = l.lampDecay;
    this.lamp.position.set(l.lampPosX, l.lampPosY, l.lampPosZ);
  }

  update(elapsedTime) {
    this._updateTrackedLightPositions();

    const l = Config.light;
    const t = elapsedTime * l.lampFlickerSpeed;
    const wave =
      Math.sin(t) * 0.45 +
      Math.sin(t * 2.37 + 1.2) * 0.35 +
      Math.sin(t * 5.13 + 2.7) * 0.2;
    const stutter = Math.sin(elapsedTime * 1.9) > 0.92 ? -0.45 : 0;
    const factor = Math.max(0.2, 1.0 + (wave * 0.5 + stutter) * l.lampFlickerAmount);

    this.lamp.intensity = l.lampIntensity * factor;
    if (this._bulbMaterial) {
      this._bulbMaterial.emissiveIntensity = 1.45 * factor;
    }
  }
}
