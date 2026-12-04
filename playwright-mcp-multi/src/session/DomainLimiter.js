import { hostnameFromUrl } from "../util/urls.js";

export class DomainLimiter {
  /**
   * @param {number} maxPerDomain
   */
  constructor(maxPerDomain) {
    this._max = maxPerDomain;
    /** @type {Map<string, Map<string, Set<string>>>} profileKey -> domain -> sessionIds */
    this._byProfile = new Map();
    /** @type {Map<string, Map<string, string>>} profileKey -> sessionId -> domain */
    this._held = new Map();
  }

  /**
   * @param {string | null | undefined} profileName
   */
  _profileKey(profileName) {
    return profileName?.trim() || "__none__";
  }

  /**
   * @param {string} profileKey
   * @param {string} domain
   * @param {string} sessionId
   */
  _removeFromDomain(profileKey, domain, sessionId) {
    const byDomain = this._byProfile.get(profileKey);
    const sessions = byDomain?.get(domain);
    sessions?.delete(sessionId);
    if (sessions && sessions.size === 0) {
      byDomain.delete(domain);
    }
    if (byDomain && byDomain.size === 0) {
      this._byProfile.delete(profileKey);
    }
  }

  /**
   * @param {string} profileKey
   * @param {string} sessionId
   */
  _releaseSession(profileKey, sessionId) {
    const held = this._held.get(profileKey);
    const prev = held?.get(sessionId);
    if (!prev) return;
    this._removeFromDomain(profileKey, prev, sessionId);
    held.delete(sessionId);
    if (held.size === 0) {
      this._held.delete(profileKey);
    }
  }

  /**
   * @param {{ profileName?: string | null, sessionId: string, url: string }} input
   */
  setSessionDomain(input) {
    const profileKey = this._profileKey(input.profileName);
    const domain = hostnameFromUrl(input.url);
    const held =
      this._held.get(profileKey) ?? (() => {
        const map = new Map();
        this._held.set(profileKey, map);
        return map;
      })();

    const prev = held.get(input.sessionId);
    if (!domain) {
      if (prev) this._releaseSession(profileKey, input.sessionId);
      return;
    }
    if (prev === domain) return;

    if (prev) {
      this._removeFromDomain(profileKey, prev, input.sessionId);
      held.delete(input.sessionId);
    }

    let byDomain = this._byProfile.get(profileKey);
    if (!byDomain) {
      byDomain = new Map();
      this._byProfile.set(profileKey, byDomain);
    }
    let sessions = byDomain.get(domain);
    if (!sessions) {
      sessions = new Set();
      byDomain.set(domain, sessions);
    }
    if (!sessions.has(input.sessionId) && sessions.size >= this._max) {
      throw new Error(
        `Per-domain limit reached (${this._max} concurrent session(s) on ${domain} for profile "${input.profileName ?? "default"}"). ` +
          `Close another session on this domain or use a different login profile.`,
      );
    }
    sessions.add(input.sessionId);
    held.set(input.sessionId, domain);
  }

  /** @param {import('./BrowserSession.js').BrowserSession} session */
  clearSession(session) {
    this._releaseSession(this._profileKey(session.profileName), session.id);
  }
}