# Claude Code integration handoff

## Status and objective

**This is an implementation handoff, not an installed Claude integration.**
The office, generic event protocol and sender already exist. A native Claude Code
adapter, its settings installer/remover and live-session verification remain to
be implemented.

The goal is to let Claude Code reuse the existing office for read-only monitoring.
This does not transfer conversation context, tasks, approvals or control between
Copilot and Claude. Claude used as the model inside Copilot CLI already uses the
Copilot adapter; standalone Claude Code needs its own event translation.

## Copy-paste handoff prompt

Give this to a Claude Code agent with local terminal access:

```text
Reuse https://github.com/madelacruzs/agent-office-3d-babylon.
Read CLAUDE.md and docs/claude-code-handoff.md before editing.

Implement a focused Claude Code monitoring adapter using the current official
Claude Code hooks documentation. Keep the existing Babylon.js scene, React UI,
loopback bridge, normalized state and version 1 contract.

Translate documented source observations into sanitized version 1 events with
harness="claude-code", stable workspace IDs and real session/subagent IDs.
Reuse scripts/bridge-client.mjs for bounded local delivery. Do not forward raw
hook JSON, prompts, tool inputs/results, transcripts, error text or credentials.
Do not install the Copilot hook configuration into Claude.

Add a Claude-specific settings installer/remover that preserves existing
settings and unrelated hooks, supports preview without activation, and requires
my approval and chosen scope before installation. It must not bypass managed
policies or change agent permissions.

Add focused adapter, privacy, configuration-preservation and real local
HTTP/WebSocket integration tests. Run npm test and npm run build; use npm.cmd
on Windows PowerShell. Update the README with actual supported events,
installation, removal and remaining limitations.

Do not launch model work for me. Give me the steps to exercise the installed
hooks in a real Claude session. Report fixture-driven verification separately
from actual live observations. Never present the demo as a live connection.
```

## Start with the existing application

Follow the [quick start](../README.md#quick-start). Check `/api/health`, then use
**Demo office** only to verify rendering. The real integration feeds **Live agents**.
The office runs on the user's own machine; `127.0.0.1` does not refer to a public
hosted demo or connect to a remote/cloud Claude environment.

Read these files before implementing:

| File | Reuse / responsibility |
| --- | --- |
| [`shared/protocol.ts`](../shared/protocol.ts) | Strict schema, field limits and snapshot types |
| [`scripts/bridge-client.mjs`](../scripts/bridge-client.mjs) | `sendEvent(event, configPath?)`, default private config and bounded HTTP delivery |
| [`scripts/send-event.mjs`](../scripts/send-event.mjs) | Generic CLI sender and local schema validation |
| [`scripts/hook-lib.mjs`](../scripts/hook-lib.mjs) | Copilot-only whitelist example; not a Claude parser |
| [`scripts/copilot-hook.mjs`](../scripts/copilot-hook.mjs) | Observational hook error handling; do not copy source-specific assumptions blindly |
| [`scripts/install-hooks.mjs`](../scripts/install-hooks.mjs) | Preservation/conflict-handling reference; its configuration format is Copilot-specific |
| [`server/state.ts`](../server/state.ts) | Existing observed-state semantics and source isolation |
| [`tests/bridge.test.ts`](../tests/bridge.test.ts) | Actual executable-to-HTTP-to-WebSocket test pattern |
| [`tests/state.test.ts`](../tests/state.test.ts) | Namespace, ordering and attention regression patterns |

The transport helper does **not** sanitize input. A Claude-specific adapter must
construct a whitelist event before calling it. The bridge validates the schema
again, but cannot detect secrets embedded in an allowed display label.

## Translate observations, not entire payloads

Verify schemas, configuration locations and exit/output semantics against the
[official Claude Code hooks reference](https://code.claude.com/docs/en/hooks)
and [hooks guide](https://code.claude.com/docs/en/hooks-guide).
Do not assume Copilot's camelCase fields, timestamp or installer format apply.

Use the following as a mapping plan, not a claim that the adapter already exists:

| Claude Code source event | Existing office kind | Constraint |
| --- | --- | --- |
| `SessionStart` | `sessionStart` | Preserve real session identity; not ongoing process-liveness proof |
| `UserPromptSubmit` | `workStart` | Discard prompt content |
| `PreToolUse` | `preToolUse` | Retain only a safe tool name and identifiers |
| `PostToolUse` | `postToolUse` | Discard inputs/results; not task success or a blanket attention clear |
| `PostToolUseFailure` | `postToolUseFailure` | Discard raw error text |
| `PermissionRequest` | `attentionRequired` | Observe only; emit no permission decision |
| `Stop` | `workStop` | Response ended, not proof of completed work |
| `SubagentStart` / `SubagentStop` | `subagentStart` / `subagentStop` | Separate desks require actual source subagent IDs |
| `SessionEnd` | `sessionEnd` | Translate only documented, equivalent reason values; omit unsupported reasons |

Only map notification categories or input-resolution events after checking their
documented meaning. Unknown notifications must not become guessed permissions,
successes or failures. Emit `attentionCleared` only for an observed resolution,
not because an unrelated parallel tool completed. That event intentionally leaves
activity unknown until another observation supplies it.

For every emitted event:

- Set `version: 1`, `harness: "claude-code"` and a stable opaque `workspaceId`.
  Use the project label only for display. Identical folder names must not collide.
- Translate the actual source session ID and, when available, subagent and parent
  IDs. Do not substitute display names for identity. Respect the schema's
  identifier limits; document any deterministic, collision-resistant translation.
- Supply a UUID `eventId` and an integer epoch-millisecond observation timestamp.
  If the source does not supply a usable timestamp, record local hook receipt time
  and document that limitation rather than inventing a source timestamp.
- Allow only the fields accepted by the current schema. Keep missing information
  unavailable instead of scraping private data or extending the UI unnecessarily.

The existing office supports code and non-code workspace labels without Git.
Any limitations of a proposed Claude settings scope belong in its adapter docs,
not in the renderer.

## Installation and safety requirements

Read the installed Claude version's supported settings format before writing an
installer. Do not copy Copilot's `hooks:install` output into Claude settings.
The existing `hooks:install` and `hooks:remove` commands are **Copilot-only**.

Preview configuration without activation. Ask for the intended user/project scope
and explicit approval before editing external settings. Preserve unrelated JSON
fields/hooks, refuse conflicting entries, and remove only entries owned by this
adapter. Report invalid settings instead of overwriting them.

Keep hooks observational: no stdout decisions/context injection, no permission
changes, bounded input/network handling and payload-free diagnostics. Verify
Claude's documented exit/timeout behavior so an unavailable office does not block
agent work. Do not use prompt/agent hooks that invoke a model for monitoring.

## Acceptance and handoff back to the user

Before calling an adapter implemented:

1. Add fixtures based on documented Claude payloads. Test normal lifecycle,
   failures, attention, unknown/missing fields and real subagent identity.
2. Verify private fields are stripped before transport, diagnostics contain no
   payloads or credentials, and offline monitoring does not deny agent work.
3. Exercise the actual adapter executable through authenticated local HTTP and
   the real WebSocket stream. Test that overlapping Copilot/Claude session IDs
   stay isolated and ending one source session cannot close another's desks.
4. Test installer preview, malformed/conflicting settings, unrelated-hook
   preservation and removal. Do not modify personal settings during tests.
5. Run `npm test` and `npm run build`. Preserve the existing Copilot integration,
   generic sender, privacy boundaries and 3D controls.

Then give the user exact setup/removal commands and ask them to exercise their own
Claude session. Identify whether live dispatch was actually observed, which
Claude version/platform was exercised and any unsupported lifecycle cases.
Passing fixtures, rendering a demo or seeing `ok: true` is not live verification.

Until that implementation and verification exist, describe Claude Code as an
**adapter extension path**, not a supported bundled integration.
