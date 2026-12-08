# Claude Duet integration: what is actually supported

Checked on 2026-11-04 against Anthropic's public materials. Re-check before relying on any of this, since a preview product changes quickly.

## Summary

Job Bunny does **not** talk to Claude Duet directly, and does not claim to. No public way to send Duet a message or a task from outside the app was found. Bunny works on his own through the Anthropic API, and exposes his tools over MCP for Claude clients that can use them.

## Findings

| Question | Finding |
|---|---|
| Is there developer documentation for Duet? | None found. Only launch and help-center material. |
| Is there an authenticated API for messaging Duet or giving it tasks? | **None found.** |
| Can Duet use custom MCP connectors? | Duet is described as using the apps connected to your Claude account, so an account-level custom connector is the plausible route. **Not verified here**: this build had no Duet access. |
| Can Duet reach an MCP server on your laptop? | Not a local stdio server. Duet runs in Anthropic's cloud, so the server would need to be reachable over HTTPS. |
| Can Bunny read Duet's conversation history? | No, and it does not try. |

## What Job Bunny does

- **Primary path, tested in mock mode:** Bunny calls the Anthropic API himself. No Duet dependency.
- **MCP adapter, tested over stdio:** `npm run mcp` exposes ten tools. Works with Claude Desktop and Claude Code.
- **Duet path, optional and untested:** expose the MCP server over HTTPS (Streamable HTTP transport, behind a tunnel, with a bearer token) and add it to your Claude account as a custom connector. This is deliberately not shipped enabled, because it puts your job data on a public URL and that should be your decision.
- **"Ask Duet to review my job search"** gets an honest answer in chat: Bunny says he can't message Duet and points to the MCP route.

## Not claimed

- Two-way Duet and Bunny messaging.
- Any Duet API endpoint. None is used or invented.
