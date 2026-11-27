/**
 * Facial expression controller for CutoutRig:
 * swaps prebuilt eyes, brows, and mouth layer meshes by expression name,
 * handles randomized 3-6s automatic blinking, and maps PlayerState events
 * (sustained run -> panting, fall -> scared, land -> surprised).
 */
import * as THREE from 'three';
import { Config } from '../../core/Config.js';
import { PlayerState } from './PlayerStates.js';

export const EXPRESSION_NAMES = Object.freeze([
  'neutral',
  'blank',
  'scared',
  'surprised',
  'panting',
  'sad',
  'eyes_closed',
  'look_away',
]);

export class FaceController {
  /**
   * @param {THREE.Group} faceAnchor
   * @param {object} faceManifest
   * @param {import('./CutoutTextures.js').CutoutTextureBank} textureBank
   * @param {THREE.Vector3} [unused]
   */
  constructor(faceAnchor, faceManifest, textureBank) {
    this.anchor = faceAnchor;
    this.manifest = faceManifest;
    this.textureBank = textureBank;

    this.layers = {
      eyes: new Map(),
      brows: new Map(),
      mouth: new Map(),
    };
    this._layerMeta = {
      eyes: [],
      brows: [],
      mouth: [],
    };
    this._disposables = [];

    this._currentExpression = 'neutral';
    this._blinkTimer = this._nextBlinkDelay();
    this._blinkRemaining = 0;
    this._landSurpriseTimer = 0;
    this._prevState = PlayerState.IDLE;

    this._buildLayers();
    this.applyExpression('neutral');
  }

  _nextBlinkDelay() {
    const min = Config.character.blinkMinInterval;
    const max = Config.character.blinkMaxInterval;
    return min + Math.random() * Math.max(0.1, max - min);
  }

  _buildLayers() {
    const ppm = Config.character.pixelsPerMeter;
    const zSpacing = Config.character.zSpacing;
    const size = this.manifest.size || [38, 38];
    const pivot = this.manifest.pivot || [size[0] * 0.5, size[1] * 0.5];
    const widthM = size[0] / ppm;
    const heightM = size[1] / ppm;
    const offsetX = (size[0] * 0.5 - pivot[0]) / ppm;
    const offsetY = (pivot[1] - size[1] * 0.5) / ppm;

    const geo = new THREE.PlaneGeometry(widthM, heightM);
    this._disposables.push(geo);

    const expressions = this.manifest.expressions || {};
    for (const exprDef of Object.values(expressions)) {
      for (const slot of ['eyes', 'brows', 'mouth']) {
        const slotDef = exprDef[slot];
        if (!slotDef || this.layers[slot].has(slotDef.layer)) continue;

        const tex = this.textureBank.getFaceLayerTexture(slotDef.layer, slotDef.image, size);
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          alphaTest: 0.5,
          transparent: false,
          side: THREE.DoubleSide,
          fog: true,
        });
        this._disposables.push(mat);

        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(offsetX, offsetY, (this.manifest.zOffset?.[slot] ?? 0.8) * zSpacing);
        mesh.renderOrder = this.manifest.drawOrder?.[slot] ?? 62;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.visible = false;

        this.anchor.add(mesh);
        this.layers[slot].set(slotDef.layer, mesh);
        this._layerMeta[slot].push({ mesh, zIndex: this.manifest.zOffset?.[slot] ?? 0.8 });
      }
    }
  }

  syncLayout(pixelsPerMeter, zSpacing) {
    const size = this.manifest.size || [38, 38];
    const pivot = this.manifest.pivot || [size[0] * 0.5, size[1] * 0.5];
    const offsetX = (size[0] * 0.5 - pivot[0]) / pixelsPerMeter;
    const offsetY = (pivot[1] - size[1] * 0.5) / pixelsPerMeter;
    const scale = (this.manifest._builtPpm || 220) / pixelsPerMeter;

    for (const slot of ['eyes', 'brows', 'mouth']) {
      for (const item of this._layerMeta[slot]) {
        item.mesh.scale.set(scale, scale, 1);
        item.mesh.position.set(offsetX, offsetY, item.zIndex * zSpacing);
      }
    }
  }

  applyExpression(expressionName, forceBlink = false) {
    const expressions = this.manifest.expressions || {};
    const expr = expressions[expressionName] || expressions.neutral;
    if (!expr) return;
    this._currentExpression = expressionName;

    const eyesTarget = forceBlink ? 'eyes_closed' : expr.eyes?.layer;
    const browsTarget = expr.brows?.layer;
    const mouthTarget = expr.mouth?.layer;

    for (const [layerName, mesh] of this.layers.eyes) {
      mesh.visible = layerName === eyesTarget;
    }
    for (const [layerName, mesh] of this.layers.brows) {
      mesh.visible = layerName === browsTarget;
    }
    for (const [layerName, mesh] of this.layers.mouth) {
      mesh.visible = layerName === mouthTarget;
    }
  }

  update(dt, stateInfo) {
    const state = stateInfo?.state || PlayerState.IDLE;
    const pant = stateInfo?.pant || 0;

    // Trigger brief surprised expression on landing
    const isLandingState =
      state === PlayerState.LAND_LIGHT ||
      state === PlayerState.LAND_HEAVY ||
      state === PlayerState.STUMBLE;
    const wasAirborne = this._prevState === PlayerState.FALL || this._prevState === PlayerState.JUMP;
    if (isLandingState && wasAirborne) {
      this._landSurpriseTimer = Config.character.surprisedLandDuration;
    }
    this._prevState = state;

    if (this._landSurpriseTimer > 0) {
      this._landSurpriseTimer = Math.max(0, this._landSurpriseTimer - dt);
    }

    // Automatic blink timer
    if (this._blinkRemaining > 0) {
      this._blinkRemaining = Math.max(0, this._blinkRemaining - dt);
    } else {
      this._blinkTimer -= dt;
      if (this._blinkTimer <= 0) {
        this._blinkRemaining = Config.character.blinkDuration;
        this._blinkTimer = this._nextBlinkDelay();
      }
    }

    const preview = Config.character.previewExpression;
    let targetExpr = 'neutral';
    if (preview && preview !== 'auto') {
      targetExpr = preview;
    } else if (state === PlayerState.FALL) {
      targetExpr = 'scared';
    } else if (isLandingState || this._landSurpriseTimer > 0) {
      targetExpr = 'surprised';
    } else if (pant > 0.35) {
      targetExpr = 'panting';
    }

    const shouldBlink =
      this._blinkRemaining > 0 &&
      targetExpr !== 'eyes_closed' &&
      targetExpr !== 'scared' &&
      targetExpr !== 'surprised';

    this.applyExpression(targetExpr, shouldBlink);
  }

  dispose() {
    for (const d of this._disposables) {
      d.dispose?.();
    }
    this._disposables.length = 0;
  }
}
