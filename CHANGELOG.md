# Changelog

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
