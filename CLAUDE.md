# Claude Code project guidance

## Purpose and current support

Agent Office is a local-first, read-only Babylon.js monitor. Reuse its scene,
panels, normalized state and local transport rather than building another office.

The repository includes a Copilot CLI adapter and a generic version 1 event
sender. **A native Claude Code adapter is not implemented yet.** Running this
project from Claude Code does not automatically connect Claude sessions.

Read [README.md](README.md) for setup, screenshots, supported integrations and
privacy boundaries. For a Claude integration task, follow
[the Claude Code handoff](docs/claude-code-handoff.md).

## Commands

Run commands from this application's root, not from a monitored workspace.
Node.js 22.12+ is required. Use `npm.cmd` instead of `npm` in Windows PowerShell.

```text
npm ci
npm run build
npm test
npm start
```

`npm start` is a long-running local server. Its default URL is
`http://127.0.0.1:4318`; `/api/health` reports `ok: true` and `protocolVersion: 1`.
Keep the process available when the user requests a running office. Do not stop
an unrelated process to resolve a port conflict.

## Reuse these boundaries

| Area | Entry points |
| --- | --- |
| Event contract | `shared/protocol.ts` |
| Delivery | `scripts/bridge-client.mjs`, `scripts/send-event.mjs` |
| Existing adapter pattern | `scripts/hook-lib.mjs`, `scripts/copilot-hook.mjs` |
| Installer safety reference | `scripts/install-hooks.mjs`, `tests/installer.test.ts` |
| State and transport | `server/state.ts`, `server/bridge.ts` |
| Integration regressions | `tests/state.test.ts`, `tests/bridge.test.ts` |
| Existing UI and renderer | `src/App.tsx`, `src/office.ts`, `src/officeCamera.ts` |

## Working rules

- Keep all project documentation, code comments and user-facing application text
  in English.
- Preserve the read-only design: no prompt execution, approvals, permission
  decisions or agent-control endpoints.
- Use supported, documented source hooks/events. Do not scrape transcripts,
  private session databases or desktop internals.
- Whitelist metadata before transport. Do not forward prompts, arguments,
  results, raw errors, credentials, transcripts or full workspace paths.
- Never print or publish `.local/bridge.json`. Do not expose the loopback bridge
  through a tunnel, proxy or LAN binding.
- Use real session/subagent identities with an explicit harness/workspace
  namespace. Do not invent desks, task progress or success from silence.
- Request the user's chosen installation scope and approval before editing
  external Claude settings. Preserve unrelated hooks and managed restrictions.
- Keep demo data explicitly simulated. Fixture tests and screenshots do not prove
  that a live Claude session dispatched hooks.
- For implementation changes, run the focused tests and `npm run build`.
  Documentation-only changes need link/command consistency checks, not a model
  invocation.
