/**
 * Post-processing pipeline: RenderPass -> subtle UnrealBloomPass -> OutputPass (ACES + sRGB)
 * -> FilmGradePass (vignette, cool slate grade, and subtle animated monochrome grain).
 * Running grain in display space avoids linear-to-sRGB blue-white speckle.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Config } from '../core/Config.js';

const FilmGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignetteOffset: { value: Config.postProcessing.vignetteOffset },
    uVignetteDarkness: { value: Config.postProcessing.vignetteDarkness },
    uGrainStrength: { value: Config.grain.strength },
    uGrainFps: { value: Config.grain.fps },
    uGrainLumaWeight: { value: Config.grain.lumaWeight },
    uDesaturation: { value: Config.postProcessing.desaturation },
    uCoolTintStrength: { value: Config.postProcessing.coolTintStrength },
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
    uniform float uGrainStrength;
    uniform float uGrainFps;
    uniform float uGrainLumaWeight;
    uniform float uDesaturation;
    uniform float uCoolTintStrength;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, vec3(luma), uDesaturation);

      // Subtle cool slate shadow tint
      vec3 coolShadowTint = vec3(0.84, 0.92, 1.04);
      float shadowWeight = 1.0 - smoothstep(0.0, 0.6, luma);
      col = mix(col, col * coolShadowTint, uCoolTintStrength * (0.35 + 0.65 * shadowWeight));

      // Vignette
      vec2 centered = (vUv - 0.5) * vec2(uVignetteOffset * 1.4, uVignetteOffset);
      float vig = smoothstep(0.95, 0.22, dot(centered, centered));
      col *= mix(1.0 - uVignetteDarkness, 1.0, vig);

      // Fine-grained animated monochrome film grain (zero-mean triangular PDF)
      float frameStep = floor(uTime * uGrainFps);
      vec2 grainCoord = gl_FragCoord.xy + vec2(fract(frameStep * 0.37) * 257.0, fract(frameStep * 0.73) * 313.0);
      float n1 = hash12(grainCoord);
      float n2 = hash12(grainCoord + vec2(17.3, 41.9));
      float monoGrain = (n1 - n2);
      float response = mix(0.45, 1.0, smoothstep(0.02, 0.5, luma)) * uGrainLumaWeight + (1.0 - uGrainLumaWeight) * 0.65;
      col += vec3(monoGrain * uGrainStrength * response);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), texel.a);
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
    const pixelRatio = this.renderer.getPixelRatio();
    const maxSamples = this.renderer.capabilities.maxSamples || 0;

    const renderTarget = new THREE.WebGLRenderTarget(
      Math.floor(width * pixelRatio),
      Math.floor(height * pixelRatio),
      {
        type: THREE.HalfFloatType,
        samples: this.enabled ? Math.min(2, maxSamples) : 0,
      }
    );

    this.composer = new EffectComposer(this.renderer, renderTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      Config.postProcessing.bloomStrength,
      Config.postProcessing.bloomRadius,
      Config.postProcessing.bloomThreshold
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.filmGradePass = new ShaderPass(FilmGradeShader);
    this.composer.addPass(this.filmGradePass);

    this.eventBus.on('renderer:resized', ({ width: w, height: h, pixelRatio: pr }) => {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
      this.bloomPass.resolution.set(w, h);
    });

    this.eventBus.on('config:changed', () => {
      this.syncConfig();
    });
  }

  syncConfig() {
    const pp = Config.postProcessing;
    this.bloomPass.strength = pp.bloomStrength;
    this.bloomPass.radius = pp.bloomRadius;
    this.bloomPass.threshold = pp.bloomThreshold;

    const u = this.filmGradePass.uniforms;
    u.uVignetteOffset.value = pp.vignetteOffset;
    u.uVignetteDarkness.value = pp.vignetteDarkness;
    u.uGrainStrength.value = Config.grain.strength;
    u.uGrainFps.value = Config.grain.fps;
    u.uGrainLumaWeight.value = Config.grain.lumaWeight;
    u.uDesaturation.value = pp.desaturation;
    u.uCoolTintStrength.value = pp.coolTintStrength;
  }

  render(elapsedTime) {
    if (!this.enabled) {
      this.rendererWrapper.render(this.scene, this.camera);
      return;
    }
    this.filmGradePass.uniforms.uTime.value = elapsedTime;
    this.composer.render();
  }

  dispose() {
    this.composer.dispose();
  }
}
