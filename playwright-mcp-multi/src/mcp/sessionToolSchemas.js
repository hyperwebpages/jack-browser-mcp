import { utilsBundle } from "../playwrightCore.js";

const { z } = utilsBundle;

export const SESSION_TOOL_NAMES = new Set([
  "create_session",
  "list_sessions",
  "close_session",
  "save_profile",
  "switch_viewer_session",
]);

export const sessionToolSchemas = [
  {
    name: "create_session",
    title: "Create browser session",
    description:
      "Open a new isolated browser session (separate cookies and storage). Optional label and saved login profile.",
    type: "action",
    inputSchema: z.object({
      label: z.string().optional().describe("Human-readable label for this session"),
      profile: z
        .string()
        .optional()
        .describe(
          "Named login profile to load (storage state saved with save_profile or close_session save_profile)",
        ),
    }),
  },
  {
    name: "list_sessions",
    title: "List browser sessions",
    description: "List active browser sessions (id, label, URL, status, last activity).",
    type: "readOnly",
    inputSchema: z.object({}),
  },
  {
    name: "close_session",
    title: "Close browser session",
    description: "Close a browser session and free its resources. Optionally persist cookies to a named profile.",
    type: "action",
    inputSchema: z.object({
      session_id: z.string().describe("Session to close"),
      save_profile: z
        .string()
        .optional()
        .describe("If set, writes this session's storage state to the named profile"),
    }),
  },
  {
    name: "save_profile",
    title: "Save login profile",
    description:
      "Write a session's cookies and storage to a named profile without closing the session. Use this for the default (noVNC) session.",
    type: "action",
    inputSchema: z.object({
      profile: z.string().describe("Profile name to write (e.g. amazon-uk)"),
      session_id: z
        .string()
        .optional()
        .describe("Session to save (defaults to the built-in default session)"),
    }),
  },
  {
    name: "switch_viewer_session",
    title: "Focus session in live viewer",
    description: "Bring a session's browser tab to the front on the live noVNC display (phone viewer).",
    type: "action",
    inputSchema: z.object({
      session_id: z.string().describe("Session to show in the viewer"),
    }),
  },
];