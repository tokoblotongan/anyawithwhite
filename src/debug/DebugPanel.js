/**
 * Hidden live-tuning debug panel powered by lil-gui.
 * Toggled with F1 via EventBus ('input:toggleDebug').
 */
import GUI from 'lil-gui';
import { Config } from '../core/Config.js';

export class DebugPanel {
  /**
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this.eventBus = eventBus;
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
      this.telemetry.state = p.state;
      this.telemetry.x = Number(p.x.toFixed(2));
      this.telemetry.y = Number(p.y.toFixed(2));
      this.telemetry.vx = Number(p.vx.toFixed(2));
      this.telemetry.vy = Number(p.vy.toFixed(2));
      this.telemetry.noise = Number(p.noise.toFixed(2));
      this.telemetry.grounded = p.grounded;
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

  _emitChange() {
    this.eventBus.emit('config:changed');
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

  _buildFolders() {
    const onChange = () => this._emitChange();

    const fCam = this.gui.addFolder('Camera');
    fCam.add(Config.camera, 'distance', 6, 30, 0.2).onChange(onChange);
    fCam.add(Config.camera, 'height', 0.5, 5, 0.05).onChange(onChange);
    fCam.add(Config.camera, 'look_ahead', 0, 5, 0.1).onChange(onChange);
    fCam.add(Config.camera, 'fov', 15, 45, 0.5).onChange(onChange);
    fCam.add(Config.camera, 'smoothX', 1, 15, 0.25).onChange(onChange);
    fCam.add(Config.camera, 'smoothY', 1, 15, 0.25).onChange(onChange);

    const fChar = this.gui.addFolder('Character');
    fChar.add(Config.character, 'rimStrength', 0, 2.0, 0.02).name('Rim Light Strength').onChange(onChange);
    fChar.add(Config.character, 'zSpacing', 0.002, 0.06, 0.001).name('Z Layer Spacing').onChange(onChange);
    fChar.add(Config.character, 'pixelsPerMeter', 120, 360, 2).name('Pixels Per Meter').onChange(onChange);
    fChar.add(Config.character, 'hairBackStiffness', 40, 320, 5).name('Hair Back Stiff').onChange(onChange);
    fChar.add(Config.character, 'hairBackDamping', 2, 30, 0.5).name('Hair Back Damp').onChange(onChange);
    fChar.add(Config.character, 'hairStrayStiffness', 40, 320, 5).name('Hair Stray Stiff').onChange(onChange);
    fChar.add(Config.character, 'hairStrayDamping', 2, 30, 0.5).name('Hair Stray Damp').onChange(onChange);
    fChar.add(Config.character, 'hemFrontStiffness', 40, 320, 5).name('Hem Front Stiff').onChange(onChange);
    fChar.add(Config.character, 'hemFrontDamping', 2, 30, 0.5).name('Hem Front Damp').onChange(onChange);
    fChar.add(Config.character, 'hemBackStiffness', 40, 320, 5).name('Hem Back Stiff').onChange(onChange);
    fChar.add(Config.character, 'hemBackDamping', 2, 30, 0.5).name('Hem Back Damp').onChange(onChange);
    fChar
      .add(Config.character, 'previewExpression', [
        'auto',
        'neutral',
        'blank',
        'scared',
        'surprised',
        'panting',
        'sad',
        'eyes_closed',
        'look_away',
      ])
      .name('Face Expression')
      .onChange(onChange);
    fChar
      .add(Config.character, 'previewPoseVariant', ['auto', 'base', 'crawl', 'hang', 'push'])
      .name('Pose Variant')
      .onChange(onChange);
    fChar.add(Config.character, 'showPivots').name('Show Pivots').onChange(onChange);

    const fPlayer = this.gui.addFolder('Player');
    fPlayer.close();
    fPlayer.add(Config.player, 'walkSpeed', 1, 8, 0.05).onChange(onChange);
    fPlayer.add(Config.player, 'runSpeed', 2, 12, 0.05).onChange(onChange);
    fPlayer.add(Config.player, 'crouchSpeed', 0.5, 4, 0.05).onChange(onChange);
    fPlayer.add(Config.player, 'crawlSpeed', 0.3, 3, 0.05).onChange(onChange);
    fPlayer.add(Config.player, 'jumpVelocity', 5, 16, 0.1).onChange(onChange);
    fPlayer.add(Config.player, 'jumpCutMultiplier', 0.1, 1, 0.02).onChange(onChange);
    fPlayer.add(Config.player, 'coyoteTime', 0, 0.4, 0.01).onChange(onChange);
    fPlayer.add(Config.player, 'jumpBufferTime', 0, 0.4, 0.01).onChange(onChange);

    const fPhysics = this.gui.addFolder('Physics');
    fPhysics.close();
    fPhysics.add(Config.physics, 'gravity', -50, -10, 0.5).onChange(onChange);
    fPhysics.add(Config.physics, 'maxFallSpeed', -40, -10, 0.5).onChange(onChange);
    fPhysics.add(Config.physics, 'groundSnapDist', 0.02, 0.4, 0.01).onChange(onChange);

    const fAnim = this.gui.addFolder('Animation Springs');
    fAnim.close();
    fAnim.add(Config.animation, 'jointStiffness', 40, 400, 5).onChange(onChange);
    fAnim.add(Config.animation, 'jointDamping', 4, 40, 1).onChange(onChange);
    fAnim.add(Config.animation, 'hemStiffness', 40, 300, 5).onChange(onChange);
    fAnim.add(Config.animation, 'hemDamping', 2, 30, 0.5).onChange(onChange);
    fAnim.add(Config.animation, 'hairStiffness', 40, 300, 5).onChange(onChange);
    fAnim.add(Config.animation, 'hairDamping', 2, 30, 0.5).onChange(onChange);

    const fLight = this.gui.addFolder('Lighting');
    fLight.close();
    fLight.add(Config.light, 'dirIntensity', 0, 5, 0.05).onChange(onChange);
    fLight.add(Config.light, 'rimIntensity', 0, 5, 0.05).onChange(onChange);
    fLight.add(Config.light, 'ambientIntensity', 0, 2, 0.02).onChange(onChange);
    fLight.add(Config.light, 'hemiIntensity', 0, 2, 0.02).onChange(onChange);
    fLight.add(Config.light, 'lampIntensity', 0, 15, 0.1).onChange(onChange);
    fLight.add(Config.light, 'lampFlickerAmount', 0, 1, 0.02).onChange(onChange);

    const fFog = this.gui.addFolder('Fog');
    fFog.close();
    fFog.add(Config.fog, 'density', 0, 0.08, 0.001).onChange(onChange);
    fFog.add(Config.fog, 'ditherStrength', 0, 0.03, 0.001).onChange(onChange);

    const fPP = this.gui.addFolder('Post-Processing & Grain');
    fPP.close();
    fPP.add(Config.grain, 'strength', 0, 0.15, 0.005).onChange(onChange);
    fPP.add(Config.grain, 'fps', 8, 60, 1).onChange(onChange);
    fPP.add(Config.postProcessing, 'bloomStrength', 0, 1.5, 0.01).onChange(onChange);
    fPP.add(Config.postProcessing, 'bloomThreshold', 0, 1.5, 0.01).onChange(onChange);
    fPP.add(Config.postProcessing, 'vignetteDarkness', 0, 1, 0.02).onChange(onChange);
    fPP.add(Config.postProcessing, 'desaturation', 0, 1, 0.02).onChange(onChange);
    fPP.add(Config.postProcessing, 'coolTintStrength', 0, 1, 0.02).onChange(onChange);
  }

  dispose() {
    this.gui.destroy();
  }
}
