/**
 * Post-processing pipeline combining subtle bloom, cool desaturated color grading,
 * vignette, film grain, and triangular dithering to eliminate fog banding.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Config } from '../core/Config.js';

const AtmosphereShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignetteOffset: { value: Config.postProcessing.vignetteOffset },
    uVignetteDarkness: { value: Config.postProcessing.vignetteDarkness },
    uGrainIntensity: { value: Config.postProcessing.grainIntensity },
    uDesaturation: { value: Config.postProcessing.desaturation },
    uCoolTintStrength: { value: Config.postProcessing.coolTintStrength },
    uDitherStrength: { value: Config.postProcessing.ditherStrength },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignetteOffset;
    uniform float uVignetteDarkness;
    uniform float uGrainIntensity;
    uniform float uDesaturation;
    uniform float uCoolTintStrength;
    uniform float uDitherStrength;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Desaturate slightly and push shadows toward cold night-blue/slate
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, vec3(luma), uDesaturation);

      vec3 coolShadowTint = vec3(0.76, 0.88, 1.04);
      float shadowWeight = 1.0 - smoothstep(0.0, 0.55, luma);
      col = mix(col, col * coolShadowTint, uCoolTintStrength * (0.4 + 0.6 * shadowWeight));

      // Vignette
      vec2 centered = (vUv - 0.5) * vec2(uVignetteOffset * 1.4, uVignetteOffset);
      float vig = smoothstep(0.95, 0.22, dot(centered, centered));
      col *= mix(1.0 - uVignetteDarkness, 1.0, vig);

      // Subtle animated film grain
      float grain = hash12(vUv * 1200.0 + fract(uTime * 17.3) * 100.0) - 0.5;
      col += grain * uGrainIntensity;

      // Triangular-like dither to break up dark fog gradients
      float d1 = hash12(gl_FragCoord.xy + fract(uTime) * 13.0);
      float d2 = hash12(gl_FragCoord.xy + 19.7 + fract(uTime) * 7.0);
      col += (d1 - d2) * uDitherStrength;

      gl_FragColor = vec4(max(col, 0.0), texel.a);
    }
  `,
};

export class PostProcessing {
  /**
   * @param {import('../core/Renderer.js').Renderer} rendererWrapper
   * @param {THREE.Scene} scene
   * @param {THREE.Camera} camera
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(rendererWrapper, scene, camera, eventBus) {
    this.rendererWrapper = rendererWrapper;
    this.renderer = rendererWrapper.instance;
    this.scene = scene;
    this.camera = camera;
    this.eventBus = eventBus;
    this.enabled = !rendererWrapper.isSoftwareGl;

    const width = window.innerWidth;
    const height = window.innerHeight;

    const renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: this.enabled ? 2 : 0,
    });

    this.composer = new EffectComposer(this.renderer, renderTarget);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      Config.postProcessing.bloomStrength,
      Config.postProcessing.bloomRadius,
      Config.postProcessing.bloomThreshold
    );
    this.composer.addPass(this.bloomPass);

    this.atmospherePass = new ShaderPass(AtmosphereShader);
    this.composer.addPass(this.atmospherePass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.eventBus.on('renderer:resized', ({ width: w, height: h }) => {
      this.composer.setSize(w, h);
      this.bloomPass.resolution.set(w, h);
    });

    this.eventBus.on('config:changed', () => {
      this.syncConfig();
    });
  }

  /**
   * Sync post-processing pass uniforms with Config.postProcessing.
   */
  syncConfig() {
    const pp = Config.postProcessing;
    this.bloomPass.strength = pp.bloomStrength;
    this.bloomPass.radius = pp.bloomRadius;
    this.bloomPass.threshold = pp.bloomThreshold;

    const u = this.atmospherePass.uniforms;
    u.uVignetteOffset.value = pp.vignetteOffset;
    u.uVignetteDarkness.value = pp.vignetteDarkness;
    u.uGrainIntensity.value = pp.grainIntensity;
    u.uDesaturation.value = pp.desaturation;
    u.uCoolTintStrength.value = pp.coolTintStrength;
    u.uDitherStrength.value = pp.ditherStrength;
  }

  /**
   * Render the scene through EffectComposer (or direct renderer on software WebGL).
   * @param {number} elapsedTime
   */
  render(elapsedTime) {
    if (!this.enabled) {
      this.rendererWrapper.render(this.scene, this.camera);
      return;
    }
    this.atmospherePass.uniforms.uTime.value = elapsedTime;
    this.composer.render();
  }

  /**
   * Free composer render targets and passes.
   */
  dispose() {
    this.composer.dispose();
  }
}
