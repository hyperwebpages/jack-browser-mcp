import { EventEmitter } from "node:events";
import { SESSION_TOOL_NAMES } from "./sessionToolSchemas.js";
import { SessionToolHandler } from "./SessionToolHandler.js";
import { primaryPageUrl } from "../util/urls.js";

/**
 * @typedef {{ cwd: string, clientName: string }} ClientInfo
 */

/**
 * MCP server factory backend; must extend EventEmitter (see playwright-core MCP server).
 */
export class MultiSessionBackend extends EventEmitter {
  /**
   * @param {{
   *   sessionManager: import('../session/SessionManager.js').SessionManager,
   *   pacing: import('../session/Pacing.js').Pacing,
   *   domainLimiter: import('../session/DomainLimiter.js').DomainLimiter,
   *   sessionTools: SessionToolHandler,
   * }} deps
   */
  constructor(deps) {
    super();
    this._sessionManager = deps.sessionManager;
    this._pacing = deps.pacing;
    this._domainLimiter = deps.domainLimiter;
    this._sessionTools = deps.sessionTools;
    deps.sessionManager.onBrowserDisconnected(() => this.emit("disconnected"));
  }

  async initialize(_clientInfo) {
    // SessionManager already initialized in factory.create
  }

  dynamicTools() {
    return [];
  }

  /**
   * @param {string} name
   * @param {Record<string, unknown>} rawArguments
   * @param {AbortSignal} [signal]
   */
  async callTool(name, rawArguments = {}, signal) {
    try {
      if (SESSION_TOOL_NAMES.has(name)) {
        return await this._sessionTools.handle(name, rawArguments);
      }

      const sessionId = this._sessionManager.resolveSessionId(
        typeof rawArguments.session_id === "string" ? rawArguments.session_id : undefined,
      );
      const session = this._sessionManager.getSession(sessionId);

      if (name === "browser_navigate" && typeof rawArguments.url === "string") {
        this._domainLimiter.setSessionDomain({
          profileName: session.profileName,
          sessionId,
          url: rawArguments.url,
        });
      }

      await this._pacing.maybeDelay(name);

      const forwarded = { ...rawArguments };
      delete forwarded.session_id;

      const result = await session.backend.callTool(name, forwarded, signal);
      session.touch();

      if (!result.isError) {
        const currentUrl = await primaryPageUrl(session.context.pages());
        if (currentUrl && currentUrl !== "about:blank") {
          this._domainLimiter.setSessionDomain({
            profileName: session.profileName,
            sessionId,
            url: currentUrl,
          });
        }
      }

      return result;
    } catch (error) {
      return {
        content: [{ type: "text", text: `### Error\n${error instanceof Error ? error.message : String(error)}` }],
        isError: true,
      };
    }
  }

  async dispose() {
    // Sessions outlive a single MCP HTTP client; nothing to tear down per connection.
  }
}