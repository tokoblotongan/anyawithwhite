/**
 * Keyboard input handler mapping movement, jump, crouch/crawl, climb, and interact
 * into Input.state. F1 (input:toggleDebug) and R (input:reset) emit EventBus events directly.
 */

const KEY_BINDINGS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  run: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  interact: ['KeyE'],
};

export class Input {
  /**
   * @param {import('./EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this.eventBus = eventBus;
    this._codesDown = new Set();
    this._justPressedActions = new Set();
    this._justReleasedActions = new Set();

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onBlur = this._handleBlur.bind(this);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  _handleKeyDown(e) {
    if (e.code === 'F1') {
      e.preventDefault();
      if (!e.repeat) {
        this.eventBus.emit('input:toggleDebug');
      }
      return;
    }

    if (e.code === 'KeyR' && !e.repeat) {
      this.eventBus.emit('input:reset');
      return;
    }

    if (
      ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
        e.code
      )
    ) {
      e.preventDefault();
    }

    const wasDown = this._codesDown.has(e.code);
    this._codesDown.add(e.code);

    if (!wasDown) {
      for (const [action, codes] of Object.entries(KEY_BINDINGS)) {
        if (codes.includes(e.code)) {
          this._justPressedActions.add(action);
        }
      }
    }
  }

  _handleKeyUp(e) {
    const wasDown = this._codesDown.has(e.code);
    this._codesDown.delete(e.code);

    if (wasDown) {
      for (const [action, codes] of Object.entries(KEY_BINDINGS)) {
        if (codes.includes(e.code)) {
          // Only mark released if no alternate binding for the same action is still held
          if (!this.isDown(action)) {
            this._justReleasedActions.add(action);
          }
        }
      }
    }
  }

  _handleBlur() {
    this._codesDown.clear();
    this._justPressedActions.clear();
    this._justReleasedActions.clear();
  }

  /**
   * Check whether an action is currently held.
   * @param {string} action
   * @returns {boolean}
   */
  isDown(action) {
    const codes = KEY_BINDINGS[action];
    if (!codes) return false;
    for (const code of codes) {
      if (this._codesDown.has(code)) return true;
    }
    return false;
  }

  /**
   * Check whether an action was pressed since the previous fixed physics step.
   * @param {string} action
   * @returns {boolean}
   */
  justPressed(action) {
    return this._justPressedActions.has(action);
  }

  /**
   * Check whether an action was released since the previous fixed physics step.
   * @param {string} action
   * @returns {boolean}
   */
  justReleased(action) {
    return this._justReleasedActions.has(action);
  }

  /**
   * Horizontal input axis in [-1, 1].
   * @returns {number}
   */
  getAxisX() {
    let x = 0;
    if (this.isDown('left')) x -= 1;
    if (this.isDown('right')) x += 1;
    return x;
  }

  /**
   * Action snapshot consumed once per fixed step by Player.readInput().
   * F1 and R are handled via EventBus events (input:toggleDebug, input:reset).
   * @returns {{ moveX: number, run: boolean, crouch: boolean, climb: boolean, jump: { pressed: boolean, held: boolean, released: boolean }, interact: { pressed: boolean, held: boolean } }}
   */
  get state() {
    return {
      moveX: this.getAxisX(),
      run: this.isDown('run'),
      crouch: this.isDown('down'),
      climb: this.isDown('up'),
      jump: {
        pressed: this.justPressed('jump'),
        held: this.isDown('jump'),
        released: this.justReleased('jump'),
      },
      interact: {
        pressed: this.justPressed('interact'),
        held: this.isDown('interact'),
      },
    };
  }

  /**
   * Clear edge-triggered flags after a fixed physics tick consumes them.
   */
  endFixedStep() {
    this._justPressedActions.clear();
    this._justReleasedActions.clear();
  }

  /**
   * Detach all DOM listeners.
   */
  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
  }
}
