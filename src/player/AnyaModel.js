/**
 * Procedural articulated Anya character rig with inverted-hull dark brown outlines,
 * spring-driven joints, trailing jacket hem flaps, stray hair strand, breathing/panting,
 * and squash-and-stretch responsiveness.
 */
import * as THREE from 'three';
import { Config } from '../core/Config.js';
import { Spring } from './Spring.js';

export class AnyaModel {
  constructor() {
    this.root = new THREE.Group();
    this.facingGroup = new THREE.Group();
    this.root.add(this.facingGroup);

    this._disposables = [];

    // Materials matching Config.colors with distinct roughness variation
    this.materials = {
      jacket: new THREE.MeshStandardMaterial({
        color: Config.colors.jacketRed,
        roughness: 0.78,
        metalness: 0.04,
      }),
      skin: new THREE.MeshStandardMaterial({
        color: Config.colors.skinPale,
        roughness: 0.64,
        metalness: 0.02,
      }),
      hair: new THREE.MeshStandardMaterial({
        color: Config.colors.hairDark,
        roughness: 0.52,
        metalness: 0.08,
      }),
      trousers: new THREE.MeshStandardMaterial({
        color: Config.colors.trousersDark,
        roughness: 0.85,
        metalness: 0.05,
      }),
      boots: new THREE.MeshStandardMaterial({
        color: Config.colors.bootsDark,
        roughness: 0.42,
        metalness: 0.15,
      }),
      outline: new THREE.MeshBasicMaterial({
        color: Config.colors.outlineBrown,
        side: THREE.BackSide,
      }),
    };
    Object.values(this.materials).forEach((m) => this._disposables.push(m));

    this._buildRig();
    this._initSprings();
  }

  _addOutlinedMesh(parent, geometry, material, outlineScale = true) {
    this._disposables.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    if (outlineScale && Config.player.outlineWidth > 0) {
      const outline = new THREE.Mesh(geometry, this.materials.outline);
      const s = 1 + Config.player.outlineWidth * 4.2;
      outline.scale.set(s, s, s);
      parent.add(outline);
    }
    return mesh;
  }

  _buildRig() {
    // Pelvis / root pivot (standing hip height ~0.68m)
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.68, 0);
    this.facingGroup.add(this.pelvis);

    const pelvisGeo = new THREE.BoxGeometry(0.22, 0.12, 0.24);
    this._addOutlinedMesh(this.pelvis, pelvisGeo, this.materials.trousers);

    // Torso pivot
    this.torso = new THREE.Group();
    this.torso.position.set(0, 0.05, 0);
    this.pelvis.add(this.torso);

    const chestGeo = new THREE.BoxGeometry(0.25, 0.34, 0.27);
    const chestMesh = this._addOutlinedMesh(this.torso, chestGeo, this.materials.jacket);
    chestMesh.position.y = 0.17;

    // Collar / hood fold
    const hoodGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.1, 10);
    const hoodMesh = this._addOutlinedMesh(this.torso, hoodGeo, this.materials.jacket);
    hoodMesh.position.set(-0.02, 0.35, 0);

    // Jacket Hem flaps (front, back, left, right) driven by spring
    this.hemBack = new THREE.Group();
    this.hemBack.position.set(-0.11, 0.03, 0);
    this.torso.add(this.hemBack);
    const hemBackGeo = new THREE.BoxGeometry(0.05, 0.2, 0.26);
    const hemBackMesh = this._addOutlinedMesh(this.hemBack, hemBackGeo, this.materials.jacket);
    hemBackMesh.position.set(0.01, -0.1, 0);

    this.hemFront = new THREE.Group();
    this.hemFront.position.set(0.11, 0.03, 0);
    this.torso.add(this.hemFront);
    const hemFrontGeo = new THREE.BoxGeometry(0.05, 0.18, 0.25);
    const hemFrontMesh = this._addOutlinedMesh(this.hemFront, hemFrontGeo, this.materials.jacket);
    hemFrontMesh.position.set(-0.01, -0.09, 0);

    // Head pivot
    this.head = new THREE.Group();
    this.head.position.set(0, 0.38, 0);
    this.torso.add(this.head);

    const neckGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.08, 8);
    const neck = this._addOutlinedMesh(this.head, neckGeo, this.materials.skin, false);
    neck.position.y = 0.03;

    const headGeo = new THREE.SphereGeometry(0.125, 14, 12);
    const headMesh = this._addOutlinedMesh(this.head, headGeo, this.materials.skin);
    headMesh.position.y = 0.16;
    headMesh.scale.set(1.04, 1.08, 0.96);

    // Hair cap & bob silhouette
    const hairCapGeo = new THREE.SphereGeometry(0.132, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const hairCap = this._addOutlinedMesh(this.head, hairCapGeo, this.materials.hair);
    hairCap.position.set(-0.015, 0.175, 0);
    hairCap.rotation.z = 0.22;

    const hairBackGeo = new THREE.BoxGeometry(0.11, 0.18, 0.23);
    const hairBack = this._addOutlinedMesh(this.head, hairBackGeo, this.materials.hair);
    hairBack.position.set(-0.08, 0.11, 0);

    // Stray hair strand on crown (spring-driven)
    this.strayHair = new THREE.Group();
    this.strayHair.position.set(-0.02, 0.29, 0.02);
    this.head.add(this.strayHair);
    const strandGeo = new THREE.ConeGeometry(0.022, 0.11, 6);
    const strandMesh = this._addOutlinedMesh(this.strayHair, strandGeo, this.materials.hair, false);
    strandMesh.position.set(-0.03, 0.04, 0);
    strandMesh.rotation.z = 0.65;

    // Legs (+Z = left side, -Z = right side; character faces +X in local space)
    this.leftLeg = this._makeLeg(0.08);
    this.rightLeg = this._makeLeg(-0.08);
    this.pelvis.add(this.leftLeg.hip);
    this.pelvis.add(this.rightLeg.hip);

    // Arms
    this.leftArm = this._makeArm(0.165);
    this.rightArm = this._makeArm(-0.165);
    this.torso.add(this.leftArm.shoulder);
    this.torso.add(this.rightArm.shoulder);
  }

  _makeLeg(zOffset) {
    const hip = new THREE.Group();
    hip.position.set(0, -0.04, zOffset);

    const thighGeo = new THREE.CapsuleGeometry(0.052, 0.24, 4, 8);
    const thigh = this._addOutlinedMesh(hip, thighGeo, this.materials.trousers);
    thigh.position.y = -0.15;

    const knee = new THREE.Group();
    knee.position.set(0, -0.31, 0);
    hip.add(knee);

    const shinGeo = new THREE.CapsuleGeometry(0.044, 0.23, 4, 8);
    const shin = this._addOutlinedMesh(knee, shinGeo, this.materials.trousers);
    shin.position.y = -0.14;

    const bootGeo = new THREE.BoxGeometry(0.17, 0.085, 0.1);
    const boot = this._addOutlinedMesh(knee, bootGeo, this.materials.boots);
    boot.position.set(0.035, -0.29, 0);

    return { hip, knee };
  }

  _makeArm(zOffset) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 0.29, zOffset);

    const upperGeo = new THREE.CapsuleGeometry(0.042, 0.19, 4, 8);
    const upper = this._addOutlinedMesh(shoulder, upperGeo, this.materials.jacket);
    upper.position.y = -0.11;

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.23, 0);
    shoulder.add(elbow);

    const foreGeo = new THREE.CapsuleGeometry(0.035, 0.17, 4, 8);
    const fore = this._addOutlinedMesh(elbow, foreGeo, this.materials.jacket);
    fore.position.y = -0.1;

    const handGeo = new THREE.SphereGeometry(0.036, 8, 8);
    const hand = this._addOutlinedMesh(elbow, handGeo, this.materials.skin, false);
    hand.position.y = -0.22;

    return { shoulder, elbow };
  }

  _initSprings() {
    const a = Config.animation;
    const jS = a.jointStiffness;
    const jD = a.jointDamping;

    this.springs = {
      pelvisY: new Spring(0.68, jS, jD),
      torsoLean: new Spring(0, jS, jD),
      headPitch: new Spring(0, jS, jD),
      lHip: new Spring(0, jS, jD),
      lKnee: new Spring(0, jS, jD),
      rHip: new Spring(0, jS, jD),
      rKnee: new Spring(0, jS, jD),
      lShoulder: new Spring(0, jS, jD),
      lElbow: new Spring(0, jS, jD),
      rShoulder: new Spring(0, jS, jD),
      rElbow: new Spring(0, jS, jD),
      hemBack: new Spring(0, a.hemStiffness, a.hemDamping),
      hemFront: new Spring(0, a.hemStiffness, a.hemDamping),
      hair: new Spring(0, a.hairStiffness, a.hairDamping),
      squashY: new Spring(1, 210, 18),
    };

    this._yaw = 0; // 0 = facing +X, Math.PI = facing -X
    this._cycle = 0;
  }

  /**
   * Trigger a vertical squash/stretch impulse (on jump or landing).
   * @param {number} impulse
   */
  triggerSquash(impulse) {
    this.springs.squashY.impulse(impulse);
  }

  /**
   * Update procedural pose and springs for the current frame.
   * @param {number} dt
   * @param {object} s
   */
  update(dt, s) {
    const a = Config.animation;
    const clampedDt = Math.min(dt, 0.05);

    // Sync spring tunables from live Config
    for (const key of [
      'pelvisY',
      'torsoLean',
      'headPitch',
      'lHip',
      'lKnee',
      'rHip',
      'rKnee',
      'lShoulder',
      'lElbow',
      'rShoulder',
      'rElbow',
    ]) {
      this.springs[key].stiffness = a.jointStiffness;
      this.springs[key].damping = a.jointDamping;
    }
    this.springs.hemBack.stiffness = a.hemStiffness;
    this.springs.hemBack.damping = a.hemDamping;
    this.springs.hemFront.stiffness = a.hemStiffness;
    this.springs.hemFront.damping = a.hemDamping;
    this.springs.hair.stiffness = a.hairStiffness;
    this.springs.hair.damping = a.hairDamping;

    // Facing turn smoothing (0 for +X, PI for -X, facing camera slightly via headLookYaw)
    const targetYaw = s.facing >= 0 ? 0.14 : Math.PI - 0.14;
    this._yaw = THREE.MathUtils.damp(this._yaw, targetYaw, a.turnSmoothSpeed, clampedDt);
    this.facingGroup.rotation.y = this._yaw;

    // Subtle head look toward camera / direction
    this.head.rotation.y = s.facing >= 0 ? -a.headLookYaw : a.headLookYaw;

    // Default target angles
    let pelvisY = 0.68;
    let torsoLean = 0;
    let headPitch = 0;
    let lHip = 0;
    let lKnee = 0;
    let rHip = 0;
    let rKnee = 0;
    let lShoulder = 0;
    let lElbow = 0.15;
    let rShoulder = 0;
    let rElbow = 0.15;

    const absVx = Math.abs(s.vx);

    if (s.state === 'idle' || s.state === 'landLight') {
      const breathFreq = s.pant > 0.25 ? a.pantBreathFreq : a.idleBreathFreq;
      const breathAmp = 0.012 + s.pant * 0.025;
      const breath = Math.sin(s.time * breathFreq);
      pelvisY = 0.675 + breath * breathAmp * 0.5;
      torsoLean = -0.04 + breath * breathAmp * 1.6;
      headPitch = -breath * breathAmp * 1.1;
      lHip = 0.05;
      lKnee = -0.08;
      rHip = -0.04;
      rKnee = -0.04;
      lShoulder = -0.06;
      rShoulder = 0.06;
      lElbow = 0.22;
      rElbow = 0.22;
    } else if (s.state === 'walk') {
      const speedNorm = Math.min(1.2, absVx / Config.player.walkSpeed);
      this._cycle += clampedDt * a.walkCycleFreq * Math.max(0.55, speedNorm);
      const ph = this._cycle;
      pelvisY = 0.67 + Math.abs(Math.sin(ph)) * 0.035;
      torsoLean = -0.09;
      headPitch = 0.04;
      lHip = Math.sin(ph) * 0.56;
      rHip = Math.sin(ph + Math.PI) * 0.56;
      lKnee = Math.min(0, -Math.max(0, Math.cos(ph)) * 0.72 - 0.1);
      rKnee = Math.min(0, -Math.max(0, Math.cos(ph + Math.PI)) * 0.72 - 0.1);
      lShoulder = Math.sin(ph + Math.PI) * 0.42;
      rShoulder = Math.sin(ph) * 0.42;
      lElbow = 0.35 + Math.max(0, lShoulder) * 0.35;
      rElbow = 0.35 + Math.max(0, rShoulder) * 0.35;
    } else if (s.state === 'run') {
      const speedNorm = Math.min(1.25, absVx / Config.player.runSpeed);
      this._cycle += clampedDt * a.runCycleFreq * Math.max(0.7, speedNorm);
      const ph = this._cycle;
      pelvisY = 0.63 + Math.abs(Math.sin(ph)) * 0.065;
      torsoLean = -0.26;
      headPitch = 0.16;
      lHip = Math.sin(ph) * 0.92;
      rHip = Math.sin(ph + Math.PI) * 0.92;
      lKnee = Math.min(0, -Math.max(0, Math.cos(ph)) * 1.18 - 0.12);
      rKnee = Math.min(0, -Math.max(0, Math.cos(ph + Math.PI)) * 1.18 - 0.12);
      lShoulder = Math.sin(ph + Math.PI) * 0.85;
      rShoulder = Math.sin(ph) * 0.85;
      lElbow = 0.95;
      rElbow = 0.95;
    } else if (s.state === 'skid') {
      pelvisY = 0.56;
      torsoLean = 0.24;
      headPitch = -0.14;
      lHip = 0.62;
      lKnee = -0.35;
      rHip = -0.42;
      rKnee = -0.58;
      lShoulder = -0.65;
      rShoulder = 0.52;
      lElbow = 0.45;
      rElbow = 0.45;
    } else if (s.state === 'crouch') {
      const moving = absVx > 0.15;
      if (moving) {
        this._cycle += clampedDt * a.crouchCycleFreq;
      }
      const ph = this._cycle;
      const stride = moving ? Math.sin(ph) * 0.42 : 0;
      pelvisY = 0.44 + (moving ? Math.abs(Math.sin(ph)) * 0.025 : 0);
      torsoLean = -0.48;
      headPitch = 0.38;
      lHip = 0.68 + stride;
      lKnee = -1.25;
      rHip = 0.62 - stride;
      rKnee = -1.2;
      lShoulder = 0.25 - stride * 0.5;
      rShoulder = 0.25 + stride * 0.5;
      lElbow = 0.85;
      rElbow = 0.85;
    } else if (s.state === 'crawl') {
      const moving = absVx > 0.1;
      if (moving) {
        this._cycle += clampedDt * a.crawlCycleFreq;
      }
      const ph = this._cycle;
      const crawlSwing = moving ? Math.sin(ph) * 0.48 : 0;
      // Prone quadruped pose fitting cleanly inside 0.56m crawlHeight
      pelvisY = 0.22;
      torsoLean = -1.32;
      headPitch = 1.05;
      lHip = 0.85 + crawlSwing;
      lKnee = -1.55;
      rHip = 0.85 - crawlSwing;
      rKnee = -1.55;
      lShoulder = 1.15 - crawlSwing;
      rShoulder = 1.15 + crawlSwing;
      lElbow = 0.3;
      rElbow = 0.3;
    } else if (s.state === 'jump') {
      pelvisY = 0.7;
      torsoLean = -0.14;
      headPitch = 0.06;
      lHip = 0.65;
      lKnee = -0.95;
      rHip = -0.25;
      rKnee = -0.45;
      lShoulder = 1.1;
      rShoulder = -0.45;
      lElbow = 0.45;
      rElbow = 0.55;
    } else if (s.state === 'fall') {
      const flail = Math.sin(s.time * a.fallFlailFreq);
      pelvisY = 0.69;
      torsoLean = 0.08;
      headPitch = -0.12;
      lHip = 0.35 + flail * 0.12;
      lKnee = -0.65;
      rHip = -0.15 - flail * 0.12;
      rKnee = -0.55;
      lShoulder = 1.45 + flail * 0.32;
      rShoulder = 1.25 - flail * 0.32;
      lElbow = 0.35;
      rElbow = 0.35;
    } else if (s.state === 'landHeavy') {
      pelvisY = 0.42;
      torsoLean = -0.45;
      headPitch = 0.25;
      lHip = 0.78;
      lKnee = -1.35;
      rHip = 0.64;
      rKnee = -1.2;
      lShoulder = 0.42;
      rShoulder = -0.35;
      lElbow = 0.7;
      rElbow = 0.7;
    } else if (s.state === 'stumble') {
      pelvisY = 0.35;
      torsoLean = -0.82;
      headPitch = 0.45;
      lHip = 0.9;
      lKnee = -1.45;
      rHip = -0.25;
      rKnee = -0.85;
      lShoulder = 1.1;
      rShoulder = 0.95;
      lElbow = 0.6;
      rElbow = 0.6;
    } else if (s.state === 'hang') {
      const sway = Math.sin(s.time * 2.4) * 0.05;
      pelvisY = 0.56;
      torsoLean = -0.06;
      headPitch = 0.22;
      lHip = 0.14 + sway;
      lKnee = -0.25;
      rHip = -0.05 + sway;
      rKnee = -0.35;
      lShoulder = 2.85;
      rShoulder = 2.85;
      lElbow = 0.15;
      rElbow = 0.15;
    } else if (s.state === 'climb') {
      const p = s.climbProgress || 0;
      pelvisY = THREE.MathUtils.lerp(0.48, 0.66, p);
      torsoLean = -0.52 * (1 - p * 0.6);
      headPitch = 0.28 * (1 - p);
      lHip = THREE.MathUtils.lerp(0.85, 0.25, p);
      lKnee = THREE.MathUtils.lerp(-1.35, -0.4, p);
      rHip = THREE.MathUtils.lerp(0.4, -0.1, p);
      rKnee = THREE.MathUtils.lerp(-0.9, -0.2, p);
      lShoulder = THREE.MathUtils.lerp(2.4, 0.5, p);
      rShoulder = THREE.MathUtils.lerp(2.4, 0.5, p);
      lElbow = 0.9;
      rElbow = 0.9;
    } else if (s.state === 'push' || s.state === 'pull') {
      const moving = absVx > 0.08;
      if (moving) {
        this._cycle += clampedDt * 6.5;
      }
      const ph = this._cycle;
      const stride = moving ? Math.sin(ph) * 0.46 : 0.15;
      pelvisY = 0.58;
      torsoLean = s.state === 'push' ? -0.42 : 0.24;
      headPitch = s.state === 'push' ? 0.22 : -0.1;
      lHip = 0.25 + stride;
      lKnee = -0.55;
      rHip = -0.15 - stride;
      rKnee = -0.45;
      lShoulder = 1.48;
      rShoulder = 1.48;
      lElbow = s.state === 'push' ? 0.28 : 0.12;
      rElbow = s.state === 'push' ? 0.28 : 0.12;
    }

    // Step springs
    this.pelvis.position.y = this.springs.pelvisY.step(clampedDt, pelvisY);
    this.torso.rotation.z = this.springs.torsoLean.step(clampedDt, torsoLean);
    this.head.rotation.z = this.springs.headPitch.step(clampedDt, headPitch);

    this.leftLeg.hip.rotation.z = this.springs.lHip.step(clampedDt, lHip);
    this.leftLeg.knee.rotation.z = this.springs.lKnee.step(clampedDt, lKnee);
    this.rightLeg.hip.rotation.z = this.springs.rHip.step(clampedDt, rHip);
    this.rightLeg.knee.rotation.z = this.springs.rKnee.step(clampedDt, rKnee);

    this.leftArm.shoulder.rotation.z = this.springs.lShoulder.step(clampedDt, lShoulder);
    this.leftArm.elbow.rotation.z = this.springs.lElbow.step(clampedDt, lElbow);
    this.rightArm.shoulder.rotation.z = this.springs.rShoulder.step(clampedDt, rShoulder);
    this.rightArm.elbow.rotation.z = this.springs.rElbow.step(clampedDt, rElbow);

    // Jacket hem & stray hair react to local horizontal velocity & vertical velocity
    const localForwardSpeed = s.vx * s.facing;
    const hemLag = THREE.MathUtils.clamp(localForwardSpeed * 0.085, -0.45, 0.55);
    const verticalFlare = THREE.MathUtils.clamp(-s.vy * 0.035, -0.2, 0.45);
    this.hemBack.rotation.z = this.springs.hemBack.step(
      clampedDt,
      -0.08 - hemLag - verticalFlare
    );
    this.hemFront.rotation.z = this.springs.hemFront.step(
      clampedDt,
      0.05 - hemLag * 0.4 + verticalFlare * 0.5
    );

    const hairTarget = -0.15 - hemLag * 0.9 - THREE.MathUtils.clamp(s.vy * 0.04, -0.3, 0.4);
    this.strayHair.rotation.z = this.springs.hair.step(clampedDt, hairTarget);

    // Squash & stretch volume-preserving scale
    const sy = THREE.MathUtils.clamp(this.springs.squashY.step(clampedDt, 1), 0.72, 1.28);
    const sxz = 1 / Math.sqrt(sy);
    this.facingGroup.scale.set(sxz, sy, sxz);
  }

  dispose() {
    for (const d of this._disposables) {
      d.dispose?.();
    }
  }
}
