/**
 * Configures background-matched FogExp2 and 3 transparent depth fog planes
 * positioned in front of and behind the gameplay plane with triangular dithering
 * applied exclusively to the fog gradient.
 */
import * as THREE from 'three';
import { Config } from '../core/Config.js';

const FogPlaneShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    uniform float uBottomBias;
    uniform float uDitherStrength;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      // Vertical depth mist gradient: denser in the lower abyss/floor, fading up
      float vertical = pow(1.0 - smoothstep(0.05, 0.95, vUv.y), uBottomBias);
      float edgeFade = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
      float alpha = clamp(vertical * edgeFade * uOpacity, 0.0, 1.0);

      // Triangular dithering applied strictly on the fog gradient
      float d1 = hash12(gl_FragCoord.xy);
      float d2 = hash12(gl_FragCoord.xy + 19.7);
      vec3 ditheredColor = max(uColor + (d1 - d2) * uDitherStrength, 0.0);

      gl_FragColor = vec4(ditheredColor, alpha);
    }
  `,
};

export class Fog {
  /**
   * @param {THREE.Scene} scene
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(scene, eventBus) {
    this.scene = scene;
    this.eventBus = eventBus;
    this._planes = [];
    this._disposables = [];

    const color = new THREE.Color(Config.fog.color);
    this.scene.background = color.clone();
    this.instance = new THREE.FogExp2(Config.fog.color, Config.fog.density);
    this.scene.fog = this.instance;

    this._buildFogPlanes();

    this.eventBus.on('config:changed', () => {
      this.syncConfig();
    });
  }

  _buildFogPlanes() {
    const color = new THREE.Color(Config.fog.color);
    for (let i = 0; i < Config.fog.planes.length; i++) {
      const p = Config.fog.planes[i];
      const geo = new THREE.PlaneGeometry(70, p.height);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: color.clone() },
          uOpacity: { value: p.opacity },
          uBottomBias: { value: p.bottomBias },
          uDitherStrength: { value: Config.fog.ditherStrength },
        },
        vertexShader: FogPlaneShader.vertexShader,
        fragmentShader: FogPlaneShader.fragmentShader,
        transparent: true,
        depthWrite: false,
        fog: false,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(Config.player.spawnX, p.baseY + p.height * 0.5, p.z);
      mesh.renderOrder = p.z > 0 ? 5 : -2;
      this.scene.add(mesh);

      this._planes.push({ mesh, mat, cfg: p });
      this._disposables.push(geo, mat);
    }
  }

  /**
   * Keep fog planes centered horizontally on the active camera.
   * @param {number} cameraX
   */
  update(cameraX) {
    for (const item of this._planes) {
      item.mesh.position.x = cameraX;
    }
  }

  /**
   * Apply current Config.fog values to scene fog, background, and depth fog planes.
   */
  syncConfig() {
    this.instance.color.setHex(Config.fog.color);
    this.instance.density = Config.fog.density;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(Config.fog.color);
    }
    for (const item of this._planes) {
      item.mat.uniforms.uColor.value.setHex(Config.fog.color);
      item.mat.uniforms.uOpacity.value = item.cfg.opacity;
      item.mat.uniforms.uDitherStrength.value = Config.fog.ditherStrength;
    }
  }

  dispose() {
    for (const d of this._disposables) {
      d.dispose?.();
    }
    this._disposables.length = 0;
  }
}
