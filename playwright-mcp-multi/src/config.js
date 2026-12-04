/** @typedef {import('playwright').BrowserContextOptions} BrowserContextOptions */

/**
 * @returns {import('./session/SessionManager.js').SessionManagerOptions}
 */
export function loadSessionManagerOptions(env = process.env) {
  const profilesDir = env.LOGIN_PROFILES_DIR ?? "/data/login-profiles";
  const maxSessions = parsePositiveInt(env.MAX_CONCURRENT_SESSIONS, 3);
  const idleTimeoutMs = parsePositiveInt(env.SESSION_IDLE_TIMEOUT_MS, 15 * 60 * 1000);
  const pacingEnabled = parseBool(env.HUMAN_PACING_ENABLED, true);
  const pacingMinMs = parsePositiveInt(env.HUMAN_PACING_MIN_MS, 100);
  const pacingMaxMs = parsePositiveInt(env.HUMAN_PACING_MAX_MS, 400);
  const maxPerDomain = parsePositiveInt(env.MAX_SESSIONS_PER_DOMAIN, 1);
  const viewerPort = parsePositiveInt(env.VIEWER_API_PORT, 8932);
  const memoryLogIntervalMs = parsePositiveInt(env.MEMORY_LOG_INTERVAL_MS, 5 * 60 * 1000);

  if (pacingMinMs > pacingMaxMs) {
    throw new Error("HUMAN_PACING_MIN_MS must be <= HUMAN_PACING_MAX_MS");
  }

  return {
    profilesDir,
    maxSessions,
    idleTimeoutMs,
    pacingEnabled,
    pacingMinMs,
    pacingMaxMs,
    maxPerDomain,
    viewerPort,
    memoryLogIntervalMs,
    defaultSessionId: "default",
  };
}

/**
 * @param {string | undefined} raw
 * @param {number} fallback
 */
function parsePositiveInt(raw, fallback) {
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`Invalid integer env value: ${raw}`);
  }
  return Math.floor(n);
}

/**
 * @param {string | undefined} raw
 * @param {boolean} fallback
 */
function parseBool(raw, fallback) {
  if (raw === undefined || raw === "") return fallback;
  const v = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(v)) return true;
  if (["0", "false", "no", "off"].includes(v)) return false;
  throw new Error(`Invalid boolean env value: ${raw}`);
}