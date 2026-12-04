import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Pacing } from "../src/session/Pacing.js";

describe("Pacing", () => {
  it("skips delay when disabled", async () => {
    const pacing = new Pacing({ enabled: false, minMs: 500, maxMs: 500 });
    const start = Date.now();
    await pacing.maybeDelay("browser_click");
    assert.ok(Date.now() - start < 50);
  });
});