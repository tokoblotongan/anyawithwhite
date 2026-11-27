/**
 * 2D Cut-Out Puppet Rig rendered inside the 3D Three.js scene.
 * Builds hierarchical THREE.Group joints from a character manifest JSON,
 * converts pixel sizes & pivots to meters via Config.character.pixelsPerMeter,
 * supports lit (normalMap) and unlit fallback materials with cool rim light,
 * silhouette shadow casting, poseVariants swapping, FaceController, and pivot markers.
 */
import * as THREE from 'three';
import { Config } from '../../core/Config.js';
import { getCharacterDefinition } from '../../registry/characters.js';
import { CutoutTextureBank } from './CutoutTextures.js';
import {
  createCutoutMaterialBundle,
  createSharedRimUniforms,
  syncSharedRimUniforms,
} from './CutoutMaterials.js';
import { FaceController } from './FaceController.js';

export class CutoutRig {
  /**
   * @param {string} [characterId]
   */
  constructor(characterId = Config.character.id) {
    const def = getCharacterDefinition(characterId);
    this.manifest = def.manifest;
    this.characterId = def.id;

    this.root = new THREE.Group();
    this.facingGroup = new THREE.Group();
    this.root.add(this.facingGroup);

    this.textureBank = new CutoutTextureBank(this.manifest);
    this.sharedRimUniforms = createSharedRimUniforms();
    this._builtPpm = Config.character.pixelsPerMeter || this.manifest.meta?.defaultPixelsPerMeter || 220;

    this.joints = {};
    this._partEntries = [];
    this._variantMap = new Map(); // variantKey -> Array<{ mesh, replacesName }>
    this._basePartMeshes = new Map(); // partName -> mesh
    this._pivotDots = [];
    this._disposables = [];
    this._activeVariant = null;

    this._buildJoints();
    this._buildParts();
    this._buildPoseVariants();
    this._buildFace();
    this._buildPivotDots();
    this._buildContactShadow();
    this._exposeJointApi();
    this.syncConfig();
  }

  _buildJoints() {
    const ppm = this._builtPpm;
    const jointDefs = this.manifest.joints || {};

    // Ensure every joint group exists first so declaration order doesn't matter
    for (const name of Object.keys(jointDefs)) {
      this.joints[name] = new THREE.Group();
      this.joints[name].name = `joint_${name}`;
    }

    for (const [name, def] of Object.entries(jointDefs)) {
      const group = this.joints[name];
      const parent = def.parent === 'facingGroup' ? this.facingGroup : this.joints[def.parent];
      if (!parent) continue;
      const [ox, oy] = def.offset || [0, 0];
      group.position.set(ox / ppm, oy / ppm, 0);
      parent.add(group);
    }
  }

  _createPartMesh(partDef, overrideDef = null) {
    const ppm = this._builtPpm;
    const zSpacing = Config.character.zSpacing;
    const merged = overrideDef ? { ...partDef, ...overrideDef } : partDef;
    const size = merged.size || [32, 32];
    const pivot = merged.pivot || [size[0] * 0.5, size[1] * 0.5];

    const { albedo, normalMap } = this.textureBank.getPartTextures(merged);
    const { material, depthMaterial, distanceMaterial } = createCutoutMaterialBundle({
      albedo,
      normalMap,
      tint: merged.tint || '#ffffff',
      size,
      sharedUniforms: this.sharedRimUniforms,
      castShadow: true,
    });

    const geo = new THREE.PlaneGeometry(size[0] / ppm, size[1] / ppm);
    this._disposables.push(geo, material);
    if (depthMaterial) this._disposables.push(depthMaterial);
    if (distanceMaterial) this._disposables.push(distanceMaterial);

    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = Boolean(normalMap);
    if (depthMaterial) mesh.customDepthMaterial = depthMaterial;
    if (distanceMaterial) mesh.customDistanceMaterial = distanceMaterial;

    const zIndex = merged.zOffset ?? 0;
    mesh.position.set(
      (size[0] * 0.5 - pivot[0]) / ppm,
      (pivot[1] - size[1] * 0.5) / ppm,
      zIndex * zSpacing
    );
    mesh.renderOrder = merged.drawOrder ?? 50;

    const parentGroup = this.joints[merged.parent] || this.facingGroup;
    parentGroup.add(mesh);

    this._partEntries.push({ mesh, size, pivot, zIndex });
    return mesh;
  }

  _buildParts() {
    const parts = this.manifest.parts || {};
    for (const [partName, partDef] of Object.entries(parts)) {
      const mesh = this._createPartMesh(partDef);
      mesh.name = `part_${partName}`;
      this._basePartMeshes.set(partName, mesh);
    }
  }

  _buildPoseVariants() {
    const variants = this.manifest.poseVariants || {};
    const parts = this.manifest.parts || {};

    for (const [variantKey, variantGroup] of Object.entries(variants)) {
      const entries = [];
      for (const [variantPartName, variantDef] of Object.entries(variantGroup)) {
        const targets = Array.isArray(variantDef.replaces)
          ? variantDef.replaces
          : [variantDef.replaces];

        for (const targetName of targets) {
          const basePart = parts[targetName];
          if (!basePart) continue;
          const mesh = this._createPartMesh(basePart, variantDef);
          mesh.name = `variant_${variantKey}_${variantPartName}_${targetName}`;
          mesh.visible = false;
          entries.push({ mesh, replacesName: targetName });
        }
      }
      this._variantMap.set(variantKey, entries);
    }
  }

  _buildFace() {
    const faceManifest = { ...(this.manifest.face || {}), _builtPpm: this._builtPpm };
    const faceAnchor = this.joints[faceManifest.parent || 'face'] || this.joints.head;
    this.faceController = new FaceController(faceAnchor, faceManifest, this.textureBank);
  }

  _buildPivotDots() {
    const dotGeo = new THREE.CircleGeometry(0.015, 10);
    this._disposables.push(dotGeo);

    for (const [jointName, jointGroup] of Object.entries(this.joints)) {
      let color = 0xffd166;
      if (jointName.startsWith('near_')) color = 0x5ce1e6;
      else if (jointName.startsWith('far_')) color = 0xff6b9d;
      else if (jointName.includes('hair') || jointName.includes('hem')) color = 0x7ef29d;

      const mat = new THREE.MeshBasicMaterial({
        color,
        depthTest: false,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      });
      this._disposables.push(mat);

      const dot = new THREE.Mesh(dotGeo, mat);
      dot.position.set(0, 0, 0.14);
      dot.renderOrder = 999;
      dot.visible = Boolean(Config.character.showPivots);
      jointGroup.add(dot);
      this._pivotDots.push(dot);
    }
  }

  _buildContactShadow() {
    const cs = Config.player.contactShadow;
    const tex = this.textureBank.createContactShadowTexture();
    const geo = new THREE.PlaneGeometry(cs.width, cs.depth);
    geo.rotateX(-Math.PI * 0.5);

    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: cs.maxOpacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    this.contactShadow = new THREE.Mesh(geo, this.contactShadowMat);
    this.contactShadow.position.set(0, cs.yOffset, 0);
    this.contactShadow.renderOrder = 2;
    this.root.add(this.contactShadow);

    this._disposables.push(geo, this.contactShadowMat);
  }

  _exposeJointApi() {
    this.hips = this.joints.hips;
    this.pelvis = this.joints.hips;
    this.torso = this.joints.torso;
    this.neck = this.joints.neck;
    this.head = this.joints.head;
    this.hemBack = this.joints.jacket_hem_back;
    this.hemFront = this.joints.jacket_hem_front;
    this.hairBack = this.joints.hair_back;
    this.strayHair = this.joints.hair_stray;

    this.leftLeg = {
      hip: this.joints.far_hip,
      knee: this.joints.far_knee,
      foot: this.joints.far_foot,
    };
    this.rightLeg = {
      hip: this.joints.near_hip,
      knee: this.joints.near_knee,
      foot: this.joints.near_foot,
    };
    this.leftArm = {
      shoulder: this.joints.far_shoulder,
      elbow: this.joints.far_elbow,
      hand: this.joints.far_hand,
    };
    this.rightArm = {
      shoulder: this.joints.near_shoulder,
      elbow: this.joints.near_elbow,
      hand: this.joints.near_hand,
    };
  }

  /**
   * Swap active pose variant part sets (e.g. 'crawl', 'hang', 'push') or null/'base'.
   * Gracefully falls back to rotated base parts if variant is absent.
   * @param {string|null} variantKey
   */
  setPoseVariant(variantKey) {
    const resolved = variantKey && this._variantMap.has(variantKey) ? variantKey : null;
    if (this._activeVariant === resolved) return;
    this._activeVariant = resolved;

    for (const mesh of this._basePartMeshes.values()) {
      mesh.visible = true;
    }
    for (const entries of this._variantMap.values()) {
      for (const item of entries) item.mesh.visible = false;
    }

    if (resolved) {
      const entries = this._variantMap.get(resolved);
      for (const item of entries) {
        const baseMesh = this._basePartMeshes.get(item.replacesName);
        if (baseMesh) baseMesh.visible = false;
        item.mesh.visible = true;
      }
    }
  }

  setShowPivots(visible) {
    for (const dot of this._pivotDots) {
      dot.visible = Boolean(visible);
    }
  }

  syncConfig() {
    const ppm = Math.max(80, Config.character.pixelsPerMeter || this._builtPpm);
    const zSpacing = Config.character.zSpacing;
    const scale = this._builtPpm / ppm;

    const jointDefs = this.manifest.joints || {};
    for (const [name, def] of Object.entries(jointDefs)) {
      const group = this.joints[name];
      if (!group) continue;
      const [ox, oy] = def.offset || [0, 0];
      group.position.set(ox / ppm, oy / ppm, 0);
    }

    for (const entry of this._partEntries) {
      entry.mesh.scale.set(scale, scale, 1);
      entry.mesh.position.set(
        (entry.size[0] * 0.5 - entry.pivot[0]) / ppm,
        (entry.pivot[1] - entry.size[1] * 0.5) / ppm,
        entry.zIndex * zSpacing
      );
    }

    this.faceController.syncLayout(ppm, zSpacing);
    syncSharedRimUniforms(this.sharedRimUniforms);
    this.setShowPivots(Config.character.showPivots);
  }

  dispose() {
    this.faceController.dispose();
    this.textureBank.dispose();
    for (const d of this._disposables) {
      d.dispose?.();
    }
    this._disposables.length = 0;
  }
}
