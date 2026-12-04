export class Pacing {
  /**
   * @param {{ enabled: boolean, minMs: number, maxMs: number }} options
   */
  constructor(options) {
    this._enabled = options.enabled;
    this._minMs = options.minMs;
    this._maxMs = options.maxMs;
  }

  /** @param {string} toolName */
  async maybeDelay(toolName) {
    if (!this._enabled) return;
    if (toolName === "list_sessions" || toolName === "browser_get_config") return;
    const span = Math.max(0, this._maxMs - this._minMs);
    const delay = this._minMs + Math.floor(Math.random() * (span + 1));
    await new Promise((r) => setTimeout(r, delay));
  }
}