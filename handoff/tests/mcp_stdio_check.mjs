// Run from the repo's server/ folder:  cp ../handoff/tests/mcp_stdio_check.mjs . && node mcp_stdio_check.mjs  (set JOB_BUNNY_DATA_DIR to match the app)
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const t = new StdioClientTransport({ command: "npx", args: ["tsx", "src/mcp/stdio.ts"], cwd: process.cwd(),
  env: { ...process.env, JOB_BUNNY_DATA_DIR: process.env.JOB_BUNNY_DATA_DIR ?? `${process.env.HOME}/.job-bunny`, JOB_BUNNY_FIXTURE: "1", LOG_LEVEL: "silent" } });
const c = new Client({ name: "handoff-check", version: "1.0.0" });
await c.connect(t);
const { tools } = await c.listTools();
console.log("tools:", tools.length, tools.map(x => x.name).join(", "));
const r = await c.callTool({ name: "list_jobs", arguments: {} });
const txt = r.content?.[0]?.text ?? "";
let n = "?"; try { n = JSON.parse(txt).length; } catch {}
console.log("list_jobs returned", n, "jobs; first 300 chars:\n", txt.slice(0, 300));
await c.close();
