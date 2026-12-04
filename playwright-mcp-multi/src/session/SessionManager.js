import crypto from "node:crypto";
import playwright from "playwright";
import { playwrightTools as pwTools } from "../playwrightCore.js";
import { BrowserSession, SESSION_STATUS } from "./BrowserSession.js";
import { ProfileStore, sanitizeProfileName } from "./ProfileStore.js";

/**
 * @typedef {import('../config.js').loadSessionManagerOptions extends () => infer R ? R : never} SessionManagerOptions
 */

export class SessionManager {
  /**
   * @param {{
   *   options: SessionManagerOptions,
   *   profileStore: ProfileStore,
   *   playwrightConfig: Awaited<ReturnType<typeof import('playwright-core/lib/coreBundle.js')['resolveCLIConfigForMCP']>>,
   *   browserTools: ReturnType<typeof import('playwright-core/lib/coreBundle.js')['filteredTools']>,
   *   domainLimiter?: import('./DomainLimiter.js').DomainLimiter,
   * }} deps
   */
  constructor(deps) {
    this._options = deps.options;
    this._profiles = deps.profileStore;
    this._config = deps.playwrightConfig;
    this._tools = deps.browserTools;
    this._domainLimiter = deps.domainLimiter ?? null;
    /** @type {import('playwright').Browser | null} */
    this._browser = null;
    /** @type {Map<string, BrowserSession>} */
    this._sessions = new Map();
    /** @type {import('../mcp/MultiSessionBackend.js').ClientInfo | null} */
    this._clientInfo = null;
    this._initPromise = null;
    /** @type {NodeJS.Timeout | null} */
    this._idleTimer = null;
    /** @type {NodeJS.Timeout | null} */
    this._memoryTimer = null;
    /** @type {Set<() => void>} */
    this._browserDisconnectedListeners = new Set();
  }

  /** @param {() => void} listener */
  onBrowserDisconnected(listener) {
    this._browserDisconnectedListeners.add(listener);
  }

  _notifyBrowserDisconnected() {
    for (const listener of this._browserDisconnectedListeners) {
      listener();
    }
  }

  /**
   * @param {import('../mcp/MultiSessionBackend.js').ClientInfo} clientInfo
   */
  async ensureInitialized(clientInfo) {
    if (this._sessions.size > 0 && this._browser) return;
    this._clientInfo = clientInfo;
    if (!this._initPromise) {
      this._initPromise = this._initialize();
    }
    await this._initPromise;
  }

  async _initialize() {
    await this._profiles.ensureReady();
    this._browser = await this._connectBrowser();
    await this._openSession({
      sessionId: this._options.defaultSessionId,
      label: "default",
      profileName: null,
      isDefault: true,
    });
    this._startIdleWatcher();
    this._startMemoryLogger();
  }

  async _connectBrowser() {
    const endpoint = this._config.browser.cdpEndpoint;
    if (!endpoint) {
      throw new Error("CDP endpoint is required (pass --cdp-endpoint)");
    }
    const browser = await playwright.chromium.connectOverCDP(endpoint, {
      timeout: this._config.browser.cdpTimeout,
      headers: this._config.browser.cdpHeaders,
    });
    browser.on("disconnected", () => this._notifyBrowserDisconnected());
    return browser;
  }

  /**
   * @param {{ sessionId?: string, label?: string, profileName?: string | null, isDefault?: boolean }} params
   */
  async createSession(params = {}) {
    if (this._sessions.size >= this._options.maxSessions) {
      throw new Error(
        `Maximum concurrent sessions (${this._options.maxSessions}) reached. Close an idle session with close_session before opening another.`,
      );
    }
    const label = (params.label ?? "").trim() || `session-${this._sessions.size + 1}`;
    const profileName = params.profileName?.trim() ? sanitizeProfileName(params.profileName) : null;
    if (profileName) {
      const exists = await this._profiles.exists(profileName);
      if (!exists) {
        throw new Error(
          `Login profile "${profileName}" not found. Log in, then save_profile (or close_session with save_profile).`,
        );
      }
    }
    const sessionId = params.sessionId ?? crypto.randomUUID();
    return this._openSession({ sessionId, label, profileName, isDefault: !!params.isDefault });
  }

  /**
   * @param {{ sessionId: string, label: string, profileName: string | null, isDefault?: boolean }} input
   */
  async _openSession(input) {
    if (!this._browser) {
      throw new Error("Session manager not initialized");
    }
    if (this._sessions.has(input.sessionId)) {
      throw new Error(`Session already exists: ${input.sessionId}`);
    }
    const clientInfo = this._clientInfo ?? { cwd: process.cwd(), clientName: "jack-browser-mcp" };
    let context;
    if (input.isDefault) {
      context =
        this._browser.contexts()[0] ??
        (await this._browser.newContext(this._config.browser.contextOptions));
    } else {
      const options = { ...this._config.browser.contextOptions };
      if (input.profileName) {
        options.storageState = this._profiles.profilePath(input.profileName);
      }
      context = await this._browser.newContext(options);
      const page = context.pages()[0] ?? (await context.newPage());
      if (!page.url() || page.url() === "about:blank") {
        await page.goto("about:blank").catch(() => {});
      }
    }
    const backend = new pwTools.BrowserBackend(this._config, context, this._tools);
    await backend.initialize(clientInfo);
    const session = new BrowserSession({
      id: input.sessionId,
      label: input.label,
      profileName: input.profileName,
      context,
      backend,
      isDefault: input.isDefault,
    });
    this._sessions.set(session.id, session);
    await session.snapshot();
    return session;
  }

  /**
   * @param {string} sessionId
   */
  getSession(sessionId) {
    const session = this._sessions.get(sessionId);
    if (!session || session.status === SESSION_STATUS.closed) {
      throw new Error(`Unknown or closed session: ${sessionId}`);
    }
    return session;
  }

  getDefaultSessionId() {
    return this._options.defaultSessionId;
  }

  resolveSessionId(sessionId) {
    return sessionId?.trim() ? sessionId.trim() : this._options.defaultSessionId;
  }

  async listSessions() {
    const rows = [];
    for (const session of this._sessions.values()) {
      if (session.status === SESSION_STATUS.closed) continue;
      rows.push(await session.snapshot());
    }
    return rows;
  }

  /**
   * @param {string} sessionId
   * @param {string} profileName
   */
  async saveSessionProfile(sessionId, profileName) {
    const session = this.getSession(sessionId);
    const savedProfile = sanitizeProfileName(profileName);
    await this._profiles.save(session.context, savedProfile);
    return { sessionId: session.id, savedProfile };
  }

  /**
   * @param {string} sessionId
   * @param {{ saveProfile?: string }} options
   */
  async closeSession(sessionId, options = {}) {
    const session = this.getSession(sessionId);
    if (session.isDefault) {
      throw new Error("The default session cannot be closed. Close other sessions instead.");
    }
    let savedProfile = null;
    if (options.saveProfile?.trim()) {
      const result = await this.saveSessionProfile(sessionId, options.saveProfile);
      savedProfile = result.savedProfile;
    }
    session.markClosed();
    this._domainLimiter?.clearSession(session);
    await session.backend.dispose().catch(() => {});
    await session.context.close().catch(() => {});
    this._sessions.delete(session.id);
    return { closed: sessionId, savedProfile };
  }

  /**
   * @param {string} sessionId
   */
  async focusSession(sessionId) {
    const session = this.getSession(sessionId);
    for (const other of this._sessions.values()) {
      other.setFocused(other.id === sessionId);
    }
    await session.bringToFront();
    session.touch();
    return session;
  }

  _startIdleWatcher() {
    if (this._idleTimer) return;
    const tickMs = Math.min(60_000, Math.max(5_000, Math.floor(this._options.idleTimeoutMs / 4)));
    this._idleTimer = setInterval(() => {
      void this._onIdleTick();
    }, tickMs);
    this._idleTimer.unref();
  }

  async _onIdleTick() {
    const now = Date.now();
    for (const session of [...this._sessions.values()]) {
      if (session.isDefault) continue;
      const idleFor = now - session.lastActivityAt;
      if (idleFor >= this._options.idleTimeoutMs) {
        console.log(
          JSON.stringify({
            event: "session_idle_close",
            sessionId: session.id,
            idleForMs: idleFor,
          }),
        );
        await this.closeSession(session.id).catch((e) => {
          console.error(JSON.stringify({ event: "session_idle_close_failed", error: String(e) }));
        });
      } else if (idleFor >= this._options.idleTimeoutMs / 2) {
        session.markIdle();
      }
    }
  }

  _startMemoryLogger() {
    if (this._memoryTimer) return;
    this._memoryTimer = setInterval(() => {
      const mem = process.memoryUsage();
      const perSession = this._sessions.size
        ? Math.round(mem.rss / this._sessions.size)
        : mem.rss;
      console.log(
        JSON.stringify({
          event: "memory_usage",
          sessions: this._sessions.size,
          rssBytes: mem.rss,
          rssPerSessionBytes: perSession,
          heapUsedBytes: mem.heapUsed,
        }),
      );
    }, this._options.memoryLogIntervalMs);
    this._memoryTimer.unref();
  }

  async dispose() {
    if (this._idleTimer) clearInterval(this._idleTimer);
    if (this._memoryTimer) clearInterval(this._memoryTimer);
    for (const id of [...this._sessions.keys()]) {
      if (id === this._options.defaultSessionId) continue;
      await this.closeSession(id).catch(() => {});
    }
    const def = this._sessions.get(this._options.defaultSessionId);
    await def?.backend.dispose().catch(() => {});
    await this._browser?.close().catch(() => {});
    this._sessions.clear();
  }
}