# Architecture and protocol boundaries

[Phase 9](PHASE_9_REPORT.md) adds workspace-bound provider accounts, capability discovery and grants, task checkpoints and a second, separately authorized MCP listener. The local Studio interface owns all configuration, pairing and approvals alongside the CLI. The remote listener can submit only bounded text work to a limited set of local agents. Both paths use Core and Flow. No provider runs at startup.

Phase 8 adds a [policy engine](PROVIDER_COMPLIANCE.md), [integration catalogue](matrix.md) and [adapter SDK](sdk.md). The CLI and [Studio](studio.md) support [workflows](flow.md) across [native agents](native.md), [additional providers](providers.md) and an offline mock. See [native execution](native.md) for process, session and evidence boundaries. See [feasibility](feasibility.md), [decisions](decisions.md), [roadmap](roadmap.md) and [trust boundaries](../SECURITY.md).

```text
CLI   or   Studio (authenticated loopback requests)
 | validated commands, route policy and abort signals
 v
Core  ---> Registry and task store (local SQLite)
 |         - agent identity and immutable execution snapshot
 |         - state change + matching event in one transaction
 v
Core  ---> Scoped memory reader ---> approved Markdown and separate revision ledger
 |
Adapter contract ----> mock
                 +---> Codex App Server or Claude Code stream-json
                 +---> ACP (native presets or explicitly pinned local binaries)
                 +---> Chat Completions (stateless or managed with scoped tools)
```

The engine decides what may run, what state it is in and what evidence was recorded. A future AI orchestrator can propose work subject to that engine's policy. A role confers no authority. The CLI supplies the adapter allowlist. Core binds reviewed manifests via the SDK. Configuration cannot import modules. The official ACP catalogue only supplies public discovery metadata. Missing policy, auth or mode declarations block external calls. The optional managed loop keeps transcripts in a bounded process cache. It does not impersonate native clients.

## Identity and negotiation

A registration has a generated UUID, unique case-insensitive ASCII name, adapter key, provider key, exact model ID and optional effort. Registering the same adapter under different names creates distinct identities. A run binds to one identity. Permanent handles and UUIDs remain stable. Edits increment a revision, invalidate resume and retry bindings and reject stale writes. Retirement preserves records. New Codex identities bind the declared billing method. A task records the selected model, effort, revision, workspace and optional usage. This is not a complete historical copy of instructions, grants or external configuration.

[Adapter contract](adapters.md) describes discovery, cancellation and errors. Validate shape and negotiate exact membership on registration and again before dispatch. Keep these evidence levels separate.

| Field | Meaning |
| --- | --- |
| requested | Original explicit model and optional effort |
| configured | Selection actually passed to the adapter, null before dispatch |
| reported | Metadata returned by the adapter, null if absent |
| verified | Reserved for independent evidence, currently null |

A conflicting report fails execution. A missing report remains unknown. Never infer an upstream model from an executable name, reassign an unavailable selection or impose a hidden generation budget.

## Lifecycle and event schema v1

```text
queued  -> running | cancelled | failed | interrupted
running -> succeeded | cancelled | failed | interrupted
```

Create a task and queued event before rechecking capabilities. A running transition binds the negotiated selection. Success means the adapter returned normally with an accepted response. It proves neither correctness of the work nor a model's identity. Cancellation is cooperative. Failure records a stable code. A native process exit without completion fails the task. If the CLI itself exits abruptly, running or queued state remains visible. Explicit recovery checks for a dead local owner PID before marking interrupted. Never replay side effects automatically. Terminal states have no exits. Explicit workflow retries link to the previous run and reuse completed steps.

Each task event is a persisted structured log record. The JSON shape below illustrates a transition, with IDs shortened for readability.

```json
{"version":1,"seq":2,"at":"2026-12-14T10:00:00.000Z","taskId":"…","agentId":"…","state":"running","error":null}
```

Sequence is globally increasing in one database. Use sequence for ordering, UTC time for display. The previous event for the task identifies the source state. A guarded update and insert commit together. Missing tasks and invalid transitions fail closed. Version the database independently from the event format. No prompts, provider streams or exception text enter events.

## Protocols and planned extensions

* Codex uses native app-server over local stdio. Validate the subset of frames used against versioned schemas. Initialize before listing models or starting a thread, bind a turn to a thread, map deltas and completion separately, decline approval requests and interrupt on cancellation. Capture the native thread identifier for explicit resume. Fail if the process exits without terminal evidence.
* ACP is an agent connection. Negotiate protocol and client capabilities on initialize. Create or load a session only when supported, inspect config options, prompt, route updates and permission requests by session, and cancel explicitly. Deny unsupported permission requests. Never promise resume or effort based on protocol name.
* [Shared AI Brain](brain.md) supplies a scoped reader to Core and a separate stdio MCP server. The MCP client can search and read. The trusted CLI and authenticated Studio editor offer edits with an interactive approval tied to the vault, exact bytes, scope and prior state. An MCP caller cannot self-authorize.
* [Flow](flow.md) validates the dependency graph before dispatch. Step roles and participants come from the user. The scheduler runs independent steps in bounded batches and enforces depth, time and consultation limits. Advisor and worker turns alternate in one slot. Each session resumes using a successful task from the same workspace, workflow, step and agent. The engine assigns sender and recipient IDs, a workflow sequence and correlation IDs. It stores final messages and reports in a separate workflows table.
* Operational tasks and personal memory have separate stores. Native filesystem confinement is required before granting workers write access.

## TALOS control paths

- **Identity and discovery.** The adapter plus provider and authorization mode select the policy. A workspace account UUID selects a launcher key slot or an existing native identity. A named agent pins that account, model and optional effort. A workflow step adds a role and optional required capability IDs. Runtime discovery and explicit grants filter candidates before dispatch. The adapter still enforces model settings.
- **Continuity.** The workspace hash keys project settings and the timeline. Core retrieves the approved handover on a fresh task, then records the observed outcome and writes a private revision through the vault. Pending records can be reconciled. Personal changes require the original preview and an affirmative response. The note index is local to the open vault.
- **Remote.** Studio enables the MCP listener and grants scopes. Streamable HTTP requests reach a new SDK transport per POST. Local bearer proofs or server-validated OAuth claims identify the pairing. Jobs use the existing task and workflow APIs and survive a client disconnect while the service runs. Their IDs and reports are stored in SQLite. A new pairing has no access to old jobs. Native stdio memory remains independently read-only.
- **Packaging.** Setup writes a source-keyed Studio bundle. Browser assets are local. ACP and HTTP MCP dependencies load when needed. See [ADR 007](decisions.md#adr-007--talos-local-control-and-delegated-access).
