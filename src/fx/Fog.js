/**
 * Configures and updates scene FogExp2 matched to the background color.
 */
import * as THREE from 'three';
import { Config } from '../core/Config.js';

export class Fog {
  /**
   * @param {THREE.Scene} scene
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(scene, eventBus) {
    this.scene = scene;
    this.eventBus = eventBus;

    const color = new THREE.Color(Config.fog.color);
    this.scene.background = color.clone();
    this.instance = new THREE.FogExp2(Config.fog.color, Config.fog.density);
    this.scene.fog = this.instance;

    this.eventBus.on('config:changed', () => {
      this.syncConfig();
    });
  }

  /**
   * Apply current Config.fog values to the scene fog and background.
   */
  syncConfig() {
    this.instance.color.setHex(Config.fog.color);
    this.instance.density = Config.fog.density;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(Config.fog.color);
    }
  }
}
