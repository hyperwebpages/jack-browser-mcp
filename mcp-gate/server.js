import crypto from "node:crypto";
import express from "express";
import { createProxyMiddleware } from "http-proxy-middleware";

const port = Number(process.env.PORT ?? 3000);
const secret = String(process.env.MCP_PATH_SECRET ?? "");
const upstreamOrigin = String(process.env.UPSTREAM_MCP_URL ?? "http://playwright-mcp:8931").replace(/\/$/, "");

if (secret.length < 32) {
  throw new Error("MCP_PATH_SECRET must be at least 32 characters");
}

function secretsEqual(a, b) {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  if (aa.length !== bb.length) return false;
  return crypto.timingSafeEqual(aa, bb);
}

function notFound(_req, res) {
  res.status(404).type("text/plain").send("not found");
}

function secretGate(req, res, next) {
  const provided = String(req.params.provided ?? "");
  if (provided.length > 256 || !secretsEqual(provided, secret)) {
    notFound(req, res);
    return;
  }
  next();
}

function makeStreamProxy(upstreamPath) {
  return createProxyMiddleware({
    target: upstreamOrigin,
    changeOrigin: true,
    ws: true,
    pathRewrite: () => upstreamPath,
    on: {
      proxyReq: (proxyReq) => {
        proxyReq.setHeader("host", "localhost:8931");
      },
    },
  });
}

const app = express();
app.disable("x-powered-by");

const mcpProxy = makeStreamProxy("/mcp");
const sseProxy = makeStreamProxy("/sse");

app.get("/.well-known/oauth-protected-resource", notFound);
app.get("/.well-known/oauth-authorization-server", notFound);

app.use("/mcp/:provided", secretGate, mcpProxy);
app.use("/sse/:provided", secretGate, sseProxy);

app.get("/healthz", (_req, res) => {
  res.status(200).json({ ok: true });
});

app.use(notFound);

app.listen(port, "0.0.0.0", () => {
  console.log(JSON.stringify({ event: "mcp_gate_listening", port, upstreamOrigin }));
});
