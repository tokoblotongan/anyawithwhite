// Base class for all game entities. Owns identity, transform, velocity, AABB bounds,
// interpolation helpers, and lifecycle hooks.
import * as THREE from 'three';

/** Base entity. Position is feet center. AABB center is position.y + bounds.offsetY. */
export class Entity {
  /**
   * @param {object|string} config Level/data config (or legacy string id).
   */
  constructor(config = {}) {
    const cfg = typeof config === 'string' ? { id: config } : (config || {});
    this.id = cfg.id ?? `${cfg.type ?? 'entity'}_${Entity.nextId++}`;
    this.type = cfg.type ?? 'entity';

    /** @type {THREE.Vector3} feet center */
    this.position = new THREE.Vector3(cfg.x ?? 0, cfg.y ?? 0, cfg.z ?? 0);

    /** @type {THREE.Vector3} previous fixed-step position for interpolation */
    this.prevPosition = this.position.clone();

    /** @type {THREE.Vector2} gameplay velocity on x/y */
    this.velocity = new THREE.Vector2(0, 0);

    /** AABB bounds: halfWidth, halfHeight, offsetY from feet to center. */
    this.bounds = {
      halfWidth: cfg.halfWidth ?? 0,
      halfHeight: cfg.halfHeight ?? 0,
      offsetY: cfg.offsetY ?? 0
    };

    /** @deprecated Legacy root visual group for prop/platform subclasses. */
    this.group = new THREE.Group();
    /** @deprecated Legacy GPU disposable tracker. */
    this._disposables = [];
  }

  /**
   * @deprecated Legacy GPU resource tracker for prop/platform subclasses.
   * @param {any} resource
   */
  track(resource) {
    if (resource) {
      this._disposables.push(resource);
    }
    return resource;
  }

  /** Called once after construction. */
  init(game) {}

  /** Fixed-step update. */
  update(dt) {}

  /** Interpolated render update. */
  render(alpha) {}

  /** @deprecated Legacy fixed-step hook for prop subclasses. */
  fixedUpdate(_dt) {}

  /** @deprecated Legacy visual sync hook for prop subclasses. */
  sync(_dt) {}

  /** Release listeners/resources. */
  dispose() {
    for (const d of this._disposables) {
      d.dispose?.();
    }
    this._disposables.length = 0;
  }

  /** Copy current position into prevPosition. */
  storePrevious() {
    this.prevPosition.copy(this.position);
  }

  /**
   * Get interpolated position between prevPosition and position.
   * @param {number} alpha 0..1
   * @param {THREE.Vector3} [target]
   * @returns {THREE.Vector3}
   */
  getInterpolatedPosition(alpha, target = null) {
    const out = target ?? new THREE.Vector3();
    out.lerpVectors(this.prevPosition, this.position, alpha);
    return out;
  }
}

Entity.nextId = 0;
