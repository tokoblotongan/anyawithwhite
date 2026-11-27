/**
 * FaceController — expression swapping and automatic blinking.
 *
 * Layer names come from public/assets/characters/anya/anya_parts.json
 * (eye_*, brow_*, mouth_* entries). The map below decides which layers
 * each named expression shows.
 *
 * Expressions (exact): neutral, blank, scared, surprised, panting, sad,
 * eyes_closed, look_away. Unknown names warn once and fall back to neutral.
 */
import { Config } from '../../core/Config.js';

const EXPRESSIONS = {
  neutral:    { eye: 'eye_open',      brow: 'brow_neutral',  mouth: 'mouth_closed'     },
  blank:      { eye: 'eye_half',      brow: 'brow_neutral',  mouth: 'mouth_closed'     },
  scared:     { eye: 'eye_scared',    brow: 'brow_scared',   mouth: 'mouth_scared'     },
  surprised:  { eye: 'eye_open',      brow: 'brow_scared',   mouth: 'mouth_open_small' },
  panting:    { eye: 'eye_half',      brow: 'brow_sad',      mouth: 'mouth_panting'    },
  sad:        { eye: 'eye_half',      brow: 'brow_sad',      mouth: 'mouth_closed'     },
  eyes_closed:{ eye: 'eye_closed',    brow: 'brow_neutral',  mouth: 'mouth_closed'     },
  look_away:  { eye: 'eye_look_away', brow: 'brow_neutral',  mouth: 'mouth_closed'     }
};

export class FaceController {
  /** @param {Object<string, THREE.Mesh>} meshes @param {object} cfg */
  constructor(meshes, cfg) {
    this.meshes = meshes || {};
    this.cfg = cfg || Config.rig || {};
    this._warned = new Set();
    this._current = 'neutral';
    this._hold = 0;
    this._holdPrev = null;
    this._blinkTimer = this._nextBlink();
    this._blinking = false;
    this._apply('neutral');
  }

  /** @param {string} name @param {number} [holdSeconds] */
  setExpression(name, holdSeconds) {
    if (!EXPRESSIONS[name]) {
      this._warn(`unknown expression "${name}", falling back to neutral`);
      name = 'neutral';
    }
    if (this._hold > 0) this._holdPrev = this._current;
    this._current = name;
    this._hold = (typeof holdSeconds === 'number' && holdSeconds > 0) ? holdSeconds : 0;
    this._apply(name);
  }

  /** @param {number} dt */
  update(dt) {
    if (!isFinite(dt) || dt <= 0) return;
    if (this._hold > 0) {
      this._hold -= dt;
      if (this._hold <= 0) {
        this._hold = 0;
        const back = this._holdPrev || 'neutral';
        this._holdPrev = null;
        this._current = back;
        this._apply(back);
      }
    }
    // Blinking
    const cur = EXPRESSIONS[this._current];
    const skip = cur && (cur.eye === 'eye_closed' || cur.eye === 'eye_scared');
    if (!skip) {
      this._blinkTimer -= dt;
      if (!this._blinking && this._blinkTimer <= 0) {
        this._blinking = true;
        this._showBlink(true);
      } else if (this._blinking && this._blinkTimer <= -0.12) {
        this._blinking = false;
        this._blinkTimer = this._nextBlink();
        this._showBlink(false);
      }
    }
  }

  // ---------- internals ----------

  _apply(name) {
    const map = EXPRESSIONS[name] || EXPRESSIONS.neutral;
    for (const key of ['eye', 'brow', 'mouth']) {
      const want = map[key];
      for (const [meshName, mesh] of Object.entries(this.meshes)) {
        if (!mesh) continue;
        if (meshName.startsWith(key === 'eye' ? 'eye_' : key === 'brow' ? 'brow_' : 'mouth_')) {
          mesh.visible = (meshName === want);
        }
      }
    }
  }

  _showBlink(on) {
    const eyeClosed = this.meshes['eye_closed'];
    if (!eyeClosed) return;
    if (on) {
      for (const [n, m] of Object.entries(this.meshes)) {
        if (n.startsWith('eye_')) m.visible = (n === 'eye_closed');
      }
    } else {
      this._apply(this._current);
    }
  }

  _nextBlink() {
    const a = this.cfg.blinkMin ?? Config.animation?.blinkMin ?? 3;
    const b = this.cfg.blinkMax ?? Config.animation?.blinkMax ?? 6;
    return a + Math.random() * Math.max(0, b - a);
  }

  _warn(msg) {
    if (this._warned.has(msg)) return;
    this._warned.add(msg);
    console.warn(`[FaceController] ${msg}`);
  }
}
