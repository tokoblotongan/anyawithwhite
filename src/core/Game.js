/**
 * Core Game orchestrator: initializes systems, level, player, debug panel,
 * THREE.Timer fixed-timestep loop, pit respawn fade, and clean disposal.
 */
import * as THREE from 'three';
import { Config } from './Config.js';
import { EventBus } from './EventBus.js';
import { Input } from './Input.js';
import { Renderer } from './Renderer.js';
import { Camera } from './Camera.js';
import { Fog } from '../fx/Fog.js';
import { PostProcessing } from '../fx/PostProcessing.js';
import { LightingSystem } from '../systems/LightingSystem.js';
import { PhysicsSystem } from '../systems/PhysicsSystem.js';
import { PlaygroundBuilder } from '../levels/PlaygroundBuilder.js';
import { Player } from '../entities/player/Player.js';
import { DebugPanel } from '../debug/DebugPanel.js';

export class Game {
  /**
   * @param {HTMLElement} container
   */
  constructor(container) {
    this.eventBus = new EventBus();
    this.input = new Input(this.eventBus);
    this.scene = new THREE.Scene();

    this.renderer = new Renderer(container, this.scene, this.eventBus);
    this.camera = new Camera(this.eventBus);
    this.fog = new Fog(this.scene, this.eventBus);
    this.postProcessing = new PostProcessing(
      this.renderer,
      this.scene,
      this.camera.instance,
      this.eventBus
    );

    this.lighting = new LightingSystem(
      this.scene,
      this.eventBus,
      this.renderer.isSoftwareGl
    );
    this.physics = new PhysicsSystem();
    this.level = new PlaygroundBuilder(
      this.scene,
      this.physics,
      this.lighting,
      this.renderer
    );
    this.camera.setParallaxLayers(this.level.parallax);

    this.player = new Player(this.scene, this.input, this.physics, this.eventBus);
    this.debugPanel = new DebugPanel(this.eventBus);

    if (!this.renderer.isSoftwareGl) {
      this.renderer.instance.compile(this.scene, this.camera.instance);
    }

    this._fadeOverlay = document.getElementById('fade-overlay');
    this._respawnTimeout = 0;
    this._bindLifecycleEvents();

    this._fixedDt = 1 / Config.physics.fixedHz;
    this.eventBus.on('config:changed', () => {
      this._fixedDt = 1 / Config.physics.fixedHz;
    });

    this.timer = new THREE.Timer();
    this.timer.connect(document);
    this._accumulator = 0;
    this._elapsedTime = 0;
    this._frameId = 0;
    this._disposed = false;

    this._tick = this._tick.bind(this);
  }

  _bindLifecycleEvents() {
    this.eventBus.on('player:fell', () => {
      if (!this._fadeOverlay) {
        this.player.respawnAtCheckpoint();
        return;
      }
      this._fadeOverlay.style.transition = `opacity ${Config.arena.respawnFadeOutMs}ms ease`;
      this._fadeOverlay.style.opacity = '1';
      window.clearTimeout(this._respawnTimeout);
      this._respawnTimeout = window.setTimeout(() => {
        this.player.respawnAtCheckpoint();
        this._fadeOverlay.style.transition = `opacity ${Config.arena.respawnFadeInMs}ms ease`;
        this._fadeOverlay.style.opacity = '0';
      }, Config.arena.respawnFadeOutMs);
    });

    this.eventBus.on('input:reset', () => {
      window.clearTimeout(this._respawnTimeout);
      if (this._fadeOverlay) {
        this._fadeOverlay.style.opacity = '0';
      }
      this.player.reset();
    });
  }

  start() {
    if (this.renderer.isSoftwareGl) {
      this._frameId = window.setTimeout(this._tick, 16);
    } else {
      this._frameId = requestAnimationFrame(this._tick);
    }
  }

  _afterDraw(cb) {
    const gl = this.renderer.instance.getContext();
    if (!gl || typeof gl.fenceSync !== 'function') {
      this._frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this._disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this._frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this._frameId = window.setTimeout(cb, 80);
      }
    };
    this._frameId = window.setTimeout(poll, 5);
  }

  _tick() {
    if (this._disposed) return;

    this.timer.update();
    const rawDt = this.timer.getDelta();
    const frameDt = Math.min(rawDt, Config.physics.maxFrameDt);
    this._elapsedTime += frameDt;
    this._accumulator += frameDt;

    while (this._accumulator >= this._fixedDt) {
      this.physics.stepDynamics(this._fixedDt);
      this.player.fixedUpdate(this._fixedDt);
      this.input.endFixedStep();
      this._accumulator -= this._fixedDt;
    }

    this.player.sync(frameDt);
    this.level.sync(this.player.activeCheckpoint);
    this.camera.update(frameDt);
    this.lighting.update(this._elapsedTime);
    this.fog.update(this.camera.currentX);

    this.postProcessing.render(this._elapsedTime);

    if (this.renderer.isSoftwareGl) {
      this._afterDraw(this._tick);
    } else {
      this._frameId = requestAnimationFrame(this._tick);
    }
  }

  dispose() {
    this._disposed = true;
    cancelAnimationFrame(this._frameId);
    window.clearTimeout(this._frameId);
    window.clearTimeout(this._respawnTimeout);
    this.timer.dispose();
    this.debugPanel.dispose();
    this.player.dispose();
    this.level.dispose();
    this.fog.dispose();
    this.postProcessing.dispose();
    this.input.dispose();
    this.renderer.dispose();
  }
}
