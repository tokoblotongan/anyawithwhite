/**
 * Builds the 2.5D movement playground arena meshes, procedural canvas textures,
 * dynamic fragile bridge planks, pushable crate, checkpoints, flickering lamp fixture,
 * and parallax foreground/background/backdrop layers.
 */
import * as THREE from 'three';
import { Config } from '../core/Config.js';

function makeConcreteTexture(baseHex, accentHex, seed = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const cBase = new THREE.Color(baseHex);
  const cAcc = new THREE.Color(accentHex);

  ctx.fillStyle = `#${cBase.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle weathered concrete mottling
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 4 + rand() * 18;
    ctx.fillStyle =
      rand() > 0.45
        ? `rgba(${Math.round(cAcc.r * 255)}, ${Math.round(cAcc.g * 255)}, ${Math.round(cAcc.b * 255)}, ${0.06 + rand() * 0.08})`
        : `rgba(6, 10, 14, ${0.05 + rand() * 0.08})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle panel seams
  ctx.strokeStyle = 'rgba(8, 12, 18, 0.22)';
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
  const c = new THREE.Color(baseHex);
  ctx.fillStyle = `#${c.getHexString()}`;
  ctx.fillRect(0, 0, 256, 128);

  for (let y = 0; y < 128; y += 4) {
    const alpha = 0.06 + (Math.sin(y * 0.45) * 0.5 + 0.5) * 0.1;
    ctx.fillStyle = `rgba(10, 14, 18, ${alpha})`;
    ctx.fillRect(0, y, 256, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class Arena {
  /**
   * @param {THREE.Scene} scene
   * @param {import('./Lighting.js').Lighting} lighting
   * @param {import('../core/Renderer.js').Renderer} rendererWrapper
   */
  constructor(scene, lighting, rendererWrapper) {
    this.scene = scene;
    this.lighting = lighting;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this._disposables = [];
    this.plankMeshes = new Map();
    this.boxMesh = null;
    this.checkpointMeshes = [];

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
      slateTop: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: slateTex,
        roughness: 0.84,
        metalness: 0.08,
      }),
      slateBody: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: darkSlateTex,
        roughness: 0.9,
        metalness: 0.06,
      }),
      moss: new THREE.MeshStandardMaterial({
        color: Config.colors.mossGreen,
        roughness: 0.94,
        metalness: 0.02,
      }),
      mossTrim: new THREE.MeshStandardMaterial({
        color: Config.colors.mossMuted,
        roughness: 0.9,
        metalness: 0.02,
      }),
      steel: new THREE.MeshStandardMaterial({
        color: Config.colors.slateLight,
        roughness: 0.48,
        metalness: 0.55,
      }),
      ledgeEdge: new THREE.MeshStandardMaterial({
        color: 0x5c6d7e,
        roughness: 0.42,
        metalness: 0.45,
      }),
      boxMain: new THREE.MeshStandardMaterial({
        color: Config.colors.boxSlate,
        roughness: 0.72,
        metalness: 0.22,
      }),
      boxTrim: new THREE.MeshStandardMaterial({
        color: Config.colors.boxTrim,
        roughness: 0.45,
        metalness: 0.5,
      }),
      plank: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: woodTex,
        roughness: 0.82,
        metalness: 0.06,
      }),
      plankCracked: new THREE.MeshStandardMaterial({
        color: Config.colors.plankBroken,
        roughness: 0.88,
        metalness: 0.05,
      }),
      midBg: new THREE.MeshStandardMaterial({
        color: Config.colors.nightBlue,
        roughness: 0.92,
        metalness: 0.08,
      }),
      farBg: new THREE.MeshStandardMaterial({
        color: 0x0e151f,
        roughness: 0.96,
        metalness: 0.04,
      }),
      fgBlack: new THREE.MeshStandardMaterial({
        color: Config.colors.foregroundBlack,
        roughness: 0.95,
        metalness: 0.05,
      }),
    };

    Object.values(this.materials).forEach((m) => this._disposables.push(m));

    this._buildPlayableArena();
    this._buildOverheadLamp();
    this._buildCheckpoints();
    this.parallax = this._buildParallaxLayers();
  }

  _trackGeo(geo) {
    this._disposables.push(geo);
    return geo;
  }

  _addPlatform(x, width, topY, thickness, hasLedgeTrim = false, mossTop = true) {
    const depth = Config.arena.platformDepth;
    const cx = x + width * 0.5;
    const bodyHeight = thickness;

    const group = new THREE.Group();
    group.position.set(cx, topY - bodyHeight * 0.5, 0);

    // Main slate body
    const bodyGeo = this._trackGeo(new THREE.BoxGeometry(width, bodyHeight, depth));
    const bodyMesh = new THREE.Mesh(bodyGeo, this.materials.slateBody);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);

    // Top walking slab cap
    const capH = 0.14;
    const capGeo = this._trackGeo(new THREE.BoxGeometry(width + 0.04, capH, depth + 0.08));
    const capMesh = new THREE.Mesh(capGeo, this.materials.slateTop);
    capMesh.position.y = bodyHeight * 0.5 - capH * 0.5;
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    group.add(capMesh);

    // Subtle moss strip along back & side edges
    if (mossTop && width >= 2.0) {
      const mossGeo = this._trackGeo(new THREE.BoxGeometry(width * 0.72, 0.04, 0.45));
      const mossMesh = new THREE.Mesh(mossGeo, this.materials.moss);
      mossMesh.position.set(0, bodyHeight * 0.5 + 0.015, -depth * 0.36);
      mossMesh.receiveShadow = true;
      group.add(mossMesh);
    }

    // Ledge grab edge highlight strip
    if (hasLedgeTrim) {
      const trimGeo = this._trackGeo(new THREE.BoxGeometry(0.08, 0.08, depth + 0.1));
      const leftTrim = new THREE.Mesh(trimGeo, this.materials.ledgeEdge);
      leftTrim.position.set(-width * 0.5 - 0.01, bodyHeight * 0.5 - 0.04, 0);
      leftTrim.receiveShadow = true;
      group.add(leftTrim);

      const rightTrim = new THREE.Mesh(trimGeo, this.materials.ledgeEdge);
      rightTrim.position.set(width * 0.5 + 0.01, bodyHeight * 0.5 - 0.04, 0);
      rightTrim.receiveShadow = true;
      group.add(rightTrim);
    }

    // Deep concrete pier descending into pit fog
    const pierHeight = 10;
    const pierW = Math.min(width * 0.65, 3.2);
    const pierGeo = this._trackGeo(new THREE.BoxGeometry(pierW, pierHeight, depth * 0.78));
    const pierMesh = new THREE.Mesh(pierGeo, this.materials.slateBody);
    pierMesh.position.set(0, -bodyHeight * 0.5 - pierHeight * 0.5, 0);
    pierMesh.receiveShadow = true;
    group.add(pierMesh);

    this.root.add(group);
  }

  _addSlope(slope) {
    const depth = Config.arena.platformDepth;
    const shape = new THREE.Shape();
    shape.moveTo(slope.x0, slope.yLeft);
    shape.lineTo(slope.x1, slope.yRight);
    shape.lineTo(slope.x1, slope.yRight - slope.thickness - 10);
    shape.lineTo(slope.x0, slope.yLeft - slope.thickness - 10);
    shape.closePath();

    const geo = this._trackGeo(
      new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: false,
      })
    );
    geo.translate(0, 0, -depth * 0.5);

    const mesh = new THREE.Mesh(geo, this.materials.slateBody);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);

    // Top surface slab
    const dx = slope.x1 - slope.x0;
    const dy = slope.yRight - slope.yLeft;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);

    const capGeo = this._trackGeo(new THREE.BoxGeometry(len + 0.04, 0.14, depth + 0.08));
    const cap = new THREE.Mesh(capGeo, this.materials.slateTop);
    cap.position.set((slope.x0 + slope.x1) * 0.5, (slope.yLeft + slope.yRight) * 0.5 - 0.06, 0);
    cap.rotation.z = angle;
    cap.castShadow = true;
    cap.receiveShadow = true;
    this.root.add(cap);
  }

  _buildPlayableArena() {
    const s = Config.arena.sections;
    const t = Config.arena.floorThickness;
    const depth = Config.arena.platformDepth;

    // 1 & 2. Ground & islands
    this._addPlatform(s.startGround.x, s.startGround.width, s.startGround.topY, t, true);
    this._addPlatform(s.midIsland.x, s.midIsland.width, s.midIsland.topY, t, true);
    this._addPlatform(s.postGapGround.x, s.postGapGround.width, s.postGapGround.topY, t, true);

    // 3. Slopes & crest
    this._addSlope(s.slopeUp);
    this._addPlatform(s.slopeCrest.x, s.slopeCrest.width, s.slopeCrest.topY, t + 1.5, false);
    this._addSlope(s.slopeDown);

    // 4. Crawl area, lowBar, lowTunnel
    this._addPlatform(s.crawlAreaFloor.x, s.crawlAreaFloor.width, s.crawlAreaFloor.topY, t, false);
    this._buildOverheadBlock(s.lowBar.x, s.lowBar.width, s.lowBar.bottomY, s.lowBar.height, true);
    this._buildOverheadBlock(s.lowTunnel.x, s.lowTunnel.width, s.lowTunnel.bottomY, s.lowTunnel.height, false);

    // 5. Box area & climbWall
    this._addPlatform(s.boxFloor.x, s.boxFloor.width, s.boxFloor.topY, t, false);
    this._addPlatform(s.climbWall.x, s.climbWall.width, s.climbWall.topY, t + 2.25, true);
    this._buildPushableBox(s.boxSpawn);

    // 6. Ledge hang & climb
    this._addPlatform(s.ledgeLowerFloor.x, s.ledgeLowerFloor.width, s.ledgeLowerFloor.topY, t + 1.1, false);
    this._addPlatform(s.ledgeHighPlatform.x, s.ledgeHighPlatform.width, s.ledgeHighPlatform.topY, t + 3.05, true);

    // 7. Floating beams
    s.beams.forEach((b) => {
      const group = new THREE.Group();
      group.position.set(b.x + b.width * 0.5, b.topY - b.height * 0.5, 0);

      const mainGeo = this._trackGeo(new THREE.BoxGeometry(b.width, b.height, depth * 0.86));
      const mainMesh = new THREE.Mesh(mainGeo, this.materials.slateTop);
      mainMesh.castShadow = true;
      mainMesh.receiveShadow = true;
      group.add(mainMesh);

      const girderGeo = this._trackGeo(new THREE.BoxGeometry(b.width * 0.92, 0.14, depth * 0.5));
      const girderMesh = new THREE.Mesh(girderGeo, this.materials.steel);
      girderMesh.position.y = -b.height * 0.5 - 0.06;
      girderMesh.castShadow = true;
      group.add(girderMesh);

      // Subtle steel background strut
      const strutGeo = this._trackGeo(new THREE.BoxGeometry(0.18, 8.0, 0.18));
      const strutMesh = new THREE.Mesh(strutGeo, this.materials.midBg);
      strutMesh.position.set(0, -4.0, -depth * 0.45);
      group.add(strutMesh);

      this.root.add(group);
    });

    // 8. Bridge start & fragile planks
    this._addPlatform(s.bridgeStartAnchor.x, s.bridgeStartAnchor.width, s.bridgeStartAnchor.topY, t + 3.15, true);

    const fb = s.fragileBridge;
    for (let i = 0; i < fb.plankCount; i++) {
      const px = fb.startX + i * (fb.plankWidth + fb.plankGap);
      const pGroup = new THREE.Group();
      pGroup.position.set(px + fb.plankWidth * 0.5, fb.topY - fb.height * 0.5, 0);

      const plankGeo = this._trackGeo(new THREE.BoxGeometry(fb.plankWidth, fb.height, depth * 0.78));
      const plankMesh = new THREE.Mesh(plankGeo, this.materials.plank.clone());
      plankMesh.castShadow = true;
      plankMesh.receiveShadow = true;
      this._disposables.push(plankMesh.material);
      pGroup.add(plankMesh);

      // Iron end brackets
      const bracketGeo = this._trackGeo(new THREE.BoxGeometry(0.12, fb.height + 0.03, depth * 0.8));
      const bL = new THREE.Mesh(bracketGeo, this.materials.steel);
      bL.position.x = -fb.plankWidth * 0.5 + 0.08;
      pGroup.add(bL);
      const bR = new THREE.Mesh(bracketGeo, this.materials.steel);
      bR.position.x = fb.plankWidth * 0.5 - 0.08;
      pGroup.add(bR);

      this.root.add(pGroup);
      this.plankMeshes.set(`plank_${i}`, {
        group: pGroup,
        mesh: plankMesh,
        baseY: fb.topY - fb.height * 0.5,
      });
    }

    // 9. Final overlook platform
    this._addPlatform(s.endPlatform.x, s.endPlatform.width, s.endPlatform.topY, t + 3.15, true);

    // End overlook subtle guardrail
    const endX = s.endPlatform.x + s.endPlatform.width - 0.35;
    const endY = s.endPlatform.topY;
    const postGeo = this._trackGeo(new THREE.CylinderGeometry(0.035, 0.04, 1.0, 8));
    for (const zOff of [-0.95, 0.95]) {
      const post = new THREE.Mesh(postGeo, this.materials.steel);
      post.position.set(endX, endY + 0.5, zOff);
      post.castShadow = true;
      this.root.add(post);
    }
    const railGeo = this._trackGeo(new THREE.BoxGeometry(0.06, 0.05, 2.0));
    const rail = new THREE.Mesh(railGeo, this.materials.steel);
    rail.position.set(endX, endY + 0.98, 0);
    rail.castShadow = true;
    this.root.add(rail);
  }

  _buildOverheadBlock(x, width, bottomY, height, isBeam) {
    const depth = Config.arena.platformDepth;
    const cx = x + width * 0.5;
    const cy = bottomY + height * 0.5;

    const group = new THREE.Group();
    group.position.set(cx, cy, 0);

    const bodyGeo = this._trackGeo(new THREE.BoxGeometry(width, height, depth));
    const bodyMesh = new THREE.Mesh(bodyGeo, this.materials.slateBody);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);

    // Bottom edge warning/steel soffit plate
    const soffitGeo = this._trackGeo(new THREE.BoxGeometry(width + 0.04, 0.1, depth + 0.06));
    const soffit = new THREE.Mesh(soffitGeo, this.materials.steel);
    soffit.position.y = -height * 0.5 + 0.05;
    soffit.castShadow = true;
    soffit.receiveShadow = true;
    group.add(soffit);

    // Back-wall support brackets connecting into mid-background
    const bracketCount = isBeam ? 2 : 3;
    const bracketGeo = this._trackGeo(new THREE.BoxGeometry(0.24, height * 0.9, 1.6));
    for (let i = 0; i < bracketCount; i++) {
      const frac = bracketCount === 1 ? 0.5 : i / (bracketCount - 1);
      const bx = -width * 0.38 + frac * width * 0.76;
      const b = new THREE.Mesh(bracketGeo, this.materials.midBg);
      b.position.set(bx, 0, -depth * 0.5 - 0.7);
      group.add(b);
    }

    // Vertical ribs on front face of tunnel
    if (!isBeam) {
      const ribGeo = this._trackGeo(new THREE.BoxGeometry(0.22, height + 0.04, 0.12));
      for (let rx = -width * 0.42; rx <= width * 0.42; rx += 1.4) {
        const rib = new THREE.Mesh(ribGeo, this.materials.slateTop);
        rib.position.set(rx, 0, depth * 0.5 + 0.04);
        rib.castShadow = true;
        group.add(rib);
      }
    }

    this.root.add(group);
  }

  _buildPushableBox(boxSpawn) {
    const s = boxSpawn.size;
    const group = new THREE.Group();
    group.position.set(boxSpawn.x, boxSpawn.y + s * 0.5, 0);

    const coreGeo = this._trackGeo(new THREE.BoxGeometry(s * 0.94, s * 0.94, s * 0.94));
    const core = new THREE.Mesh(coreGeo, this.materials.boxMain);
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    // Frame rails around edges (composite silhouette)
    const railThick = 0.09;
    const edgeGeoX = this._trackGeo(new THREE.BoxGeometry(s, railThick, railThick));
    const edgeGeoY = this._trackGeo(new THREE.BoxGeometry(railThick, s, railThick));
    const edgeGeoZ = this._trackGeo(new THREE.BoxGeometry(railThick, railThick, s));

    const off = s * 0.5 - railThick * 0.5;
    for (const sy of [-off, off]) {
      for (const sz of [-off, off]) {
        const rx = new THREE.Mesh(edgeGeoX, this.materials.boxTrim);
        rx.position.set(0, sy, sz);
        rx.castShadow = true;
        group.add(rx);
      }
    }
    for (const sx of [-off, off]) {
      for (const sz of [-off, off]) {
        const ry = new THREE.Mesh(edgeGeoY, this.materials.boxTrim);
        ry.position.set(sx, 0, sz);
        ry.castShadow = true;
        group.add(ry);
      }
    }
    for (const sx of [-off, off]) {
      for (const sy of [-off, off]) {
        const rz = new THREE.Mesh(edgeGeoZ, this.materials.boxTrim);
        rz.position.set(sx, sy, 0);
        rz.castShadow = true;
        group.add(rz);
      }
    }

    // Diagonal brace on front and back
    const braceGeo = this._trackGeo(new THREE.BoxGeometry(s * 1.12, 0.07, 0.04));
    for (const sz of [-s * 0.47, s * 0.47]) {
      const brace = new THREE.Mesh(braceGeo, this.materials.boxTrim);
      brace.position.set(0, 0, sz);
      brace.rotation.z = Math.PI * 0.25;
      group.add(brace);
    }

    this.root.add(group);
    this.boxMesh = group;
  }

  _buildOverheadLamp() {
    const l = Config.light;
    const group = new THREE.Group();
    group.position.set(l.lampPosX, l.lampPosY, l.lampPosZ);

    const cordGeo = this._trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 4.5, 8));
    const cord = new THREE.Mesh(cordGeo, this.materials.fgBlack);
    cord.position.y = 2.35;
    group.add(cord);

    const shadeGeo = this._trackGeo(new THREE.ConeGeometry(0.36, 0.26, 16, 1, true));
    const shadeMat = this.materials.steel.clone();
    shadeMat.side = THREE.DoubleSide;
    this._disposables.push(shadeMat);
    const shade = new THREE.Mesh(shadeGeo, shadeMat);
    shade.position.y = 0.08;
    group.add(shade);

    const bulbGeo = this._trackGeo(new THREE.SphereGeometry(0.085, 12, 12));
    const bulbMat = new THREE.MeshStandardMaterial({
      color: l.lampColor,
      emissive: l.lampColor,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    this._disposables.push(bulbMat);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.y = -0.02;
    group.add(bulb);

    this.lighting.setLampBulbMaterial(bulbMat);
    this.root.add(group);
  }

  _buildCheckpoints() {
    const postGeo = this._trackGeo(new THREE.CylinderGeometry(0.035, 0.045, 0.72, 8));
    const capGeo = this._trackGeo(new THREE.SphereGeometry(0.065, 10, 10));

    Config.arena.checkpoints.forEach((cp, index) => {
      const group = new THREE.Group();
      group.position.set(cp.x, cp.y - 0.05, -1.15);

      const post = new THREE.Mesh(postGeo, this.materials.steel);
      post.position.y = 0.36;
      post.castShadow = true;
      group.add(post);

      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0x3b4a58,
        emissive: 0x6ea6c8,
        emissiveIntensity: index === 0 ? 0.9 : 0.08,
        roughness: 0.3,
      });
      this._disposables.push(beaconMat);

      const cap = new THREE.Mesh(capGeo, beaconMat);
      cap.position.y = 0.75;
      group.add(cap);

      this.root.add(group);
      this.checkpointMeshes.push(beaconMat);
    });
  }

  _buildParallaxLayers() {
    const dl = Config.arena.depthLayers;

    // 1. Backdrop sky gradient plane
    const backdrop = new THREE.Group();
    backdrop.position.z = dl.backdropZ;
    const bgGeo = this._trackGeo(new THREE.PlaneGeometry(160, 70));
    const bgMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(Config.colors.backdropTop) },
        uBottom: { value: new THREE.Color(Config.colors.backdropBottom) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uBottom;
        varying vec2 vUv;
        void main() {
          vec3 col = mix(uBottom, uTop, smoothstep(0.15, 0.85, vUv.y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthWrite: false,
    });
    this._disposables.push(bgMat);
    const bgPlane = new THREE.Mesh(bgGeo, bgMat);
    bgPlane.position.y = 6;
    backdrop.add(bgPlane);
    this.root.add(backdrop);

    // 2. Far background industrial silhouettes
    const farBackground = new THREE.Group();
    farBackground.position.z = dl.farBackgroundZ;
    const towerGeo = this._trackGeo(new THREE.BoxGeometry(3.2, 22, 1.5));
    const archGeo = this._trackGeo(new THREE.BoxGeometry(10, 2.2, 1.2));
    for (let x = -12; x <= dl.arenaLength; x += 14) {
      const hScale = 0.7 + ((Math.sin(x * 0.37) * 0.5 + 0.5) * 0.8);
      const tower = new THREE.Mesh(towerGeo, this.materials.farBg);
      tower.scale.y = hScale;
      tower.position.set(x, 4 * hScale - 2, 0);
      farBackground.add(tower);

      const bridge = new THREE.Mesh(archGeo, this.materials.farBg);
      bridge.position.set(x + 7, 4.5 + Math.cos(x) * 1.4, -0.4);
      farBackground.add(bridge);
    }
    this.root.add(farBackground);

    // 3. Mid background industrial columns & pipes
    const midBackground = new THREE.Group();
    midBackground.position.z = dl.midBackgroundZ;
    const colGeo = this._trackGeo(new THREE.BoxGeometry(1.1, 18, 1.1));
    const pipeGeo = this._trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 16, 10));
    pipeGeo.rotateZ(Math.PI * 0.5);

    for (let x = -4; x <= dl.arenaLength; x += 11) {
      const col = new THREE.Mesh(colGeo, this.materials.midBg);
      col.position.set(x, 3, 0);
      midBackground.add(col);
    }
    for (let x = 4; x <= dl.arenaLength; x += 16) {
      const pipe = new THREE.Mesh(pipeGeo, this.materials.midBg);
      pipe.position.set(x, 5.2 + (x % 3) * 0.4, 0.3);
      midBackground.add(pipe);
    }
    this.root.add(midBackground);

    // 4. Foreground framing silhouettes
    const foreground = new THREE.Group();
    foreground.position.z = dl.foregroundZ;
    const fgBeamGeo = this._trackGeo(new THREE.BoxGeometry(0.45, 16, 0.45));
    for (const fx of [9, 31, 53, 77, 99]) {
      const fgBeam = new THREE.Mesh(fgBeamGeo, this.materials.fgBlack);
      fgBeam.position.set(fx, 4.5, 0);
      fgBeam.rotation.z = fx % 2 === 0 ? 0.04 : -0.05;
      foreground.add(fgBeam);
    }
    this.root.add(foreground);

    return {
      foreground,
      farBackground,
      backdrop,
    };
  }

  /**
   * Sync visual meshes with PhysicsWorld dynamic objects and checkpoint highlight.
   * @param {import('../physics/PhysicsWorld.js').PhysicsWorld} physics
   * @param {number} activeCheckpointIndex
   */
  sync(physics, activeCheckpointIndex) {
    if (this.boxMesh && physics.box) {
      this.boxMesh.position.set(
        physics.box.x,
        physics.box.y + physics.box.size * 0.5,
        0
      );
    }

    for (const p of physics.planks) {
      const item = this.plankMeshes.get(p.id);
      if (!item) continue;
      item.group.position.y = item.baseY + p.yOffset;
      item.group.rotation.z = p.rotZ;
      item.mesh.material.color.setHex(
        p.state === 'fallen' || p.timer > Config.arena.plankBreakTime * 0.55
          ? Config.colors.plankBroken
          : 0xffffff
      );
      item.group.visible = p.yOffset > -12;
    }

    this.checkpointMeshes.forEach((mat, idx) => {
      mat.emissiveIntensity = idx === activeCheckpointIndex ? 1.15 : 0.1;
    });
  }

  dispose() {
    for (const d of this._disposables) {
      d.dispose?.();
    }
  }
}
