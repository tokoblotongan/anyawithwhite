/**
 * Core Game orchestrator: initializes systems, level, cutout rig, animator,
 * player, debug panel, THREE.Timer fixed-timestep loop, pit/death respawn fade,
 * and clean disposal.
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
import { CutoutRig } from '../entities/player/CutoutRig.js';
import { PlayerAnimator } from '../entities/player/PlayerAnimator.js';
import { Player } from '../entities/player/Player.js';
import { PlayerState } from '../entities/player/PlayerStates.js';
import { getCharacterDefinition } from '../registry/characters.js';
import { DebugPanel } from '../debug/DebugPanel.js';

export class Game {
  /**
   * @param {HTMLElement} container
   */
  constructor(container) {
    this.config = Config;
    this.eventBus = new EventBus();
    this.events = this.eventBus;
    this.input = new Input(this.eventBus);
    this.scene = new THREE.Scene();
    this.time = { dt: 0 };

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
    this.physics = new PhysicsSystem(this);
    this.physics.init(this);

    this.level = new PlaygroundBuilder(
      this.scene,
      this.physics,
      this.lighting,
      this.renderer
    );
    this.camera.setParallaxLayers(this.level.parallax);

    const charDef = getCharacterDefinition(Config.rig.id);
    this.rig = new CutoutRig(this.scene, Config.rig);
    this.rig.buildFromManifest(charDef.manifest);
    this.animator = new PlayerAnimator(this.rig, Config);

    this.player = new Player({
      x: Config.player.spawnX,
      y: Config.player.spawnY,
    });
    this.player.init(this);

    this.activeCheckpoint = -1;
    this._respawning = false;
    this._lastNoise = 0;

    this.debugPanel = new DebugPanel(this.eventBus, this.rig, this.animator);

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
    this.eventBus.on('player:noise', ({ level }) => {
      this._lastNoise = level;
    });

    this.eventBus.on('player:died', () => {
      this._triggerRespawnFade();
    });

    this.eventBus.on('input:reset', () => {
      window.clearTimeout(this._respawnTimeout);
      if (this._fadeOverlay) {
        this._fadeOverlay.style.opacity = '0';
      }
      this.activeCheckpoint = -1;
      this._respawning = false;
      this.physics.resetDynamic();
      const spawn = { x: Config.player.spawnX, y: Config.player.spawnY };
      this.player.respawnAt(spawn);
      this.eventBus.emit('level:reset', {
        id: 'playground',
        x: spawn.x,
        y: spawn.y,
        facing: this.player.facing,
      });
    });
  }

  _triggerRespawnFade() {
    if (this._respawning) return;
    this._respawning = true;

    const doRespawn = () => {
      const cp =
        this.activeCheckpoint >= 0
          ? Config.arena.checkpoints[this.activeCheckpoint]
          : { x: Config.player.spawnX, y: Config.player.spawnY };
      this.physics.resetDynamic();
      this.player.respawnAt(cp);
      this._respawning = false;
      this.eventBus.emit('player:respawned', {
        x: cp.x,
        y: cp.y,
        facing: this.player.facing,
      });
    };

    if (!this._fadeOverlay) {
      doRespawn();
      return;
    }

    this._fadeOverlay.style.transition = `opacity ${Config.arena.respawnFadeOutMs}ms ease`;
    this._fadeOverlay.style.opacity = '1';
    window.clearTimeout(this._respawnTimeout);
    this._respawnTimeout = window.setTimeout(() => {
      doRespawn();
      this._fadeOverlay.style.transition = `opacity ${Config.arena.respawnFadeInMs}ms ease`;
      this._fadeOverlay.style.opacity = '0';
    }, Config.arena.respawnFadeOutMs);
  }

  _stepArenaInteractions(dt) {
    const px = this.player.position.x;
    const py = this.player.position.y;
    const hw = this.player.bounds.halfWidth;

    if (this.player.grounded) {
      Config.arena.checkpoints.forEach((cp, idx) => {
        if (idx > this.activeCheckpoint && px >= cp.x - 0.5 && Math.abs(py - cp.y) < 1.2) {
          this.activeCheckpoint = idx;
          this.eventBus.emit('checkpoint:reached', {
            id: `cp_${idx}`,
            position: { x: cp.x, y: cp.y },
          });
        }
      });

      for (const plank of this.physics.planks) {
        if (plank.state !== 'intact') continue;
        if (px + hw <= plank.minX || px - hw >= plank.maxX) continue;
        if (Math.abs(py - plank.maxY) <= 0.12) {
          let mult = 1.0;
          if (this.player.state === PlayerState.CROUCH || this.player.state === PlayerState.CRAWL) {
            mult = Config.arena.plankCrawlMultiplier;
          } else if (this.player.state === PlayerState.RUN) {
            mult = Config.arena.plankRunMultiplier;
          }
          plank.stress(dt, mult);
        }
      }
    }

    if (py < Config.arena.pitY && !this._respawning) {
      this._triggerRespawnFade();
    }

    const noise =
      this.player.currentState?.noiseLevel ??
      (this.player.grounded ? Config.noise.idle : this._lastNoise);

    this.eventBus.emit('player:moved', {
      position: { x: px, y: py },
      velocity: { x: this.player.velocity.x, y: this.player.velocity.y },
      x: px,
      y: py,
      vx: this.player.velocity.x,
      vy: this.player.velocity.y,
      facing: this.player.facing,
      state: (this.player.state || PlayerState.IDLE).toLowerCase(),
      grounded: this.player.grounded,
      noise,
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
    this.time.dt = frameDt;
    this._elapsedTime += frameDt;
    this._accumulator += frameDt;

    while (this._accumulator >= this._fixedDt) {
      this.physics.stepDynamics(this._fixedDt);
      if (!this._respawning) {
        this.player.update(this._fixedDt);
        this._stepArenaInteractions(this._fixedDt);
      }
      this.input.endFixedStep();
      this._accumulator -= this._fixedDt;
    }

    const alpha = this._fixedDt > 0 ? this._accumulator / this._fixedDt : 1;
    this.player.render(alpha);
    this.level.sync(this.activeCheckpoint);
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
    this.rig.dispose();
    this.level.dispose();
    this.fog.dispose();
    this.postProcessing.dispose();
    this.input.dispose();
    this.renderer.dispose();
  }
}
