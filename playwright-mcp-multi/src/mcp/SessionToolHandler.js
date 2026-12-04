export class SessionToolHandler {
  /** @param {import('../session/SessionManager.js').SessionManager} sessionManager */
  constructor(sessionManager) {
    this._sessionManager = sessionManager;
  }

  /**
   * @param {string} name
   * @param {Record<string, unknown>} args
   */
  async handle(name, args) {
    switch (name) {
      case "create_session": {
        const session = await this._sessionManager.createSession({
          label: typeof args.label === "string" ? args.label : undefined,
          profileName: typeof args.profile === "string" ? args.profile : null,
        });
        const snapshot = await session.snapshot();
        return textResult(
          `Created session ${snapshot.id} (${snapshot.label}).\n` +
            JSON.stringify(snapshot, null, 2),
        );
      }
      case "list_sessions": {
        const rows = await this._sessionManager.listSessions();
        return textResult(JSON.stringify(rows, null, 2));
      }
      case "close_session": {
        const sessionId = requireString(args.session_id, "session_id");
        const result = await this._sessionManager.closeSession(sessionId, {
          saveProfile: typeof args.save_profile === "string" ? args.save_profile : undefined,
        });
        return textResult(JSON.stringify(result, null, 2));
      }
      case "save_profile": {
        const sessionId = this._sessionManager.resolveSessionId(
          typeof args.session_id === "string" ? args.session_id : undefined,
        );
        const profileName = requireString(args.profile, "profile");
        const result = await this._sessionManager.saveSessionProfile(sessionId, profileName);
        return textResult(JSON.stringify(result, null, 2));
      }
      case "switch_viewer_session": {
        const sessionId = requireString(args.session_id, "session_id");
        const session = await this._sessionManager.focusSession(sessionId);
        const snapshot = await session.snapshot();
        return textResult(`Viewer focused on session ${snapshot.id} (${snapshot.label}).`);
      }
      default:
        throw new Error(`Unknown session tool: ${name}`);
    }
  }
}

/**
 * @param {string} text
 */
function textResult(text) {
  return { content: [{ type: "text", text }], isError: false };
}

/**
 * @param {unknown} value
 * @param {string} field
 */
function requireString(value, field) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${field} is required`);
  }
  return value.trim();
}