import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DomainLimiter } from "../src/session/DomainLimiter.js";

describe("DomainLimiter", () => {
  it("blocks a second session on the same domain for one profile", () => {
    const limiter = new DomainLimiter(1);
    limiter.setSessionDomain({
      profileName: null,
      sessionId: "s1",
      url: "https://example.com/a",
    });
    assert.throws(
      () =>
        limiter.setSessionDomain({
          profileName: null,
          sessionId: "s2",
          url: "https://example.com/b",
        }),
      /Per-domain limit/,
    );
  });

  it("releases the previous domain when one session navigates elsewhere", () => {
    const limiter = new DomainLimiter(1);
    limiter.setSessionDomain({
      profileName: null,
      sessionId: "default",
      url: "https://a.example/",
    });
    limiter.setSessionDomain({
      profileName: null,
      sessionId: "default",
      url: "https://b.example/",
    });
    assert.doesNotThrow(() =>
      limiter.setSessionDomain({
        profileName: null,
        sessionId: "s2",
        url: "https://a.example/page",
      }),
    );
  });

  it("keeps the per-domain cap after the default session moves on", () => {
    const limiter = new DomainLimiter(1);
    limiter.setSessionDomain({
      profileName: null,
      sessionId: "default",
      url: "https://shared.example/",
    });
    assert.throws(
      () =>
        limiter.setSessionDomain({
          profileName: null,
          sessionId: "other",
          url: "https://shared.example/2",
        }),
      /Per-domain limit/,
    );
    limiter.setSessionDomain({
      profileName: null,
      sessionId: "default",
      url: "https://elsewhere.example/",
    });
    assert.doesNotThrow(() =>
      limiter.setSessionDomain({
        profileName: null,
        sessionId: "other",
        url: "https://shared.example/2",
      }),
    );
  });
});