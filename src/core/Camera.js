/**
 * 2.5D side-scrolling PerspectiveCamera framed so Anya reads at ~30% screen height,
 * with smooth exponential follow, look_ahead, and multi-layer depth parallax.
 */
import * as THREE from 'three';
import { Config } from './Config.js';

export class Camera {
  /**
   * @param {import('./EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this.eventBus = eventBus;

    this.instance = new THREE.PerspectiveCamera(
      Config.camera.fov,
      window.innerWidth / window.innerHeight,
      Config.camera.near,
      Config.camera.far
    );

    this.targetX = Config.player.spawnX;
    this.targetY = Config.player.spawnY;
    this.facing = 1;

    this._currentLookAhead = Config.camera.look_ahead;
    this._currentX = this.targetX + this._currentLookAhead;
    this._currentY = this.targetY + Config.camera.height;
    this._lookTarget = new THREE.Vector3();

    this._parallaxLayers = {
      foreground: null,
      midBackground: null,
      farBackground: null,
      backdrop: null,
    };

    this._syncTransform();

    this.eventBus.on('player:moved', (p) => {
      this.targetX = p.position?.x ?? p.x ?? 0;
      this.targetY = p.position?.y ?? p.y ?? 0;
      if (p.facing != null) this.facing = p.facing;
    });

    this.eventBus.on('level:reset', (p = {}) => {
      this.snapTo(p.x ?? Config.player.spawnX, p.y ?? Config.player.spawnY, p.facing ?? 1);
    });

    this.eventBus.on('player:respawned', (p = {}) => {
      this.snapTo(p.x ?? Config.player.spawnX, p.y ?? Config.player.spawnY, p.facing ?? 1);
    });

    this.eventBus.on('renderer:resized', ({ width, height }) => {
      this.instance.aspect = width / height;
      this.instance.updateProjectionMatrix();
    });

    this.eventBus.on('config:changed', () => {
      if (this.instance.fov !== Config.camera.fov) {
        this.instance.fov = Config.camera.fov;
        this.instance.updateProjectionMatrix();
      }
      this._syncTransform();
    });
  }

  /** @returns {number} */
  get currentX() {
    return this._currentX;
  }

  /** @returns {number} */
  get currentY() {
    return this._currentY;
  }

  /**
   * Register background/foreground layer groups for parallax scrolling.
   * @param {object} layers
   */
  setParallaxLayers({ foreground, midBackground, farBackground, backdrop }) {
    this._parallaxLayers.foreground = foreground || null;
    this._parallaxLayers.midBackground = midBackground || null;
    this._parallaxLayers.farBackground = farBackground || null;
    this._parallaxLayers.backdrop = backdrop || null;
  }

  /**
   * Immediately snap camera to player target without damping.
   * @param {number} x
   * @param {number} y
   * @param {number} facing
   */
  snapTo(x, y, facing = 1) {
    this.targetX = x;
    this.targetY = y;
    this.facing = facing;
    this._currentLookAhead = Config.camera.look_ahead * facing;
    this._currentX = x + this._currentLookAhead;
    this._currentY = y + Config.camera.height;
    this._syncTransform();
  }

  /**
   * Smoothly update camera position and parallax layers.
   * @param {number} dt
   */
  update(dt) {
    const desiredLookAhead = Config.camera.look_ahead * this.facing;
    this._currentLookAhead = THREE.MathUtils.damp(
      this._currentLookAhead,
      desiredLookAhead,
      Config.camera.lookAheadSmooth,
      dt
    );

    const desiredX = this.targetX + this._currentLookAhead;
    const desiredY = this.targetY + Config.camera.height;

    this._currentX = THREE.MathUtils.damp(
      this._currentX,
      desiredX,
      Config.camera.smoothX,
      dt
    );
    this._currentY = THREE.MathUtils.damp(
      this._currentY,
      desiredY,
      Config.camera.smoothY,
      dt
    );

    this._syncTransform();
  }

  _syncTransform() {
    this.instance.position.set(
      this._currentX,
      this._currentY,
      Config.camera.distance
    );

    const lookAtY =
      this._currentY -
      Config.camera.height +
      Config.camera.lookAtHeight;
    this._lookTarget.set(this._currentX, lookAtY, 0);
    this.instance.lookAt(this._lookTarget);

    if (this._parallaxLayers.foreground) {
      this._parallaxLayers.foreground.position.x =
        -this._currentX * Config.camera.foregroundParallax;
    }
    if (this._parallaxLayers.midBackground) {
      this._parallaxLayers.midBackground.position.x =
        -this._currentX * Config.camera.midParallax;
    }
    if (this._parallaxLayers.farBackground) {
      this._parallaxLayers.farBackground.position.x =
        -this._currentX * Config.camera.farParallax;
    }
    if (this._parallaxLayers.backdrop) {
      this._parallaxLayers.backdrop.position.x = this._currentX;
    }
  }
}
