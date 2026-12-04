#!/usr/bin/env node
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createMultiSessionFactory } from "./mcp/factory.js";
import { startViewerApi } from "./viewer/httpServer.js";

const require = createRequire(import.meta.url);
const { program } = require("playwright-core/lib/utilsBundle");
const { tools } = require("playwright-core/lib/coreBundle");

const packageJSON = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

tools.setupExitWatchdog();
const p = program.version(`Version ${packageJSON.version}`).name("Jack browser MCP");
tools.decorateMCPCommand(p);

p.action(async (options) => {
  const config = await tools.resolveCLIConfigForMCP(options);
  const browserTools = tools.filteredTools(config);
  const { factory, sessionManager, sessionOptions } = createMultiSessionFactory(
    config,
    browserTools,
  );
  startViewerApi(sessionManager, sessionOptions.viewerPort);
  await tools.start(factory, config.server);
});

await p.parseAsync(process.argv);