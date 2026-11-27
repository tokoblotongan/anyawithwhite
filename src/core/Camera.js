/**
 * 2.5D side-scrolling PerspectiveCamera with narrow cinematic FOV,
 * smooth exponential follow, facing look-ahead, and depth-layer parallax.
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

    this._currentX = this.targetX + Config.camera.lookAheadX;
    this._currentY = this.targetY + Config.camera.heightOffset;
    this._currentLookAhead = Config.camera.lookAheadX;
    this._lookTarget = new THREE.Vector3();

    this._parallaxLayers = {
      foreground: null,
      farBackground: null,
      backdrop: null,
    };

    this._syncTransform();

    this.eventBus.on('player:moved', ({ x, y, facing }) => {
      this.targetX = x;
      this.targetY = y;
      this.facing = facing;
    });

    this.eventBus.on('player:reset', ({ x, y, facing }) => {
      this.snapTo(x, y, facing);
    });

    this.eventBus.on('player:respawned', ({ x, y, facing }) => {
      this.snapTo(x, y, facing);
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
    });
  }

  /**
   * Register background/foreground layer groups for parallax scrolling.
   * @param {object} layers
   */
  setParallaxLayers({ foreground, farBackground, backdrop }) {
    this._parallaxLayers.foreground = foreground || null;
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
    this._currentLookAhead = Config.camera.lookAheadX * facing;
    this._currentX = x + this._currentLookAhead;
    this._currentY = y + Config.camera.heightOffset;
    this._syncTransform();
  }

  /**
   * Smoothly update camera position and parallax layers.
   * @param {number} dt
   */
  update(dt) {
    const desiredLookAhead = Config.camera.lookAheadX * this.facing;
    this._currentLookAhead = THREE.MathUtils.damp(
      this._currentLookAhead,
      desiredLookAhead,
      Config.camera.lookAheadSmooth,
      dt
    );

    const desiredX = this.targetX + this._currentLookAhead;
    const desiredY = this.targetY + Config.camera.heightOffset;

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
      Config.camera.heightOffset +
      Config.camera.lookAtHeightOffset;
    this._lookTarget.set(this._currentX, lookAtY, 0);
    this.instance.lookAt(this._lookTarget);

    if (this._parallaxLayers.foreground) {
      this._parallaxLayers.foreground.position.x =
        -this._currentX * Config.camera.foregroundParallax;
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
