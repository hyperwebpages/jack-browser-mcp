import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { describe, it } from "node:test";
import { DomainLimiter } from "../src/session/DomainLimiter.js";
import { Pacing } from "../src/session/Pacing.js";
import { MultiSessionBackend } from "../src/mcp/MultiSessionBackend.js";
import { SessionToolHandler } from "../src/mcp/SessionToolHandler.js";

describe("MultiSessionBackend MCP server contract", () => {
  it("extends EventEmitter so MCP server can register lifecycle listeners", () => {
    const sessionManager = {
      onBrowserDisconnected() {},
    };
    const backend = new MultiSessionBackend({
      sessionManager,
      pacing: new Pacing({ enabled: false, minMs: 0, maxMs: 0 }),
      domainLimiter: new DomainLimiter(2),
      sessionTools: new SessionToolHandler(/** @type {*} */ (sessionManager)),
    });
    assert.ok(backend instanceof EventEmitter);

    let disconnected = false;
    backend.once("disconnected", () => {
      disconnected = true;
    });
    backend.emit("disconnected");
    assert.equal(disconnected, true);
  });
});