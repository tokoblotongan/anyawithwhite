/**
 * CutoutRig — 2D cut-out puppet rig rendered inside the 3D scene (no GLB).
 *
 * Source of truth for the parts hierarchy, pivots and layer ordering:
 *   public/assets/characters/anya/anya_parts.json
 * Side view, faces +X by default; mirroring is root.scale.x = -1.
 * Root origin = feet center (matches Entity.position).
 */
import * as THREE from 'three';
import { Config } from '../../core/Config.js';
import { FaceController } from './FaceController.js';
import { buildPartMesh, attachDepthMaterial } from './rig/PartFactory.js';
import { applyRim } from './rig/RigMaterials.js';
import { computeJointLayout } from './rig/rigLayout.js';
import { DampedSpring } from './DampedSpring.js';

export class CutoutRig {
  /** @param {THREE.Scene} scene @param {object} [cfgOverride] */
  constructor(scene, cfgOverride) {
    this.scene = scene;
    this.cfg = cfgOverride || Config.rig;
    this.root = new THREE.Group();
    this.root.name = 'AnyaRigRoot';
    this.parts = new Map();
    this.joints = {};
    this.springs = new Map();
    this._warned = new Set();
    this._infoLogged = false;
    this._facing = 1;
    const turnDur = Config.animation?.turnDuration ?? 0.12;
    this._facingAnim = { t: turnDur, from: 1, to: 1, duration: turnDur };
    this._variant = null;
    this._groundY = 0;
    this._debug = { pivots: false, dots: [] };
    this._face = null;
    this._loader = new THREE.TextureLoader();
    this._hipsGroup = new THREE.Group();
    this._hipsGroup.name = 'hips';
    this.root.add(this._hipsGroup);
    scene.add(this.root);
    this._contactShadow = this._buildContactShadow();
    this.root.add(this._contactShadow);
  }

  /** @param {object} manifest parsed anya_parts.json */
  buildFromManifest(manifest) {
    this.manifest = manifest;
    const cfg = this.cfg;
    const warn = (m) => this._warn(m);

    if (!cfg.loadArt && !this._infoLogged) {
      this._infoLogged = true;
      console.info('[CutoutRig] loadArt is false; using placeholder shapes.');
    }

    const layout = computeJointLayout(manifest, cfg.pixelsPerMeter, cfg.zSpacing);
    this.layout = layout;

    for (const part of manifest.parts) {
      const lp = layout.parts[part.name];
      const mesh = buildPartMesh(part, cfg, this._loader, warn, lp);
      attachDepthMaterial(mesh);
      applyRim(mesh.material, cfg);
      mesh.visible = !this._isVariantHidden(part.name);
      this.parts.set(part.name, mesh);
      if (!lp?.parentPart) {
        this._hipsGroup.add(mesh);
      }
    }

    // Parent-child hierarchy using resolved part names
    for (const part of manifest.parts) {
      const lp = layout.parts[part.name];
      if (lp?.parentPart) {
        const parentMesh = this.parts.get(lp.parentPart);
        const child = this.parts.get(part.name);
        if (parentMesh && child) parentMesh.add(child);
      }
    }

    // Joints: expose root, hipsGroup, and part meshes
    this.joints.root = this.root;
    this.joints.hips = this._hipsGroup;
    for (const [jointName, def] of Object.entries(manifest.joints || {})) {
      if (jointName === 'root' || jointName === 'hips') continue;
      const mesh = this.parts.get(def.part);
      if (mesh) this.joints[jointName] = mesh;
    }

    // Face controller
    this._face = new FaceController(this._faceMeshes(), this.cfg);

    // Spring parts
    for (const [name, s] of Object.entries(manifest.springParts || {})) {
      const mesh = this.parts.get(name);
      if (mesh) {
        this.springs.set(name, {
          spring: new DampedSpring(0, this.cfg.springStiffness, this.cfg.springDamping),
          mesh,
          def: s
        });
      }
    }

    // Debug pivot dots (hidden unless enabled)
    for (const joint of Object.values(this.joints)) {
      if (!joint || joint === this.root) continue;
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff00ff })
      );
      dot.visible = false;
      joint.add(dot);
      this._debug.dots.push(dot);
    }
    return this;
  }

  // ---------- public API ----------

  /** @param {number} dir 1 or -1 */
  setFacing(dir) {
    const target = dir >= 0 ? 1 : -1;
    if (target === this._facing) return;
    const duration = Config.animation?.turnDuration ?? 0.12;
    this._facingAnim = { t: 0, from: this.root.scale.x, to: target, duration };
    this._facing = target;
  }

  /** Reset all joint rotations to 0, all scales to 1, and restore A-pose bind layout. */
  resetToBindPose() {
    const turnDur = Config.animation?.turnDuration ?? 0.12;
    this._facing = 1;
    this._facingAnim = { t: turnDur, from: 1, to: 1, duration: turnDur };
    this.root.scale.set(1, 1, 1);

    this._hipsGroup.position.set(0, 0, 0);
    this._hipsGroup.rotation.set(0, 0, 0);
    this._hipsGroup.scale.set(1, 1, 1);

    for (const joint of Object.values(this.joints)) {
      if (!joint || joint === this.root) continue;
      joint.rotation.set(0, 0, 0);
      joint.scale.set(1, 1, 1);
    }

    for (const [name, mesh] of this.parts.entries()) {
      mesh.rotation.set(0, 0, 0);
      mesh.scale.set(1, 1, 1);
      const lp = this.layout?.parts?.[name];
      if (lp) mesh.position.set(lp.localX, lp.localY, lp.localZ);
    }

    for (const { spring, mesh } of this.springs.values()) {
      spring.set(0);
      if (mesh) mesh.rotation.z = 0;
    }

    this.setPoseVariant(null);
    this.setExpression('neutral');
    this.setGroundDistance(0);
  }

  /** @param {string} name @param {number} [hold] */
  setExpression(name, hold) { this._face?.setExpression(name, hold); }

  /** @param {string|null} name */
  setPoseVariant(name) {
    if (name === this._variant) return;
    this._variant = name;
    this._applyVariant(name);
  }

  /** @param {{x:number,y:number}} velocity */
  setSpringTargets(velocity) {
    const vx = velocity?.x || 0;
    const vy = velocity?.y || 0;
    for (const { spring, def } of this.springs.values()) {
      const strength = (def.strength ?? 1) * this.cfg.springStiffness;
      const lag = def.lag ?? 0.3;
      spring.stiffness = strength;
      spring.target = -vx * lag + vy * 0.05;
    }
  }

  /** @param {number} d distance to ground (m) */
  setGroundDistance(d) {
    this._groundY = Math.max(0, d || 0);
    if (this._contactShadow) {
      const s = 1 + Math.min(0.5, this._groundY * 0.15);
      this._contactShadow.scale.set(s, s, 1);
      this._contactShadow.material.opacity =
        (this.cfg.contactShadowOpacity ?? 0.35) * (1 - Math.min(0.8, this._groundY * 0.2));
    }
  }

  /** @param {{pivots?:boolean}} opts */
  setDebug(opts) {
    if (opts && 'pivots' in opts) this._debug.pivots = !!opts.pivots;
    for (const d of this._debug.dots) d.visible = this._debug.pivots;
  }

  /** @returns {object} tunables description for DebugPanel */
  getTunables() {
    return {
      rimStrength:     { min: 0, max: 1, step: 0.01, get: () => this.cfg.rimStrength, set: (v) => { this.cfg.rimStrength = v; } },
      springStiffness: { min: 10, max: 400, step: 1, get: () => this.cfg.springStiffness, set: (v) => { this.cfg.springStiffness = v; } },
      springDamping:   { min: 1, max: 60, step: 0.5, get: () => this.cfg.springDamping, set: (v) => { this.cfg.springDamping = v; } },
      zSpacing:        { min: 0.001, max: 0.1, step: 0.001, get: () => this.cfg.zSpacing, set: (v) => { this.cfg.zSpacing = v; } },
      pixelsPerMeter:  { min: 200, max: 2000, step: 10, get: () => this.cfg.pixelsPerMeter, set: (v) => { this.cfg.pixelsPerMeter = v; } }
    };
  }

  /** @param {number} dt */
  update(dt) {
    if (!isFinite(dt) || dt <= 0) return;
    const fa = this._facingAnim;
    if (fa.duration > 0 && fa.t < fa.duration) {
      fa.t = Math.min(fa.duration, fa.t + dt);
      const k = fa.t / fa.duration;
      const s = fa.from + (fa.to - fa.from) * k;
      const squash = 1 - Math.sin(k * Math.PI) * 0.9;
      this.root.scale.x = s * squash;
      if (fa.t >= fa.duration) this.root.scale.x = fa.to;
    } else {
      this.root.scale.x = fa.to;
    }
    for (const { spring, mesh } of this.springs.values()) {
      spring.update(dt);
      if (mesh) mesh.rotation.z = spring.value;
    }
    this._face?.update(dt);
  }

  /** Dispose part meshes, contact shadow, debug dots, and remove root from scene. */
  dispose() {
    for (const mesh of this.parts.values()) {
      mesh.geometry?.dispose?.();
      mesh.material?.normalMap?.dispose?.();
      mesh.material?.map?.dispose?.();
      mesh.material?.dispose?.();
      mesh.customDepthMaterial?.dispose?.();
    }
    this.parts.clear();

    if (this._contactShadow) {
      this._contactShadow.geometry?.dispose?.();
      this._contactShadow.material?.map?.dispose?.();
      this._contactShadow.material?.dispose?.();
      this._contactShadow = null;
    }

    for (const dot of this._debug.dots) {
      dot.geometry?.dispose?.();
      dot.material?.dispose?.();
    }
    this._debug.dots.length = 0;

    this.scene.remove(this.root);
  }

  // ---------- internals ----------

  _isVariantHidden(partName) {
    if (!this.manifest) return false;
    for (const v of Object.values(this.manifest.variants || {})) {
      if (Array.isArray(v.hide) && v.hide.includes(partName)) {
        if (this._variant && (this.manifest.variants[this._variant]?.hide || []).includes(partName)) return true;
      }
    }
    return false;
  }

  _applyVariant(name) {
    if (!this.manifest) return;
    for (const [, mesh] of this.parts) mesh.visible = true;
    if (!name) return;
    const v = this.manifest.variants?.[name];
    if (!v) return;
    for (const h of v.hide || []) {
      const m = this.parts.get(h);
      if (m) m.visible = false;
    }
    for (const s of v.show || []) {
      const m = this.parts.get(s);
      if (m) m.visible = true;
    }
    for (const [from, to] of Object.entries(v.swap || {})) {
      const target = this.parts.get(to);
      const base = this.parts.get(from);
      if (!target) {
        this._debugSwapIgnore(from, to);
        continue;
      }
      if (base) base.visible = false;
      target.visible = true;
    }
    if (this._face) this._face._apply(this._face._current);
  }

  _debugSwapIgnore(from, to) {
    const key = `swap:${from}->${to}`;
    if (this._warned.has(key)) return;
    this._warned.add(key);
    console.debug(`[CutoutRig] variant swap target "${to}" missing; keeping "${from}".`);
  }

  _faceMeshes() {
    const out = {};
    for (const [name, mesh] of this.parts) {
      if (['eye_open', 'eye_half', 'eye_closed', 'eye_scared', 'eye_look_away',
           'brow_neutral', 'brow_scared', 'brow_sad',
           'mouth_closed', 'mouth_open_small', 'mouth_panting', 'mouth_scared',
           'nose'].includes(name)) out[name] = mesh;
    }
    return out;
  }

  _buildContactShadow() {
    const geo = new THREE.PlaneGeometry(0.6, 0.6);
    let tex = null;
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
      g.addColorStop(0, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      if (typeof THREE.CanvasTexture === 'function') tex = new THREE.CanvasTexture(c);
    }
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: this.cfg.contactShadowOpacity ?? 0.35,
      depthWrite: false,
      fog: true
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.01;
    return m;
  }

  _warn(msg) {
    if (this._warned.has(msg)) return;
    this._warned.add(msg);
    console.warn(`[CutoutRig] ${msg}`);
  }
}
