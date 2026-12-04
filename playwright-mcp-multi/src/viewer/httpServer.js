import crypto from "node:crypto";
import http from "node:http";

/**
 * @param {string | undefined} raw
 */
export function loadSessionApiToken(raw = process.env.SESSION_API_TOKEN) {
  const token = String(raw ?? "").trim();
  if (token.length < 16) {
    throw new Error("SESSION_API_TOKEN must be set (min 16 characters)");
  }
  return token;
}

/**
 * @param {import('http').IncomingMessage} req
 * @param {string} token
 */
export function isViewerAuthorized(req, token) {
  const auth = req.headers.authorization ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const provided = auth.slice(7).trim();
    return provided.length > 0 && timingSafeEqual(provided, token);
  }
  const header = req.headers["x-session-api-token"];
  if (typeof header === "string" && header.length > 0) {
    return timingSafeEqual(header, token);
  }
  return false;
}

/**
 * @param {string} a
 * @param {string} b
 */
function timingSafeEqual(a, b) {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  if (aa.length !== bb.length) return false;
  return crypto.timingSafeEqual(aa, bb);
}

/**
 * @param {import('../session/SessionManager.js').SessionManager} sessionManager
 * @param {number} port
 * @param {string} [token]
 */
export function startViewerApi(sessionManager, port, token = loadSessionApiToken()) {
  const server = http.createServer((req, res) => {
    void handleRequest(sessionManager, req, res, token);
  });
  server.listen(port, "0.0.0.0", () => {
    console.log(JSON.stringify({ event: "viewer_api_listening", port }));
  });
  return server;
}

/**
 * @param {import('../session/SessionManager.js').SessionManager} sessionManager
 * @param {import('http').IncomingMessage} req
 * @param {import('http').ServerResponse} res
 * @param {string} token
 */
async function handleRequest(sessionManager, req, res, token) {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  if (!isViewerAuthorized(req, token)) {
    return json(res, 401, { error: "unauthorized" });
  }
  try {
    if (url.pathname === "/viewer/healthz" && req.method === "GET") {
      return json(res, 200, { ok: true });
    }
    if (url.pathname === "/viewer/sessions" && req.method === "GET") {
      const sessions = await sessionManager.listSessions();
      return json(res, 200, { sessions });
    }
    if (url.pathname.startsWith("/viewer/focus/") && req.method === "POST") {
      const sessionId = decodeURIComponent(url.pathname.slice("/viewer/focus/".length));
      if (!sessionId) return json(res, 400, { error: "session id required" });
      const session = await sessionManager.focusSession(sessionId);
      return json(res, 200, { session: await session.snapshot() });
    }
    json(res, 404, { error: "not found" });
  } catch (error) {
    json(res, 500, { error: error instanceof Error ? error.message : String(error) });
  }
}

/**
 * @param {import('http').ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 */
function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}