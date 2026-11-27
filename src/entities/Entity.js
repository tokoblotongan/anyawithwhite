/**
 * Base class for all world entities (player, props, platforms).
 * Tracks a root THREE.Group and disposable GPU resources.
 */
import * as THREE from 'three';

export class Entity {
  /**
   * @param {string} id
   */
  constructor(id = 'entity') {
    this.id = id;
    this.group = new THREE.Group();
    this._disposables = [];
  }

  /**
   * Track a geometry, material, or texture for disposal.
   * @template T
   * @param {T} resource
   * @returns {T}
   */
  track(resource) {
    if (resource) {
      this._disposables.push(resource);
    }
    return resource;
  }

  /**
   * Fixed-timestep logic hook.
   * @param {number} _dt
   */
  fixedUpdate(_dt) {}

  /**
   * Visual synchronization hook.
   * @param {number} _dt
   */
  sync(_dt) {}

  /**
   * Free tracked GPU geometries, materials, and textures.
   */
  dispose() {
    for (const d of this._disposables) {
      d.dispose?.();
    }
    this._disposables.length = 0;
  }
}
