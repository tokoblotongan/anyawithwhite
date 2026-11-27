/**
 * Entry point for Anya — 2.5D Movement Playground.
 * Initializes scene, renderer, camera, fog, post-processing, arena,
 * lighting, player controller, debug panel, and fixed-timestep game loop.
 */
import * as THREE from 'three';
import { Config } from './core/Config.js';
import { EventBus } from './core/EventBus.js';
import { Input } from './core/Input.js';
import { Renderer } from './core/Renderer.js';
import { Camera } from './core/Camera.js';
import { Fog } from './fx/Fog.js';
import { PostProcessing } from './fx/PostProcessing.js';
import { Lighting } from './world/Lighting.js';
import { Arena } from './world/Arena.js';
import { PhysicsWorld } from './physics/PhysicsWorld.js';
import { Player } from './player/Player.js';
import { DebugPanel } from './debug/DebugPanel.js';

const eventBus = new EventBus();
const input = new Input(eventBus);
const scene = new THREE.Scene();

const renderer = new Renderer(document.body, scene, eventBus);
const camera = new Camera(eventBus);
const fog = new Fog(scene, eventBus);
const postProcessing = new PostProcessing(
  renderer,
  scene,
  camera.instance,
  eventBus
);

const lighting = new Lighting(scene, eventBus);
const arena = new Arena(scene, lighting, renderer);
camera.setParallaxLayers(arena.parallax);

const physics = new PhysicsWorld();
const player = new Player(scene, input, physics, eventBus);
const debugPanel = new DebugPanel(eventBus);

// Pre-warm shaders on hardware WebGL
if (!renderer.isSoftwareGl) {
  renderer.instance.compile(scene, camera.instance);
}

// Fade overlay handling for pit respawn and reset
const fadeOverlay = document.getElementById('fade-overlay');
let respawnTimeout = 0;

eventBus.on('player:fell', () => {
  if (!fadeOverlay) {
    player.respawnAtCheckpoint();
    return;
  }
  fadeOverlay.style.transition = `opacity ${Config.arena.respawnFadeOutMs}ms ease`;
  fadeOverlay.style.opacity = '1';
  window.clearTimeout(respawnTimeout);
  respawnTimeout = window.setTimeout(() => {
    player.respawnAtCheckpoint();
    fadeOverlay.style.transition = `opacity ${Config.arena.respawnFadeInMs}ms ease`;
    fadeOverlay.style.opacity = '0';
  }, Config.arena.respawnFadeOutMs);
});

eventBus.on('input:reset', () => {
  window.clearTimeout(respawnTimeout);
  if (fadeOverlay) {
    fadeOverlay.style.opacity = '0';
  }
  player.reset();
});

// Fixed-timestep accumulator loop with software WebGL pacing
let fixedDt = 1 / Config.physics.fixedHz;
eventBus.on('config:changed', () => {
  fixedDt = 1 / Config.physics.fixedHz;
});

const clock = new THREE.Clock();
let accumulator = 0;
let elapsedTime = 0;
let frameId = 0;
let disposed = false;

function afterDraw(cb) {
  const gl = renderer.instance.getContext();
  if (!gl || typeof gl.fenceSync !== 'function') {
    frameId = window.setTimeout(cb, 80);
    return;
  }
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    if (disposed) return;
    const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (state === gl.UNSIGNALED) {
      frameId = window.setTimeout(poll, 5);
    } else {
      if (sync) gl.deleteSync(sync);
      frameId = window.setTimeout(cb, 80);
    }
  };
  frameId = window.setTimeout(poll, 5);
}

function tick() {
  if (disposed) return;

  const rawDt = clock.getDelta();
  const frameDt = Math.min(rawDt, Config.physics.maxFrameDt);
  elapsedTime += frameDt;
  accumulator += frameDt;

  while (accumulator >= fixedDt) {
    physics.stepDynamics(fixedDt);
    player.fixedUpdate(fixedDt);
    input.endFixedStep();
    accumulator -= fixedDt;
  }

  player.updateVisual(frameDt);
  arena.sync(physics, player.activeCheckpoint);
  camera.update(frameDt);
  lighting.update(elapsedTime);
  fog.syncConfig();

  postProcessing.render(elapsedTime);

  if (renderer.isSoftwareGl) {
    afterDraw(tick);
  } else {
    frameId = requestAnimationFrame(tick);
  }
}

if (renderer.isSoftwareGl) {
  frameId = window.setTimeout(tick, 16);
} else {
  frameId = requestAnimationFrame(tick);
}

window.addEventListener('beforeunload', () => {
  disposed = true;
  cancelAnimationFrame(frameId);
  clearTimeout(frameId);
  clearTimeout(respawnTimeout);
  debugPanel.dispose();
  player.dispose();
  arena.dispose();
  postProcessing.dispose();
  input.dispose();
  renderer.dispose();
});
