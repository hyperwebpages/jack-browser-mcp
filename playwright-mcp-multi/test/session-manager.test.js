import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import playwright from "playwright";
import { ProfileStore } from "../src/session/ProfileStore.js";
import { DomainLimiter } from "../src/session/DomainLimiter.js";
import { SessionManager } from "../src/session/SessionManager.js";
import { resetSharedSessionManager } from "../src/mcp/factory.js";

describe("SessionManager", () => {
  /** @type {import('playwright').Browser} */
  let browser;

  before(async () => {
    browser = await playwright.chromium.launch({ headless: true });
  });

  after(async () => {
    resetSharedSessionManager();
    await browser.close();
  });

  function makeManager(maxSessions = 3, idleTimeoutMs = 50) {
    const profilesDir = `/tmp/cb-profiles-${Date.now()}-${Math.random()}`;
    const profileStore = new ProfileStore(profilesDir);
    const domainLimiter = new DomainLimiter(1);
    const fakeConfig = {
      browser: {
        cdpEndpoint: null,
        contextOptions: {},
        cdpTimeout: 5000,
        cdpHeaders: undefined,
      },
    };
    /** @type {import('playwright-core/lib/coreBundle').tools['filteredTools'] extends (c: unknown) => infer R ? R : never} */
    const browserTools = [];
    const manager = new SessionManager({
      options: {
        profilesDir,
        maxSessions,
        idleTimeoutMs,
        pacingEnabled: false,
        pacingMinMs: 0,
        pacingMaxMs: 0,
        maxPerDomain: 1,
        viewerPort: 0,
        memoryLogIntervalMs: 600000,
        defaultSessionId: "default",
      },
      profileStore,
      playwrightConfig: fakeConfig,
      browserTools,
      domainLimiter,
    });
    manager._browser = browser;
    return { manager, domainLimiter, profilesDir };
  }

  it("enforces max concurrent sessions", async () => {
    const { manager } = makeManager(2);
    await manager._openSession({
      sessionId: "default",
      label: "default",
      profileName: null,
      isDefault: true,
    });
    await manager.createSession({ label: "a" });
    await assert.rejects(
      () => manager.createSession({ label: "b" }),
      /Maximum concurrent sessions/,
    );
  });

  it("isolates cookies between sessions", async () => {
    const { manager } = makeManager(3);
    await manager._openSession({
      sessionId: "default",
      label: "default",
      profileName: null,
      isDefault: true,
    });
    const session = await manager.createSession({ label: "iso" });
    const ctxA = manager.getSession("default").context;
    const ctxB = session.context;
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    await pageA.goto("https://example.com");
    await pageA.context().addCookies([
      {
        name: "secret",
        value: "alpha",
        domain: "example.com",
        path: "/",
      },
    ]);
    await pageB.goto("https://example.com");
    const cookiesB = await ctxB.cookies();
    assert.equal(
      cookiesB.some((c) => c.name === "secret"),
      false,
      "cookie must not leak into another session context",
    );
    await pageA.close();
    await pageB.close();
  });

  it("closes idle sessions after timeout", async () => {
    const { manager } = makeManager(3, 40);
    await manager._openSession({
      sessionId: "default",
      label: "default",
      profileName: null,
      isDefault: true,
    });
    const session = await manager.createSession({ label: "idle-me" });
    session.lastActivityAt = Date.now() - 100;
    await manager._onIdleTick();
    assert.throws(() => manager.getSession(session.id), /Unknown or closed/);
  });
});

describe("ProfileStore", () => {
  it("rejects unsafe profile names", async () => {
    const { sanitizeProfileName } = await import("../src/session/ProfileStore.js");
    assert.throws(() => sanitizeProfileName("../x"), /Profile name/);
  });
});

describe("saveSessionProfile", () => {
  /** @type {import('playwright').Browser} */
  let browser;

  before(async () => {
    browser = await playwright.chromium.launch({ headless: true });
  });

  after(async () => {
    resetSharedSessionManager();
    await browser.close();
  });

  it("persists default session without closing it", async () => {
    const profilesDir = `/tmp/cb-profiles-${Date.now()}-${Math.random()}`;
    const profileStore = new ProfileStore(profilesDir);
    const fakeConfig = {
      browser: { cdpEndpoint: null, contextOptions: {}, cdpTimeout: 5000, cdpHeaders: undefined },
    };
    const manager = new SessionManager({
      options: {
        profilesDir,
        maxSessions: 3,
        idleTimeoutMs: 60000,
        pacingEnabled: false,
        pacingMinMs: 0,
        pacingMaxMs: 0,
        maxPerDomain: 1,
        viewerPort: 0,
        memoryLogIntervalMs: 600000,
        defaultSessionId: "default",
      },
      profileStore,
      playwrightConfig: fakeConfig,
      browserTools: [],
    });
    manager._browser = browser;
    await manager._openSession({
      sessionId: "default",
      label: "default",
      profileName: null,
      isDefault: true,
    });
    const page = await manager.getSession("default").context.newPage();
    await page.goto("https://example.com");
    await page.context().addCookies([
      { name: "saved", value: "yes", domain: "example.com", path: "/" },
    ]);

    const result = await manager.saveSessionProfile("default", "example");
    assert.equal(result.savedProfile, "example");
    manager.getSession("default");

    assert.equal(await profileStore.exists("example"), true);
    await page.close();
  });
});