/**
 * Builds the complete 2.5D test playground arena (left to right), procedural textures,
 * Platform/Box/FragilePlank entities, overhead lamp, subtle floor checkpoint plates,
 * and multi-depth parallax layers (z = +3, z = -4, z = -12, z = -25).
 */
import * as THREE from 'three';
import { Config } from '../core/Config.js';
import { Platform } from '../entities/props/Platform.js';
import { Box } from '../entities/props/Box.js';
import { FragilePlank } from '../entities/props/FragilePlank.js';

function makeConcreteTexture(baseHex, accentHex, seed = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const cAcc = new THREE.Color(accentHex);

  ctx.fillStyle = `#${new THREE.Color(baseHex).getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  let s = seed * 9301 + 49297;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);

  for (let i = 0; i < 400; i++) {
    ctx.fillStyle =
      rand() > 0.45
        ? `rgba(${Math.round(cAcc.r * 255)},${Math.round(cAcc.g * 255)},${Math.round(cAcc.b * 255)},${0.07 + rand() * 0.08})`
        : `rgba(8,12,18,${0.04 + rand() * 0.07})`;
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, 4 + rand() * 18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(8,12,18,0.2)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 126);
  ctx.strokeRect(1, 129, 254, 126);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeWoodTexture(baseHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = `#${new THREE.Color(baseHex).getHexString()}`;
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 4) {
    ctx.fillStyle = `rgba(10,14,18,${0.06 + (Math.sin(y * 0.45) * 0.5 + 0.5) * 0.1})`;
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class PlaygroundBuilder {
  constructor(scene, physics, lighting, rendererWrapper) {
    this.scene = scene;
    this.physics = physics;
    this.lighting = lighting;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this._disposables = [];
    this.entities = [];
    this.checkpointPlates = [];

    const maxAniso = rendererWrapper.instance.capabilities.getMaxAnisotropy();
    const slateTex = makeConcreteTexture(Config.colors.slateMid, Config.colors.slateLight, 3);
    slateTex.anisotropy = maxAniso;
    slateTex.repeat.set(2, 1);

    const darkSlateTex = makeConcreteTexture(Config.colors.slateDark, Config.colors.slateMid, 7);
    darkSlateTex.anisotropy = maxAniso;

    const woodTex = makeWoodTexture(Config.colors.plankWood);
    woodTex.anisotropy = maxAniso;
    this._disposables.push(slateTex, darkSlateTex, woodTex);

    this.materials = {
      slateTop: new THREE.MeshStandardMaterial({ color: 0xffffff, map: slateTex, roughness: 0.78, metalness: 0.08 }),
      slateBody: new THREE.MeshStandardMaterial({ color: 0xffffff, map: darkSlateTex, roughness: 0.88, metalness: 0.06 }),
      edgeHighlight: new THREE.MeshStandardMaterial({ color: Config.colors.slateEdgeHighlight, roughness: 0.46, metalness: 0.35 }),
      moss: new THREE.MeshStandardMaterial({ color: Config.colors.mossGreen, roughness: 0.94, metalness: 0.02 }),
      steel: new THREE.MeshStandardMaterial({ color: Config.colors.slateLight, roughness: 0.48, metalness: 0.55 }),
      ledgeEdge: new THREE.MeshStandardMaterial({ color: Config.colors.slateEdgeHighlight, roughness: 0.4, metalness: 0.48 }),
      boxMain: new THREE.MeshStandardMaterial({ color: Config.colors.boxSlate, roughness: 0.72, metalness: 0.22 }),
      boxTrim: new THREE.MeshStandardMaterial({ color: Config.colors.boxTrim, roughness: 0.45, metalness: 0.5 }),
      plank: new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTex, roughness: 0.82, metalness: 0.06 }),
      midBg: new THREE.MeshStandardMaterial({ color: Config.colors.nightBlue, roughness: 0.92, metalness: 0.08 }),
      farBg: new THREE.MeshStandardMaterial({ color: Config.colors.farStructure, roughness: 0.96, metalness: 0.04 }),
      fgBlack: new THREE.MeshStandardMaterial({ color: Config.colors.foregroundBlack, roughness: 0.96, metalness: 0.04 }),
    };
    Object.values(this.materials).forEach((m) => this._disposables.push(m));

    this._buildArenaEntities();
    this._buildOverheadLamp();
    this._buildCheckpointPlates();
    this.parallax = this._buildParallaxLayers();
  }

  _addEntity(entity) {
    this.entities.push(entity);
    this.root.add(entity.group);
    return entity;
  }

  _addPlatform(id, opts) {
    const p = this._addEntity(Platform.createBoxPlatform(id, opts, this.materials));
    this.physics.registerPlatform(p);
    return p;
  }

  _buildArenaEntities() {
    const s = Config.arena.sections;
    const t = Config.arena.floorThickness;

    this._addPlatform('startGround', { ...s.startGround, thickness: t, ledgeLeft: true, ledgeRight: true });
    this._addPlatform('midIsland', { ...s.midIsland, thickness: t, ledgeLeft: true, ledgeRight: true });
    this._addPlatform('postGapGround', { ...s.postGapGround, thickness: t, ledgeLeft: true, ledgeRight: true });

    this.physics.registerPlatform(this._addEntity(Platform.createSlope('slopeUp', s.slopeUp, this.materials)));
    this._addPlatform('slopeCrest', { ...s.slopeCrest, thickness: t + 1.5 });
    this.physics.registerPlatform(this._addEntity(Platform.createSlope('slopeDown', s.slopeDown, this.materials)));

    this._addPlatform('crawlAreaFloor', { ...s.crawlAreaFloor, thickness: t });
    this.physics.registerPlatform(this._addEntity(Platform.createOverheadBlock('lowBar', s.lowBar, true, this.materials)));
    this.physics.registerPlatform(this._addEntity(Platform.createOverheadBlock('lowTunnel', s.lowTunnel, false, this.materials)));

    this._addPlatform('boxFloor', { ...s.boxFloor, thickness: t });
    this._addPlatform('climbWall', { ...s.climbWall, thickness: t + 2.25, ledgeLeft: false, ledgeRight: true });
    this.physics.registerBox(this._addEntity(new Box(s.boxSpawn, this.materials)));

    this._addPlatform('ledgeLowerFloor', { ...s.ledgeLowerFloor, thickness: t + 1.1 });
    this._addPlatform('ledgeHighPlatform', { ...s.ledgeHighPlatform, thickness: t + 3.25, ledgeLeft: true, ledgeRight: true });

    s.beams.forEach((b, idx) => {
      this.physics.registerPlatform(this._addEntity(Platform.createBeam(`beam_${idx}`, b, this.materials)));
    });

    this._addPlatform('bridgeStartAnchor', { ...s.bridgeStartAnchor, thickness: t + 3.15, ledgeLeft: true, ledgeRight: true });
    const fb = s.fragileBridge;
    for (let i = 0; i < fb.plankCount; i++) {
      const cfg = { x: fb.startX + i * (fb.plankWidth + fb.plankGap), width: fb.plankWidth, topY: fb.topY, height: fb.height };
      this.physics.registerPlank(this._addEntity(new FragilePlank(i, cfg, this.materials)));
    }
    this._addPlatform('endPlatform', { ...s.endPlatform, thickness: t + 3.15, ledgeLeft: true, ledgeRight: true });
  }

  _buildOverheadLamp() {
    const l = Config.light;
    const group = new THREE.Group();
    group.position.set(l.lampPosX, l.lampPosY, l.lampPosZ);

    const cordGeo = new THREE.CylinderGeometry(0.02, 0.02, 4.5, 8);
    const cord = new THREE.Mesh(cordGeo, this.materials.fgBlack);
    cord.position.y = 2.35;
    group.add(cord);

    const shadeGeo = new THREE.ConeGeometry(0.36, 0.26, 16, 1, true);
    const shadeMat = this.materials.steel.clone();
    shadeMat.side = THREE.DoubleSide;
    const shade = new THREE.Mesh(shadeGeo, shadeMat);
    shade.position.y = 0.08;
    group.add(shade);

    const bulbGeo = new THREE.SphereGeometry(0.08, 12, 12);
    const bulbMat = new THREE.MeshStandardMaterial({ color: l.lampColor, emissive: l.lampColor, emissiveIntensity: 1.45, roughness: 0.25 });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.y = -0.02;
    group.add(bulb);

    this._disposables.push(cordGeo, shadeGeo, shadeMat, bulbGeo, bulbMat);
    this.lighting.setLampBulbMaterial(bulbMat);
    this.root.add(group);
  }

  _buildCheckpointPlates() {
    const plateGeo = new THREE.BoxGeometry(0.75, 0.025, 0.36);
    this._disposables.push(plateGeo);
    Config.arena.checkpoints.forEach((cp) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0x3b4958, emissive: 0x5584aa, emissiveIntensity: 0.05, roughness: 0.5, metalness: 0.45 });
      this._disposables.push(mat);
      const plate = new THREE.Mesh(plateGeo, mat);
      plate.position.set(cp.x, cp.y - 0.04, -0.95);
      plate.receiveShadow = true;
      this.root.add(plate);
      this.checkpointPlates.push(mat);
    });
  }

  _buildParallaxLayers() {
    const dl = Config.arena.depthLayers;

    const backdrop = new THREE.Group();
    backdrop.position.z = dl.backdropZ;
    const bgGeo = new THREE.PlaneGeometry(160, 72);
    const bgMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(Config.colors.backdropTop) },
        uBottom: { value: new THREE.Color(Config.colors.backdropBottom) },
        uDither: { value: Config.fog.ditherStrength },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `
        uniform vec3 uTop, uBottom; uniform float uDither; varying vec2 vUv;
        float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
        void main(){
          vec3 col = mix(uBottom, uTop, smoothstep(0.18, 0.88, vUv.y));
          col += (hash12(gl_FragCoord.xy) - hash12(gl_FragCoord.xy + 19.7)) * uDither;
          gl_FragColor = vec4(max(col, 0.0), 1.0);
        }
      `,
      depthWrite: false,
      fog: false,
    });
    this._disposables.push(bgGeo, bgMat);
    const bgPlane = new THREE.Mesh(bgGeo, bgMat);
    bgPlane.position.y = 6;
    backdrop.add(bgPlane);
    this.root.add(backdrop);

    const farBackground = new THREE.Group();
    farBackground.position.z = dl.farBackgroundZ;
    const towerGeo = new THREE.BoxGeometry(3.4, 24, 1.5);
    const archGeo = new THREE.BoxGeometry(10.5, 2.2, 1.2);
    this._disposables.push(towerGeo, archGeo);
    for (let x = -12; x <= dl.arenaLength; x += 14) {
      const hScale = 0.72 + (Math.sin(x * 0.37) * 0.5 + 0.5) * 0.75;
      const tower = new THREE.Mesh(towerGeo, this.materials.farBg);
      tower.scale.y = hScale;
      tower.position.set(x, 4 * hScale - 2, 0);
      farBackground.add(tower);

      const bridge = new THREE.Mesh(archGeo, this.materials.farBg);
      bridge.position.set(x + 7, 4.6 + Math.cos(x) * 1.4, -0.4);
      farBackground.add(bridge);
    }
    this.root.add(farBackground);

    const midBackground = new THREE.Group();
    midBackground.position.z = dl.midBackgroundZ;
    const colGeo = new THREE.BoxGeometry(1.15, 19, 1.1);
    const pipeGeo = new THREE.CylinderGeometry(0.18, 0.18, 16, 10);
    pipeGeo.rotateZ(Math.PI * 0.5);
    this._disposables.push(colGeo, pipeGeo);
    for (let x = -4; x <= dl.arenaLength; x += 11) {
      const col = new THREE.Mesh(colGeo, this.materials.midBg);
      col.position.set(x, 3, 0);
      midBackground.add(col);
    }
    for (let x = 4; x <= dl.arenaLength; x += 15) {
      const pipe = new THREE.Mesh(pipeGeo, this.materials.midBg);
      pipe.position.set(x, 5.2 + (x % 3) * 0.4, 0.3);
      midBackground.add(pipe);
    }
    this.root.add(midBackground);

    const foreground = new THREE.Group();
    foreground.position.z = dl.foregroundZ;
    const fgBeamGeo = new THREE.BoxGeometry(0.38, 16, 0.38);
    const fgCrossGeo = new THREE.BoxGeometry(1.6, 0.24, 0.3);
    this._disposables.push(fgBeamGeo, fgCrossGeo);
    for (const fx of [10, 29, 49, 71, 95, 112]) {
      const fgBeam = new THREE.Mesh(fgBeamGeo, this.materials.fgBlack);
      fgBeam.position.set(fx, 4.5, 0);
      fgBeam.rotation.z = fx % 2 === 0 ? 0.04 : -0.05;
      foreground.add(fgBeam);
      const fgCross = new THREE.Mesh(fgCrossGeo, this.materials.fgBlack);
      fgCross.position.set(fx + 0.4, 4.2, 0);
      foreground.add(fgCross);
    }
    this.root.add(foreground);

    return { foreground, midBackground, farBackground, backdrop };
  }

  sync(activeCheckpointIndex) {
    for (const e of this.entities) e.sync();
    this.checkpointPlates.forEach((mat, idx) => {
      mat.emissiveIntensity = idx === activeCheckpointIndex ? 0.38 : 0.05;
    });
  }

  dispose() {
    for (const e of this.entities) e.dispose();
    for (const d of this._disposables) d.dispose?.();
    this._disposables.length = 0;
  }
}
