/**
 * Static solid platform, slope, overhead block, and floating beam entity.
 * Builds lighter slate floor caps with crisp front-edge highlights so walkable
 * ledges read clearly against the dark background.
 */
import * as THREE from 'three';
import { Config } from '../../core/Config.js';
import { Entity } from '../Entity.js';

export class Platform extends Entity {
  /**
   * @param {string} id
   * @param {object} collider
   */
  constructor(id, collider = null) {
    super(id);
    this.collider = collider;
    this.slope = null;
  }

  /**
   * Build a standard rectangular platform with top slab, front edge highlight,
   * optional moss strip, ledge trim, and deep pier into the pit.
   */
  static createBoxPlatform(id, opts, materials) {
    const {
      x,
      width,
      topY,
      thickness,
      ledgeLeft = false,
      ledgeRight = false,
      mossTop = true,
      pier = true,
    } = opts;

    const depth = Config.arena.platformDepth;
    const edgeH = Config.arena.edgeHighlightHeight;
    const edgeD = Config.arena.edgeHighlightDepth;
    const cx = x + width * 0.5;

    const entity = new Platform(id, {
      id,
      minX: x,
      maxX: x + width,
      minY: topY - thickness,
      maxY: topY,
      ledgeLeft,
      ledgeRight,
    });

    entity.group.position.set(cx, topY - thickness * 0.5, 0);

    const bodyGeo = entity.track(new THREE.BoxGeometry(width, thickness, depth));
    const bodyMesh = new THREE.Mesh(bodyGeo, materials.slateBody);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    entity.group.add(bodyMesh);

    const capH = 0.16;
    const capGeo = entity.track(new THREE.BoxGeometry(width + 0.04, capH, depth + 0.08));
    const capMesh = new THREE.Mesh(capGeo, materials.slateTop);
    capMesh.position.y = thickness * 0.5 - capH * 0.5;
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    entity.group.add(capMesh);

    // Crisp front walkable-floor edge highlight strip
    const frontEdgeGeo = entity.track(new THREE.BoxGeometry(width + 0.06, edgeH, edgeD));
    const frontEdge = new THREE.Mesh(frontEdgeGeo, materials.edgeHighlight);
    frontEdge.position.set(0, thickness * 0.5 - edgeH * 0.5 + 0.004, depth * 0.5 + 0.02);
    frontEdge.receiveShadow = true;
    entity.group.add(frontEdge);

    if (mossTop && width >= 2.0) {
      const mossGeo = entity.track(new THREE.BoxGeometry(width * 0.72, 0.04, 0.45));
      const mossMesh = new THREE.Mesh(mossGeo, materials.moss);
      mossMesh.position.set(0, thickness * 0.5 + 0.015, -depth * 0.36);
      mossMesh.receiveShadow = true;
      entity.group.add(mossMesh);
    }

    if (ledgeLeft || ledgeRight) {
      const trimGeo = entity.track(new THREE.BoxGeometry(0.08, 0.09, depth + 0.1));
      if (ledgeLeft) {
        const leftTrim = new THREE.Mesh(trimGeo, materials.ledgeEdge);
        leftTrim.position.set(-width * 0.5 - 0.01, thickness * 0.5 - 0.045, 0);
        leftTrim.receiveShadow = true;
        entity.group.add(leftTrim);
      }
      if (ledgeRight) {
        const rightTrim = new THREE.Mesh(trimGeo, materials.ledgeEdge);
        rightTrim.position.set(width * 0.5 + 0.01, thickness * 0.5 - 0.045, 0);
        rightTrim.receiveShadow = true;
        entity.group.add(rightTrim);
      }
    }

    if (pier) {
      const pierHeight = 10;
      const pierW = Math.min(width * 0.65, 3.2);
      const pierGeo = entity.track(new THREE.BoxGeometry(pierW, pierHeight, depth * 0.78));
      const pierMesh = new THREE.Mesh(pierGeo, materials.slateBody);
      pierMesh.position.set(0, -thickness * 0.5 - pierHeight * 0.5, 0);
      pierMesh.receiveShadow = true;
      entity.group.add(pierMesh);
    }

    return entity;
  }

  /**
   * Build an angled walkable slope with front edge highlight.
   */
  static createSlope(id, slopeCfg, materials) {
    const depth = Config.arena.platformDepth;
    const entity = new Platform(id, null);
    entity.slope = {
      id,
      x0: slopeCfg.x0,
      x1: slopeCfg.x1,
      yLeft: slopeCfg.yLeft,
      yRight: slopeCfg.yRight,
      thickness: slopeCfg.thickness,
    };

    const shape = new THREE.Shape();
    shape.moveTo(slopeCfg.x0, slopeCfg.yLeft);
    shape.lineTo(slopeCfg.x1, slopeCfg.yRight);
    shape.lineTo(slopeCfg.x1, slopeCfg.yRight - slopeCfg.thickness - 10);
    shape.lineTo(slopeCfg.x0, slopeCfg.yLeft - slopeCfg.thickness - 10);
    shape.closePath();

    const geo = entity.track(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }));
    geo.translate(0, 0, -depth * 0.5);
    const mesh = new THREE.Mesh(geo, materials.slateBody);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    entity.group.add(mesh);

    const dx = slopeCfg.x1 - slopeCfg.x0;
    const dy = slopeCfg.yRight - slopeCfg.yLeft;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const midX = (slopeCfg.x0 + slopeCfg.x1) * 0.5;
    const midY = (slopeCfg.yLeft + slopeCfg.yRight) * 0.5;

    const capGeo = entity.track(new THREE.BoxGeometry(len + 0.04, 0.16, depth + 0.08));
    const cap = new THREE.Mesh(capGeo, materials.slateTop);
    cap.position.set(midX, midY - 0.07, 0);
    cap.rotation.z = angle;
    cap.castShadow = true;
    cap.receiveShadow = true;
    entity.group.add(cap);

    const edgeGeo = entity.track(
      new THREE.BoxGeometry(len + 0.06, Config.arena.edgeHighlightHeight, Config.arena.edgeHighlightDepth)
    );
    const edge = new THREE.Mesh(edgeGeo, materials.edgeHighlight);
    edge.position.set(midX, midY - 0.02, depth * 0.5 + 0.02);
    edge.rotation.z = angle;
    edge.receiveShadow = true;
    entity.group.add(edge);

    return entity;
  }

  /**
   * Build an overhead block (low bar or crawl tunnel).
   */
  static createOverheadBlock(id, cfg, isBeam, materials) {
    const depth = Config.arena.platformDepth;
    const entity = new Platform(id, {
      id,
      minX: cfg.x,
      maxX: cfg.x + cfg.width,
      minY: cfg.bottomY,
      maxY: cfg.bottomY + cfg.height,
      ledgeLeft: false,
      ledgeRight: false,
    });

    entity.group.position.set(cfg.x + cfg.width * 0.5, cfg.bottomY + cfg.height * 0.5, 0);

    const bodyGeo = entity.track(new THREE.BoxGeometry(cfg.width, cfg.height, depth));
    const bodyMesh = new THREE.Mesh(bodyGeo, materials.slateBody);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    entity.group.add(bodyMesh);

    const soffitGeo = entity.track(new THREE.BoxGeometry(cfg.width + 0.04, 0.1, depth + 0.06));
    const soffit = new THREE.Mesh(soffitGeo, materials.edgeHighlight);
    soffit.position.y = -cfg.height * 0.5 + 0.05;
    soffit.castShadow = true;
    soffit.receiveShadow = true;
    entity.group.add(soffit);

    const bracketCount = isBeam ? 2 : 3;
    const bracketGeo = entity.track(new THREE.BoxGeometry(0.24, cfg.height * 0.9, 1.6));
    for (let i = 0; i < bracketCount; i++) {
      const frac = bracketCount === 1 ? 0.5 : i / (bracketCount - 1);
      const bx = -cfg.width * 0.38 + frac * cfg.width * 0.76;
      const b = new THREE.Mesh(bracketGeo, materials.midBg);
      b.position.set(bx, 0, -depth * 0.5 - 0.7);
      entity.group.add(b);
    }

    if (!isBeam) {
      const ribGeo = entity.track(new THREE.BoxGeometry(0.22, cfg.height + 0.04, 0.12));
      for (let rx = -cfg.width * 0.42; rx <= cfg.width * 0.42; rx += 1.4) {
        const rib = new THREE.Mesh(ribGeo, materials.slateTop);
        rib.position.set(rx, 0, depth * 0.5 + 0.04);
        rib.castShadow = true;
        entity.group.add(rib);
      }
    }

    return entity;
  }

  /**
   * Build a floating beam with steel girder underside and top-front edge highlight.
   */
  static createBeam(id, cfg, materials) {
    const depth = Config.arena.platformDepth;
    const entity = new Platform(id, {
      id,
      minX: cfg.x,
      maxX: cfg.x + cfg.width,
      minY: cfg.topY - cfg.height,
      maxY: cfg.topY,
      ledgeLeft: true,
      ledgeRight: true,
    });

    entity.group.position.set(cfg.x + cfg.width * 0.5, cfg.topY - cfg.height * 0.5, 0);

    const mainGeo = entity.track(new THREE.BoxGeometry(cfg.width, cfg.height, depth * 0.86));
    const mainMesh = new THREE.Mesh(mainGeo, materials.slateTop);
    mainMesh.castShadow = true;
    mainMesh.receiveShadow = true;
    entity.group.add(mainMesh);

    const edgeGeo = entity.track(
      new THREE.BoxGeometry(cfg.width + 0.04, Config.arena.edgeHighlightHeight, Config.arena.edgeHighlightDepth)
    );
    const edge = new THREE.Mesh(edgeGeo, materials.edgeHighlight);
    edge.position.set(0, cfg.height * 0.5 - Config.arena.edgeHighlightHeight * 0.5, depth * 0.43 + 0.02);
    entity.group.add(edge);

    const girderGeo = entity.track(new THREE.BoxGeometry(cfg.width * 0.92, 0.14, depth * 0.5));
    const girderMesh = new THREE.Mesh(girderGeo, materials.steel);
    girderMesh.position.y = -cfg.height * 0.5 - 0.06;
    girderMesh.castShadow = true;
    entity.group.add(girderMesh);

    const strutGeo = entity.track(new THREE.BoxGeometry(0.18, 8.0, 0.18));
    const strutMesh = new THREE.Mesh(strutGeo, materials.midBg);
    strutMesh.position.set(0, -4.0, -depth * 0.45);
    entity.group.add(strutMesh);

    return entity;
  }
}
