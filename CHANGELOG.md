# Changelog

## 0.9.0 · TALOS stable source preparation

- Add the standalone Windows x64 installer build, offline installation test and release uploads. Update repository links and provenance for adwaith620/TALOS.
- Bind project handover, workflow retries and MCP access to the saved project settings. Saving settings in Studio stops remote work and requires fresh pairing.
- Prevent late discovery responses from undoing a local clear. Restore profile bindings without their cached capabilities or routing approvals.
- Check saved vault selection before CLI discovery and prevent remote access when the tracked and selected vaults differ.
- Limit recent checkpoint reads in SQLite and filter by paired agents before applying the limit.
- Exercise migration from the published candidate, background process shutdown, concurrent synthetic providers and a local MCP workflow across reconnects.

## 0.9.0-rc.1 · TALOS development preview

- Rename Hephaestus to TALOS with compatible state and vault detection. See [Phase 9](docs/TALOS.md).
- Add workspace account bindings, explicit capability grants and workflow requirements.
- Add tracked project checkpoints and handover, memory command previews and file imports.
- Add an optional scoped MCP listener, client revocation, approval requests and OAuth resource checks.
- Add setup, desktop shortcuts, an optional Windows tray controller and cached Studio assets.
- Recover tracked tasks across isolated workflow directories. Drop pending writes on restore or opt-out.

## 0.8.0 · Local source release preparation

- Include the Phase 8 features and provider restrictions listed under rc.1. Check the [qualified configurations and upgrade steps](docs/release.md) before use.
- Use the repository-qualified build identity. Use a dedicated directory for new installations and detect existing state without moving it. Reject ambiguous defaults and incompatible core or memory tables before migration or backup.
- Require OpenCode to confirm plan mode on the isolated llama.cpp route and refuse mode changes during inference.
- Record the repository in the dependency inventory. Verify downloads in a separate directory and reject oversized or linked inputs. Preserve the published rc.1 artifacts.

## 0.8.0-rc.1 · Phase 8

- Require reviewed account and mode declarations for external discovery and execution. Suspend unresolved gateway profiles and Antigravity delegation. Read the [migration notes](docs/PHASE_8_REPORT.md) first.
- Add the metadata-only ACP registry, pinned native presets, managed Chat Completions sessions, optional scoped tools and usage reporting.
- Verify OpenCode ACP, a custom loopback API and a dedicated llama.cpp profile with a locally hosted Qwen model and live Codex consultation.
- Add Studio catalogue search, confirmed connection testing and agent lifecycle management. Retain existing handles, histories and memory approvals.
- Introduce the [v1 adapter SDK](docs/sdk.md) and deterministic contract suite. See the [evidence matrix](docs/matrix.md) before using an integration.

## 0.7.0-rc.2 · Stable release preparation

* Withhold FreeLLMAPI text until the selected model is reported. Reject mismatches immediately.
* Check historical revisions and revision continuity during backup and restore. An unreadable earlier revision now stops recovery even when the current Markdown is intact.
* Support stable source version numbers and verify packaged source against Git before extracting it. CI exercises Chrome and clean archive installation on each platform.
* No database schema change. Read the [upgrade and qualification guide](docs/release.md) before installing.

## 0.7.0-rc.1 · Phase 7

Source candidate for local evaluation. See [release gates and operator instructions](docs/release.md).

* Added a locked installer, local diagnostics, offline backups, verified restore to a new home, dependency inventory, candidate checksums and a clean extraction rehearsal.
* Limited Studio task metadata, strengthened credential checks and rejected linked state files. An older note caught by a new credential rule stays in local history. Edit it to remove the flagged content before agents can retrieve it.
* Negotiated ACP settings in the session used for execution and reduced repeated Studio history reads. Added [repeatable performance tests](docs/performance.md).
* Retained core schema 2 and ledger schema 1. Core schema 1 migrates on open. Back up offline before upgrading.

## Earlier development milestones

Phases 0–2 introduced the design, local task engine, Codex and Antigravity. Phases 3–5 added explicit Markdown memory, multi-agent workflows, Claude Code, Hermes, ACP and compatible HTTP providers. Phase 6 introduced the local Studio interface. See the [delivery history](docs/roadmap.md).
