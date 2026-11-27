/**
 * Hidden live-tuning debug panel powered by lil-gui.
 * Toggled with F1 via EventBus ('input:toggleDebug').
 */
import GUI from 'lil-gui';
import { Config } from '../core/Config.js';

export class DebugPanel {
  /**
   * @param {import('../core/EventBus.js').EventBus} eventBus
   * @param {object} [rig]
   * @param {object} [animator]
   */
  constructor(eventBus, rig = null, animator = null) {
    this.eventBus = eventBus;
    this.rig = rig;
    this.animator = animator;
    this.visible = false;

    this.telemetry = {
      state: 'idle',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      noise: 0,
      grounded: true,
    };

    this.gui = new GUI({ title: 'Anya — Debug Tuning (F1)', width: 300 });
    this.gui.hide();

    this._buildTelemetry();
    this._buildFolders();

    this.eventBus.on('input:toggleDebug', () => {
      this.toggle();
    });

    this.eventBus.on('player:moved', (p) => {
      const px = p.position?.x ?? p.x ?? 0;
      const py = p.position?.y ?? p.y ?? 0;
      const vx = p.velocity?.x ?? p.vx ?? 0;
      const vy = p.velocity?.y ?? p.vy ?? 0;
      if (p.state != null) this.telemetry.state = p.state;
      this.telemetry.x = Number(px.toFixed(2));
      this.telemetry.y = Number(py.toFixed(2));
      this.telemetry.vx = Number(vx.toFixed(2));
      this.telemetry.vy = Number(vy.toFixed(2));
      if (p.noise != null) this.telemetry.noise = Number(p.noise.toFixed(2));
      if (p.grounded != null) this.telemetry.grounded = p.grounded;
    });
  }

  toggle() {
    this.visible = !this.visible;
    if (this.visible) {
      this.gui.show();
    } else {
      this.gui.hide();
    }
  }

  _emitChange(section = null, key = null, value = undefined) {
    this.eventBus.emit('config:changed', { section, key, value });
  }

  _buildTelemetry() {
    const f = this.gui.addFolder('Live State');
    f.add(this.telemetry, 'state').listen().disable();
    f.add(this.telemetry, 'x').listen().disable();
    f.add(this.telemetry, 'y').listen().disable();
    f.add(this.telemetry, 'vx').listen().disable();
    f.add(this.telemetry, 'vy').listen().disable();
    f.add(this.telemetry, 'noise').listen().disable();
    f.add(this.telemetry, 'grounded').listen().disable();
  }

  _bindTunableFolder(folder, section, tunables) {
    if (!tunables) return;
    for (const [key, desc] of Object.entries(tunables)) {
      if (!desc || typeof desc.get !== 'function' || typeof desc.set !== 'function') continue;
      const proxy = { [key]: desc.get() };
      folder
        .add(proxy, key, desc.min, desc.max, desc.step)
        .onChange((v) => {
          desc.set(v);
          this._emitChange(section, key, v);
        });
    }
  }

  _buildFolders() {
    const bind = (folder, obj, section, key, min, max, step) => {
      return folder.add(obj, key, min, max, step).onChange((v) => this._emitChange(section, key, v));
    };

    const fCam = this.gui.addFolder('Camera');
    bind(fCam, Config.camera, 'camera', 'distance', 6, 30, 0.2);
    bind(fCam, Config.camera, 'camera', 'height', 0.5, 5, 0.05);
    bind(fCam, Config.camera, 'camera', 'look_ahead', 0, 5, 0.1);
    bind(fCam, Config.camera, 'camera', 'fov', 15, 45, 0.5);
    bind(fCam, Config.camera, 'camera', 'smoothX', 1, 15, 0.25);
    bind(fCam, Config.camera, 'camera', 'smoothY', 1, 15, 0.25);

    const fChar = this.gui.addFolder('Character');
    this._bindTunableFolder(fChar, 'rig', this.rig?.getTunables?.());
    this._bindTunableFolder(fChar, 'animation', this.animator?.getTunables?.());
    const debugState = { showPivots: false };
    fChar.add(debugState, 'showPivots').name('Show Pivots').onChange((v) => {
      this.rig?.setDebug?.({ pivots: v });
      this._emitChange('rig', 'showPivots', v);
    });

    const fPlayer = this.gui.addFolder('Player');
    fPlayer.close();
    bind(fPlayer, Config.player, 'player', 'walkSpeed', 1, 8, 0.05);
    bind(fPlayer, Config.player, 'player', 'runSpeed', 2, 12, 0.05);
    bind(fPlayer, Config.player, 'player', 'crouchSpeed', 0.5, 4, 0.05);
    bind(fPlayer, Config.player, 'player', 'crawlSpeed', 0.3, 3, 0.05);
    bind(fPlayer, Config.player, 'player', 'jumpVelocity', 5, 16, 0.1);
    bind(fPlayer, Config.player, 'player', 'jumpCutMultiplier', 0.1, 1, 0.02);
    bind(fPlayer, Config.player, 'player', 'coyoteTime', 0, 0.4, 0.01);
    bind(fPlayer, Config.player, 'player', 'jumpBuffer', 0, 0.4, 0.01);

    const fPhysics = this.gui.addFolder('Physics');
    fPhysics.close();
    bind(fPhysics, Config.physics, 'physics', 'gravity', 10, 50, 0.5);
    bind(fPhysics, Config.physics, 'physics', 'maxFallSpeed', 10, 40, 0.5);
    bind(fPhysics, Config.physics, 'physics', 'groundSnapDist', 0.02, 0.4, 0.01);

    const fAnim = this.gui.addFolder('Animation Springs');
    fAnim.close();
    bind(fAnim, Config.animation, 'animation', 'jointStiffness', 40, 400, 5);
    bind(fAnim, Config.animation, 'animation', 'jointDamping', 4, 40, 1);
    bind(fAnim, Config.animation, 'animation', 'hemStiffness', 40, 300, 5);
    bind(fAnim, Config.animation, 'animation', 'hemDamping', 2, 30, 0.5);
    bind(fAnim, Config.animation, 'animation', 'hairStiffness', 40, 300, 5);
    bind(fAnim, Config.animation, 'animation', 'hairDamping', 2, 30, 0.5);

    const fLight = this.gui.addFolder('Lighting');
    fLight.close();
    bind(fLight, Config.light, 'light', 'dirIntensity', 0, 5, 0.05);
    bind(fLight, Config.light, 'light', 'rimIntensity', 0, 5, 0.05);
    bind(fLight, Config.light, 'light', 'ambientIntensity', 0, 2, 0.02);
    bind(fLight, Config.light, 'light', 'hemiIntensity', 0, 2, 0.02);
    bind(fLight, Config.light, 'light', 'lampIntensity', 0, 15, 0.1);
    bind(fLight, Config.light, 'light', 'lampFlickerAmount', 0, 1, 0.02);

    const fFog = this.gui.addFolder('Fog');
    fFog.close();
    bind(fFog, Config.fog, 'fog', 'density', 0, 0.08, 0.001);
    bind(fFog, Config.fog, 'fog', 'ditherStrength', 0, 0.03, 0.001);

    const fPP = this.gui.addFolder('Post-Processing & Grain');
    fPP.close();
    bind(fPP, Config.grain, 'grain', 'strength', 0, 0.15, 0.005);
    bind(fPP, Config.grain, 'grain', 'fps', 8, 60, 1);
    bind(fPP, Config.postProcessing, 'postProcessing', 'bloomStrength', 0, 1.5, 0.01);
    bind(fPP, Config.postProcessing, 'postProcessing', 'bloomThreshold', 0, 1.5, 0.01);
    bind(fPP, Config.postProcessing, 'postProcessing', 'vignetteDarkness', 0, 1, 0.02);
    bind(fPP, Config.postProcessing, 'postProcessing', 'desaturation', 0, 1, 0.02);
    bind(fPP, Config.postProcessing, 'postProcessing', 'coolTintStrength', 0, 1, 0.02);
  }

  dispose() {
    this.gui.destroy();
  }
}
