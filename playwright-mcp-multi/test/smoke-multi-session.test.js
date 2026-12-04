import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import playwright from "playwright";
import { DomainLimiter } from "../src/session/DomainLimiter.js";
import { Pacing } from "../src/session/Pacing.js";
import { ProfileStore } from "../src/session/ProfileStore.js";
import { SessionManager } from "../src/session/SessionManager.js";
import { MultiSessionBackend } from "../src/mcp/MultiSessionBackend.js";
import { SessionToolHandler } from "../src/mcp/SessionToolHandler.js";
import { resetSharedSessionManager } from "../src/mcp/factory.js";

describe("smoke: multi-session integration", () => {
  /** @type {import('playwright').Browser} */
  let browser;
  /** @type {SessionManager} */
  let manager;
  /** @type {MultiSessionBackend} */
  let backend;
  /** @type {DomainLimiter} */
  let domainLimiter;

  before(async () => {
    resetSharedSessionManager();
    browser = await playwright.chromium.launch({ headless: true });
    const profilesDir = `/tmp/cb-smoke-${Date.now()}`;
    const profileStore = new ProfileStore(profilesDir);
    domainLimiter = new DomainLimiter(1);
    const pacing = new Pacing({ enabled: false, minMs: 0, maxMs: 0 });
    manager = new SessionManager({
      options: {
        profilesDir,
        maxSessions: 3,
        idleTimeoutMs: 80,
        pacingEnabled: false,
        pacingMinMs: 0,
        pacingMaxMs: 0,
        maxPerDomain: 1,
        viewerPort: 0,
        memoryLogIntervalMs: 9_999_999,
        defaultSessionId: "default",
      },
      profileStore,
      playwrightConfig: {
        browser: { contextOptions: {}, cdpEndpoint: null, cdpTimeout: 5000, cdpHeaders: undefined },
      },
      browserTools: [],
      domainLimiter,
    });
    manager._browser = browser;
    await manager._openSession({
      sessionId: "default",
      label: "default",
      profileName: null,
      isDefault: true,
    });
    const sessionTools = new SessionToolHandler(manager);
    backend = new MultiSessionBackend({
      sessionManager: manager,
      pacing,
      domainLimiter,
      sessionTools,
    });
  });

  after(async () => {
    resetSharedSessionManager();
    await manager.dispose().catch(() => {});
    await browser.close();
  });

  it("creates two extra sessions (3 total with default)", async () => {
    const s1 = await manager.createSession({ label: "one" });
    const s2 = await manager.createSession({ label: "two" });
    const list = await manager.listSessions();
    assert.equal(list.length, 3);
    assert.ok(list.some((r) => r.id === s1.id));
    assert.ok(list.some((r) => r.id === s2.id));
  });

  it("blocks a fourth session (max 3)", async () => {
    await assert.rejects(() => manager.createSession({ label: "four" }), /Maximum concurrent sessions/);
  });

  it("does not leak cookies between default and another session", async () => {
    const def = manager.getSession("default");
    const extra = (await manager.listSessions()).find((s) => s.id !== "default");
    assert.ok(extra);
    const sess = manager.getSession(extra.id);
    const pageDef = await def.context.newPage();
    const pageIso = await sess.context.newPage();
    await pageDef.goto("https://example.com");
    await def.context.addCookies([
      { name: "smoke", value: "only-default", domain: "example.com", path: "/" },
    ]);
    await pageIso.goto("https://example.com");
    const leaked = await sess.context.cookies("https://example.com");
    assert.equal(
      leaked.some((c) => c.name === "smoke"),
      false,
    );
    await pageDef.close();
    await pageIso.close();
  });

  it("enforces per-domain cap via MultiSessionBackend", async () => {
    const sessions = (await manager.listSessions()).filter((s) => !s.isDefault);
    assert.ok(sessions.length >= 2);
    const idA = sessions[0].id;
    const idB = sessions[1].id;
    domainLimiter.setSessionDomain({
      profileName: null,
      sessionId: idA,
      url: "https://example.org",
    });
    const navDup = await backend.callTool("browser_navigate", {
      session_id: idB,
      url: "https://example.org/other",
    });
    assert.equal(navDup.isError, true);
    assert.match(String(navDup.content[0]?.text), /Per-domain limit/);
  });

  it("resolves omitted session_id to default session", async () => {
    const def = manager.getSession("default");
    const touchedAt = def.lastActivityAt;
    await backend.callTool("browser_navigate", { url: "https://example.com" });
    assert.equal(manager.resolveSessionId(undefined), "default");
    assert.ok(def.lastActivityAt >= touchedAt);
    assert.equal(def.isDefault, true);
  });

  it("closes idle non-default sessions", async () => {
    const nonDefault = (await manager.listSessions()).find((s) => !s.isDefault);
    assert.ok(nonDefault);
    const session = manager.getSession(nonDefault.id);
    session.lastActivityAt = Date.now() - 200;
    await manager._onIdleTick();
    assert.throws(() => manager.getSession(nonDefault.id), /Unknown or closed/);
    const list = await manager.listSessions();
    assert.ok(list.every((s) => s.isDefault || s.id === "default"));
  });
});