/**
 * Entry point for MCP over stdio — add to Claude Desktop / Claude Code config:
 *   { "mcpServers": { "job-bunny": { "command": "npm", "args": ["run", "mcp", "--silent"], "cwd": "<repo>" } } }
 * Shares the same SQLite database as the desktop app.
 * stdout is the MCP channel, so logging is silenced here.
 */
process.env.LOG_LEVEL = "silent";

const { StdioServerTransport } = await import("@modelcontextprotocol/sdk/server/stdio.js");
const { config } = await import("../config.js");
const { openDb } = await import("../db/index.js");
const { Repo } = await import("../db/repo.js");
const { createLLM } = await import("../ai/client.js");
const { createMcpServer } = await import("./server.js");

const repo = new Repo(openDb(config.dbPath));
const server = createMcpServer(repo, createLLM());
await server.connect(new StdioServerTransport());
