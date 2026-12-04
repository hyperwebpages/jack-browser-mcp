import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const core = require("playwright-core/lib/coreBundle");
const utilsBundle = require("playwright-core/lib/utilsBundle");

export const playwrightTools = core.tools;
export { utilsBundle };