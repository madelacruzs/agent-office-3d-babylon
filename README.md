# Agent Office - Babylon.js

A local-first, **read-only 3D monitor for agent sessions**, built with Babylon.js, React and a small Node.js event bridge. Give each observed agent a desk, inspect its activity, and find sessions that need attention without sending prompts or controlling agents.

**Different projects. Different sessions. Different harnesses. One normalized event contract.**

The office does not read your project files or require a particular language, framework, repository host, model or Git repository. Code, research, writing and automation projects can all be represented. A harness must expose events that an adapter can translate; this is **not automatic compatibility with every agent product**.

## AI-first setup

Give this prompt to Copilot CLI or another coding agent with local terminal access. This delegates installation, not agent control:

```text
Set up https://github.com/madelacruzs/agent-office-3d-babylon locally.

1. Read its README and check Node.js >=22.12, npm and browser/WebGL prerequisites.
2. Clone into a new directory without overwriting existing work. From the
   application root, run npm ci, npm run build and npm test.
   On Windows PowerShell, use npm.cmd.
3. Start npm start as a persistent local process. Verify GET
   http://127.0.0.1:4318/api/health returns ok:true and protocolVersion:1.
   If the port is occupied, report the conflict; do not kill another process.
4. Open the office and confirm the clearly labeled Demo office renders.
   Demo mode and passing tests are not proof of a live agent connection.
5. To monitor my Copilot CLI, ask which hook scope I approve: personal
   (--scope user) or a specific trusted repository (--scope project --project
   <absolute path>). Run the documented hooks:install command only after
   that approval. Preserve existing hooks and respect managed restrictions.
6. Ask me to restart Copilot CLI and submit my own prompt. Confirm real
   observations appear under Live agents before claiming live integration.
   If delivery fails, report it honestly; never substitute demo events.
7. Report the local URL, install location, selected hook scope and exact
   removal command. Do not expose the app to the network, print/share
   .local/bridge.json, commit credentials or launch model work for me.

For another harness, follow the version 1 contract in the README. Do not
install Copilot hooks or claim automatic compatibility for that harness.
```

**Agent entry points:** commands in `package.json`; event schema in [`shared/protocol.ts`](shared/protocol.ts); generic transport in [`scripts/bridge-client.mjs`](scripts/bridge-client.mjs); integration and removal steps below. Run commands from the application root, not from the project being monitored. Installation is local to each user; no hosted service or app-specific Microsoft account is required. Copilot CLI itself still needs its own supported sign-in/access.

### Connect with Claude Code

Claude Code can reuse this office without replacing the renderer or server.
Start with [`CLAUDE.md`](CLAUDE.md) and the
[Claude Code integration handoff](docs/claude-code-handoff.md), which includes a
copy-paste implementation prompt, event mapping plan, privacy rules and acceptance
criteria.

**A native Claude Code adapter is not bundled yet.** The handoff guides its
implementation; it does not connect a session by itself. Existing
`hooks:install` / `hooks:remove` commands are Copilot-only. Using Claude as a model
inside Copilot CLI needs no separate adapter, while standalone Claude Code does.

## Screenshots

These are actual renders of the app in its explicitly labeled **demo mode**, with simulated agents. They do not demonstrate live connections to any harness.

### Office overview

![Babylon.js office overview in labeled demo mode](docs/screenshots/office-overview.png)

### Agent activity and attention

![Agent roster and selected agent details in labeled demo mode](docs/screenshots/agent-details.png)

## Features

- Original low-poly studio: parquet floor, meeting room, lounge, kitchen, plants and paired workstations.
- Natural perspective depth, optional **Isometric** view, continuous **360-degree horizontal rotation**, automatic framing, bounded vertical tilt and zoom, desk focus and reset.
- Live status, last observed tool, attention signals and a bounded activity history.
- Workspace filtering and isolated identities across harnesses, projects, sessions and subagents.
- Built-in GitHub Copilot CLI command-hook adapter, plus a generic event sender and versioned HTTP contract.
- Browser-only demo, reduced-motion support and accessible HTML agent controls.
- Loopback-only service, authenticated ingestion, read-only WebSocket stream, no telemetry or model calls.

## Compatibility: what is actually included

| Source | Integration | Verification / limits |
| --- | --- | --- |
| GitHub Copilot CLI | Included command-hook adapter and installer | Real adapter executable, HTTP and WebSocket tested with documented fixtures. Live model-backed CLI dispatch has not been verified. |
| Custom harness / workflow runner | Version 1 events over local authenticated HTTP; included Node sender | Executable-to-bridge-to-WebSocket integration tested with synthetic observations. Supply your own event mapping. |
| Claude Code | [Implementation handoff](docs/claude-code-handoff.md) and root `CLAUDE.md` | Reuses the generic protocol; native adapter, settings installer and live dispatch verification are not implemented. |
| Other CLI agents, IDEs, SDKs, desktop apps | Adapter extension point | No bundled adapters or automatic discovery claimed. Use only APIs/hooks supported by the source product. |
| Remote/cloud agents | Not connected automatically | No hosted relay, remote authentication or tunnel configuration included. Keep this bridge local. |
| Browser demo | Included, separate from live data | Simulated data only; no agents or models run. |

Any project can have multiple sessions. A session can have subagents when the source provides real identities. The office never invents agent IDs, task completion or pending approvals from silence.

## Quick start

Requires **Node.js 22.12+**, npm and a WebGL-capable browser. Windows is the verified platform; the app and Node scripts are designed to be portable, but macOS/Linux have not been independently validated.

Download or clone the source into your own directory. In PowerShell:

```powershell
git clone https://github.com/madelacruzs/agent-office-3d-babylon.git
Set-Location '.\agent-office-3d-babylon'
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Open **http://127.0.0.1:4318** and choose **Demo office** to explore immediately. Use **Expand office** for the full scene. Left-drag rotates, scroll/pinch zooms, **Focus desk** gives a close-up and **Reset view** clears motion and restores the overview. **Perspective / Isometric** switches projection without resetting your orbit. Perspective is the default: distant objects appear smaller. Isometric keeps equal-sized objects the same scale regardless of depth, so frontal angles look flatter. The room is rectangular, not square; its different side lengths are intentional. Parquet repeats at a consistent world-space scale as room capacity changes.

Use `127.0.0.1`, not `localhost`: exact Host and Origin checks are intentional. `npm.cmd` avoids Windows execution-policy issues with `npm.ps1`; on other systems use `npm`.

Each person should run their **own local installation and bridge configuration**. The app is not a shared, authenticated multi-user server.

### Development

```powershell
npm.cmd run dev
npm.cmd test
npm.cmd run build
```

Development serves the same local endpoint with Vite middleware. Refresh after frontend edits; HMR is deliberately disabled. Restart after backend changes. Tests first compile the server/protocol so executable integration tests use the current schema.

Do not run development and production simultaneously on the same port. To change it, stop the app, edit `port` in `.local\bridge.json` (1024-65535), and restart. Adapters using that config follow the new port.

## Connect GitHub Copilot CLI

Start the office once to create `.local\bridge.json`, then choose a scope:

```powershell
# Personal hooks across CLI projects:
npm.cmd run hooks:install -- --scope user

# OR one trusted Git repository:
npm.cmd run hooks:install -- --scope project --project 'C:\path\to\repo'

# Preview the configuration without installing it:
npm.cmd run hooks:install
```

The installer adds only `copilot-babylon-office.json` to your personal Copilot hooks directory or the repository's hooks directory. It leaves other hooks/settings untouched and refuses a conflicting office file. The default preview is `.local\copilot-office-hooks.json` and is **not active**. The Git requirement applies to this installer's repository scope, not the generic protocol or office.

Restart Copilot CLI, then submit **your own prompt**. `sessionStart` occurs on the first prompt of a new/resumed session, not necessarily when opening the CLI. Existing sessions without the installed hooks do not appear automatically.

Your CLI must support documented `exec`/`args` command hooks, camelCase payloads with `sessionId`, epoch-millisecond timestamps and the selected event names. The standalone CLI inspected during implementation reported `1.0.124-3`; live model-backed dispatch was not tested. This adapter does not use private Copilot desktop APIs.

CLI trust settings, managed policies, disabled hooks and filesystem/network restrictions can prevent delivery. Consult the source CLI diagnostics and official documentation; do not bypass organizational restrictions.

```powershell
npm.cmd run hooks:remove -- --scope user
# Or use the same project scope/path used when installing:
npm.cmd run hooks:remove -- --scope project --project 'C:\path\to\repo'
```

Restart CLI sessions after removal. Stop the office with Ctrl+C. Moving this application directory requires removing the old hooks before moving and reinstalling them from the new location, because command paths are absolute.

## Connect another harness

An adapter translates **actual source events**, strips private payloads, and sends the normalized metadata below. Nothing in the renderer needs to know how the harness runs or what kind of project it works on.

```text
Supported source hooks / SDK events / workflow events
  -> your privacy-whitelisting adapter
  -> version 1 normalized event
  -> authenticated POST on 127.0.0.1
  -> namespaced in-memory state
  -> read-only WebSocket
  -> Babylon.js office + HTML details
```

### Runnable manual example

This deliberately creates a **manual fixture**, not a real harness integration. Start and build the office first, then run from the application directory:

```powershell
$event = @{
  version = 1
  harness = 'manual-example'
  workspaceId = 'research-example'
  sessionId = 'manual-run-1'
  eventId = [Guid]::NewGuid().ToString()
  timestamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  kind = 'sessionStart'
  project = 'Research (manual fixture)'
  agentType = 'Manual example'
}
$event | ConvertTo-Json -Compress | node .\scripts\send-event.mjs

# Only send workStart from a real adapter when the source actually starts work.
```

The sender reads one JSON event from stdin, validates it against the current compiled schema, reads the local token without printing it and emits `{"accepted":true}` or `{"accepted":false}`. A duplicate/older observation is not accepted. Invalid data, offline delivery or HTTP rejection exits nonzero with a payload-free diagnostic.

`npm.cmd run events:send` is also available. To use a different local bridge config:

```powershell
Get-Content -Raw .\event.json | node .\scripts\send-event.mjs --config 'C:\private\bridge.json'
```

For a Node adapter, `sendEvent(event, configPath?)` in [`scripts/bridge-client.mjs`](scripts/bridge-client.mjs) provides the same bounded loopback transport. It does not sanitize raw payloads: the adapter must whitelist first, and the bridge validates again. Observational hooks should handle transport failures according to the source product's documented fail-open behavior; the generic sender intentionally reports failure rather than pretending success.

### Version 1 contract

The source of truth is [`shared/protocol.ts`](shared/protocol.ts). An event is a strict JSON object; extra properties are rejected.

| Required field | Meaning |
| --- | --- |
| `version` | `1`; unsupported versions are rejected |
| `harness` | Stable adapter/source namespace, such as `my-workflow`; not a model name unless that really defines the source |
| `workspaceId` | Stable opaque ID for the project/workspace; unrelated to its display label |
| `sessionId` | Real stable session/run ID supplied by the source |
| `eventId` | UUID for the observation; preserve it on redelivery |
| `timestamp` | Source observation time as integer epoch milliseconds; no more than 60 seconds in the future |
| `kind` | One of the observation kinds below |
| `project` | Safe display label, 1-100 characters; no absolute paths or secrets |

Identifier fields accept 1-160 ASCII letters, digits, `_`, `.`, `:`, `-`. Optional metadata: `agentId`, `parentAgentId`, `agentType` (safe display name/type), `toolName`, and the restricted `notificationType`, `reason`, `errorContext`, `recoverable` fields defined by the schema. `agentId` distinguishes a real subagent from the session's root desk.

**Identity is `(harness, workspaceId, sessionId, agentId-or-root)`.** Reusing `run-1` in another harness or workspace does not merge desks, deduplicate its events or end its children. Give independent installations of the same harness distinct namespaces if they reuse workspace/run IDs. Workspace names can be identical; IDs must not be.

Unversioned events without any namespace remain accepted only for backward compatibility with earlier Copilot adapters, under `copilot-cli` / `legacy`. New integrations must send the complete version 1 envelope. Current Copilot hooks send a workspace fingerprint rather than a full path. Changing an old hook namespace may leave its previous desk until the office is restarted; state is not migrated.

### Observation semantics

| Kind | Interpretation |
| --- | --- |
| `sessionStart` | Idle / session observed, not proof the process remains alive |
| `workStart` | Source explicitly started work |
| `workStop` | Source stopped responding/working; idle, **not task success** |
| `attentionRequired` | Source explicitly signaled input/permission needed |
| `attentionCleared` | Source cleared attention; activity becomes unknown until another observation |
| `preToolUse` / `postToolUse` | Tool requested/completed; not task success |
| `postToolUseFailure` / `errorOccurred` | Explicit failure observation; never forward raw error messages/stacks |
| `sessionEnd` | Session ended; only children in the same namespace/session are closed |
| `subagentStart` / `subagentStop` | Child started / response stopped, only with real IDs |
| `userPromptSubmitted` / `agentStop` | Copilot-compatible aliases for work starting / response ending; no prompt content |
| `notification` | Category-only observation; only permission/input categories signal attention |
| `preCompact` | Context compaction observed; no success/failure inference |

The Copilot adapter treats its `ask_user` tool as attention. Other harnesses must use `attentionRequired`; tool names alone do not prove a question is pending. Unrelated tool completion does not clear an explicit attention signal. A new work start, response stop or explicit clear does. A known Copilot question-tool completion can clear that specific tool request.

If a harness exposes no supported observations, it needs a supported integration mechanism before live monitoring is possible. There is no transcript scraping or arbitrary process inspection fallback.

## Honest limits and privacy

**The protocol does not collect task titles, todos, progress percentages, model/token usage, prompt content, tool arguments/results or proof of task success.** Details say when information is unavailable; decorative screens are not agent output.

Copilot's built-in general-purpose agent does not expose all subagent lifecycle hooks documented for other agents. A start without a real ID is logged on the root, never turned into a guessed desk. No adapter promises complete discovery of nested/background agents without source events.

Silence for over five minutes makes a non-ended desk **unknown**, retaining its last observed state. Silence is never an error or success. Browser disconnection shows an offline/last-known banner and reconnects with bounded backoff. Adapter observations can be late or out of order; timestamps and event IDs prevent older/duplicate observations from reverting the desk.

The included Copilot adapter drops prompts, descriptions, full cwd, tool arguments/results, file/transcript paths and raw errors **before transport**. It retains IDs, timestamp/kind, project folder basename, a workspace path fingerprint, safe tool/type names and restricted categories. Fingerprints are not secret or guaranteed anonymous. Labels and IDs can themselves be sensitive.

**Custom adapters are responsible for equivalent filtering.** Schema validation rejects extra properties, but cannot detect secrets embedded in an allowed label. Never send a complete hook/SDK payload directly.

### Local transport

- IPv4 loopback binding only; no cloud account, external assets/fonts, telemetry or model calls.
- Ingestion requires a random 256-bit bearer token in `.local\bridge.json`, JSON, an event of at most 8 KiB and no browser Origin header.
- Exact Host/Origin checks, no CORS allowance and an exact-origin read-only WebSocket handshake.
- Production serves only `dist`; private dotfiles/configuration are blocked before development middleware too.
- Same-origin UI and local processes can read sanitized snapshots without the ingestion token. This is **not a security boundary against malicious local users/software**.
- POSIX config permissions are restricted; Windows inherits workspace ACLs. Use a private local workspace and never expose the app through a LAN bind, reverse proxy or tunnel.

Never share `.local`, tokens, personal hook configs, logs or project data. Removing only `.local\bridge.json` while stopped creates new credentials on next launch.

The Copilot observational hook emits no stdout/permission decisions and exits 0 even offline, with a fixed stderr warning. Loopback requests time out after 800 ms; the CLI hook timeout is two seconds and source shutdown budgets can still drop observations. There is no durable queue, replay, retry or backfill.

State is **in-memory**: restart clears observations. Limits are 128 desks, 40 observations per desk and a bounded deduplication window. At capacity, an ended desk can be evicted; otherwise ingestion fails explicitly. This is an MVP local monitor, not a durable audit system or hosted multi-tenant service.

## Structure and extension

```text
shared/       Versioned event schema and UI snapshot types
server/       Loopback HTTP/WebSocket bridge and normalized state
scripts/      Copilot adapter/installer, generic sender and license notices
src/          React panels, Babylon.js scene and camera
tests/        State, transport, executable, installer and camera regressions
docs/         README screenshots
```

To add a harness, document its supported event source, map only observed lifecycle/tool/attention events, assign stable namespaces and real IDs, and whitelist metadata. Add fixtures for privacy, ordering, identity isolation and failure behavior. Keep the scene/provider boundary intact; do not add approvals, prompt execution or source-specific control APIs.

`npm.cmd test` covers real local HTTP/WebSocket transport, both actual sender executables, privacy/schema/auth/Origin boundaries, source isolation, attention, bounded state, installer safety and 360-degree camera framing. These are fixture-driven tests, **not proof that an external product dispatched live events**. `npm.cmd run build` type-checks frontend/backend and regenerates dependency notices.

## License and reuse

The original project code, documentation and procedural scene are available under the **[MIT License](LICENSE)**. You may use, modify, fork, redistribute and use it commercially, preserving the copyright/license notice. MIT does not require publishing your modifications and provides no warranty.

Dependencies retain their licenses: Babylon.js is Apache-2.0; React, React DOM, Scheduler, ws and Zod use MIT. See [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt). Builds include these notices and the project license alongside the frontend. Development dependencies also retain their own licenses.

This is an independent community project, not an official GitHub, Microsoft or Babylon.js product; those names do not imply endorsement or grant trademark rights.

To share the source, publish a clean Git repository or source archive with the README, screenshots, license, dependency notices and lockfile. `.gitignore` excludes local state, credentials/config, dependencies and build output. The package also uses a source-file allowlist; `private: true` prevents accidental npm publication, **not open-source reuse**. No GitHub repository or npm package is created by the setup scripts.

Contributions should preserve privacy, honest observed-state semantics and the source-neutral contract. Include directly relevant tests, retain upstream license notices and do not submit private project/session data.

## Sources and inspiration

- [Official Copilot CLI hooks setup](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/use-hooks)
- [Official hook configuration, payloads and limits](https://docs.github.com/en/copilot/reference/hooks-reference)
- [Official hooks overview](https://docs.github.com/en/copilot/concepts/customizations/hooks)
- [Agent Office 3D](https://github.com/vitormenoli/agent-office-3d): conceptual adapter/state/bridge separation and cozy office inspiration.
- [Hermes Virtual Office](https://github.com/JuniorXcoder/hermes-virtual-office): virtual-office monitoring inspiration.

Implementation, scene assets and screenshots here are original. No Claude/Hermes adapters, agent-control APIs or Three.js code from those projects are reused.
