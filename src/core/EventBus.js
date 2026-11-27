/**
 * Lightweight publish-subscribe EventBus so systems communicate without
 * tightly coupled cross-imports.
 */

export class EventBus {
  constructor() {
    this._listeners = new Map();
  }

  /**
   * Subscribe to an event channel.
   * @param {string} event
   * @param {Function} handler
   * @returns {Function} Unsubscribe callback.
   */
  on(event, handler) {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, new Set());
    }
    this._listeners.get(event).add(handler);
    return () => this.off(event, handler);
  }

  /**
   * Unsubscribe a handler from an event channel.
   * @param {string} event
   * @param {Function} handler
   */
  off(event, handler) {
    const set = this._listeners.get(event);
    if (set) {
      set.delete(handler);
    }
  }

  /**
   * Emit an event with optional payload.
   * @param {string} event
   * @param {*} payload
   */
  emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set) return;
    for (const handler of set) {
      handler(payload);
    }
  }

  /**
   * Remove all registered listeners.
   */
  clear() {
    this._listeners.clear();
  }
}
