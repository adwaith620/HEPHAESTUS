# Architecture and protocol boundaries

Updated through Phase 6. The CLI and [Studio](studio.md) support [workflows](flow.md) across [native agents](native.md), [additional providers](providers.md) and an offline mock. See [native execution](native.md) for process, session and evidence boundaries. See [feasibility](feasibility.md), [decisions](decisions.md), [roadmap](roadmap.md) and [trust boundaries](../SECURITY.md).

```text
CLI   or   Studio (authenticated loopback requests)
 | validated commands and abort signals
 v
Core  ---> Registry and task store (local SQLite)
 |         - agent identity and immutable execution snapshot
 |         - state change + matching event in one transaction
 v
Core  ---> Scoped memory reader ---> approved Markdown and separate revision ledger
 |
Adapter contract ----> mock
                 +---> Codex App Server or Claude Code stream-json
                 +---> ACP (Antigravity, Hermes, named local executables)
                 +---> OpenAI-compatible Chat Completions (including FreeLLMAPI)
```

The engine decides what may run, what state it is in and what evidence was recorded. A future AI orchestrator can propose work subject to that engine's policy. A role confers no authority. The CLI supplies the adapter allowlist. Core never imports provider code or loads modules named by a configuration file.

## Identity and negotiation

A registration has a generated UUID, unique case-insensitive ASCII name, adapter key, provider key, exact model ID and optional effort. Registering the same adapter under different names creates distinct identities. A run binds to one identity. The registry keeps registrations immutable. Future revisions must snapshot instructions, role, sandbox and workspace, session, limits and memory grants per run.

[Adapter contract](adapters.md) describes discovery, cancellation and errors. Validate shape and negotiate exact membership on registration and again before dispatch. Keep these evidence levels separate.

| Field | Meaning |
| --- | --- |
| requested | Original explicit model and optional effort |
| configured | Selection actually passed to the adapter, null before dispatch |
| reported | Metadata returned by the adapter, null if absent |
| verified | Reserved for independent evidence, always null through Phase 6 |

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
