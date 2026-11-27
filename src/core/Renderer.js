/**
 * Manages the Three.js WebGLRenderer, software-WebGL detection,
 * procedural RoomEnvironment IBL, and viewport resize handling.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Config } from './Config.js';

function detectSoftwareWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class Renderer {
  /**
   * @param {HTMLElement} container
   * @param {THREE.Scene} scene
   * @param {import('./EventBus.js').EventBus} eventBus
   */
  constructor(container, scene, eventBus) {
    this.container = container;
    this.scene = scene;
    this.eventBus = eventBus;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.instance = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });

    this.instance.outputColorSpace = THREE.SRGBColorSpace;
    this.instance.toneMapping = THREE.ACESFilmicToneMapping;
    this.instance.toneMappingExposure = Config.renderer.toneMappingExposure;
    this.instance.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, Config.renderer.maxPixelRatio)
    );
    this.instance.setSize(window.innerWidth, window.innerHeight);

    this.instance.shadowMap.enabled = !this.isSoftwareGl;
    this.instance.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.instance.domElement);

    // Subtle procedural studio environment for readable material shading
    const pmremGenerator = new THREE.PMREMGenerator(this.instance);
    const roomEnv = new RoomEnvironment();
    this._envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this._envTarget.texture;
    if ('environmentIntensity' in this.scene) {
      this.scene.environmentIntensity = Config.renderer.environmentIntensity;
    }
    roomEnv.dispose();
    pmremGenerator.dispose();

    this._onResize = this._handleResize.bind(this);
    window.addEventListener('resize', this._onResize);
  }

  _handleResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.instance.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, Config.renderer.maxPixelRatio)
    );
    this.instance.setSize(width, height);
    this.eventBus.emit('renderer:resized', {
      width,
      height,
      pixelRatio: this.instance.getPixelRatio(),
    });
  }

  /**
   * Direct render fallback used when post-processing is bypassed.
   * @param {THREE.Scene} scene
   * @param {THREE.Camera} camera
   */
  render(scene, camera) {
    this.instance.render(scene, camera);
  }

  /**
   * Dispose GPU resources and DOM listeners.
   */
  dispose() {
    window.removeEventListener('resize', this._onResize);
    if (this._envTarget) this._envTarget.dispose();
    this.instance.dispose();
    if (this.instance.domElement.parentNode === this.container) {
      this.container.removeChild(this.instance.domElement);
    }
  }
}
