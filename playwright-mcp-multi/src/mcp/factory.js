import { readFileSync } from "node:fs";
import { loadSessionManagerOptions } from "../config.js";
import { DomainLimiter } from "../session/DomainLimiter.js";
import { Pacing } from "../session/Pacing.js";
import { ProfileStore } from "../session/ProfileStore.js";
import { SessionManager } from "../session/SessionManager.js";
import { MultiSessionBackend } from "./MultiSessionBackend.js";
import { SessionToolHandler } from "./SessionToolHandler.js";
import { sessionToolSchemas } from "./sessionToolSchemas.js";
import { playwrightTools, utilsBundle } from "../playwrightCore.js";

const packageVersion = JSON.parse(
  readFileSync(new URL("../../node_modules/@playwright/mcp/package.json", import.meta.url), "utf8"),
).version;

const { z } = utilsBundle;

/** @type {SessionManager | null} */
let sharedSessionManager = null;

/**
 * @param {Awaited<ReturnType<typeof playwrightTools.resolveCLIConfigForMCP>>} config
 * @param {ReturnType<typeof playwrightTools.filteredTools>} browserTools
 */
export function createMultiSessionFactory(config, browserTools) {
  const sessionOptions = loadSessionManagerOptions();
  const profileStore = new ProfileStore(sessionOptions.profilesDir);
  const pacing = new Pacing({
    enabled: sessionOptions.pacingEnabled,
    minMs: sessionOptions.pacingMinMs,
    maxMs: sessionOptions.pacingMaxMs,
  });
  const domainLimiter = new DomainLimiter(sessionOptions.maxPerDomain);

  if (!sharedSessionManager) {
    sharedSessionManager = new SessionManager({
      options: sessionOptions,
      profileStore,
      playwrightConfig: config,
      browserTools,
      domainLimiter,
    });
  }

  const sessionTools = new SessionToolHandler(sharedSessionManager);

  const browserSchemas = browserTools.map((tool) => ({
    ...tool.schema,
    description: `${tool.schema.description}\n\nOptional session_id targets a specific isolated session (default: shared "default" session).`,
    inputSchema: tool.schema.inputSchema.extend({
      session_id: z
        .string()
        .optional()
        .describe('Target browser session (omit for the default session)'),
    }),
  }));

  return {
    factory: {
      name: "Playwright",
      nameInConfig: "playwright",
      version: packageVersion,
      toolSchemas: [...sessionToolSchemas, ...browserSchemas],
      ignoreRoots: config["ignoreRoots"], // pragma: allowlist secret
      create: async (clientInfo) => {
        await sharedSessionManager.ensureInitialized(clientInfo);
        return new MultiSessionBackend({
          sessionManager: sharedSessionManager,
          pacing,
          domainLimiter,
          sessionTools,
        });
      },
    },
    sessionManager: sharedSessionManager,
    sessionOptions,
  };
}

/** Test hook */
export function resetSharedSessionManager() {
  sharedSessionManager = null;
}