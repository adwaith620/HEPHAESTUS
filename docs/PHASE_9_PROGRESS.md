# TALOS Phase 9 checkpoint

22 December 2026 · Windows x64 · Node 26.4.0 · clean base 8bd9c8f · sequential implementation. The original local-only scope was later expanded to include a commit, push and GitHub CI. Publication, deployment, repository rename and account changes were outside that implementation pass. The project now lives at [adwaith620/TALOS](https://github.com/adwaith620/TALOS).

## Preliminary audit · 9A next

Reviewed tracked inventory, Phase 8 record, architecture and ADRs, route and SDK checks, native process isolation, ACP and MCP, Core, Flow, Studio, memory and recovery. No desktop shell. Reuse loopback Studio, versioned SQLite, existing strict provider authorizations, vault review transactions and the SDK. Missing profile binding, project handover, remote permissions and persistence. Risks include secret crossover, ambient accounts, stale scope and accidental overwrite. Baseline typecheck and 142 tests passed plus Edge. Disposable Edge runs gave 1050 / 926 / 1048 ms to workflow nodes, about 839 kB and 143 MB RSS. See final report for method.

## 9A completed · 9B next

Scoped package, bin aliases, Studio, CLI, MCP, native identities, settings, tests and release tooling updated. Migration v1 uses deterministic lookup, no moves. Restored genuine rc.1 snapshots created by both readers in disposable homes. Verified identity, settings, events, workflow and two revisions with original bytes unchanged. 142 tests, Edge and metadata checks passed. Remaining historical links and screenshot refresh tracked for 9H. See [migration](TALOS.md).

## 9B completed with limits · 9C next

Added src/profiles.ts, Studio Settings, workspace binding, agent account IDs, AsyncLocalStorage secret slots and Codex account/read identity checks. No token extraction, login changes or rotation. See TALOS.md for single-installation limits and sources. Typecheck, 8 profile/policy tests and Edge passed. No live evidence for multiple proprietary identities.

## 9C completed with limits · 9D next

Added inventory.ts, refresh, operator annotations, routing grants, CLI, Studio and Flow preflight. 62 tests including policy boundaries, native and Flow fixtures passed with typecheck. Live Codex reported identity, plan, nine models, 189 skill entries and 90 app entries, partial first page. No app calls or claims of universal discovery. Research and limits in TALOS.md.

## 9D implemented with limits · 9E next

projects.ts plus Core dispatch, personal CLI, ledger provenance, incremental token cache, Settings timeline and import. 47 existing tests, 5 Phase 9 checks, 3 CLI checks and typecheck passed. First Edge run found nested import label stealing Markdown focus. Separated labels, Edge passed. Context compaction outside observable sessions, external account history and semantic retrieval unavailable. Reports remain unverified.

## 9E local implementation · 9F next

remote.ts, oauth.ts, Studio pairing, scope controls, approval review and remote.test.ts. Fixed SDK overload. 8 transport/Studio tests and typecheck passed. Verified genuine SDK 1.32.3 in a separate ignored installation against 12 tools with local llama.cpp Qwen inference. Tested reconnect, follow-up, different agent handover, exact code, reports, simulated local approval on synthetic notes, rejection and revocation. Stopped listener. Initial detached server launch blocked, used supervised foreground test with constrained child lifetime. External HTTPS, OAuth issuer, client account eligibility, tunnel and hosted verification pending. No deployment.

## 9F portable implementation · 9G next

Added desktop.ts, TALOS.cmd, talos wrapper, setup.tsx, Settings, controller and persistent vault lookup. Fixed server payload narrowing after compiler error. 25 tests, typecheck, Edge setup skip and reload passed. Windows isolated background launch, status and stop succeeded. No native tray or installers. Next measure and optimize assets.

## 9G completed · 9H next

Bundle during setup, invalidate on source updates, split roles from Zod, gzip responses, pause hidden polling. Before median 1475 ms, after 1029 ms. 855 to 164 kB. Typecheck, benchmarks and Edge passed. Cold launch includes existing browser. Warm target not guaranteed. See tools/startup.mjs. Next run final audit and live checks.

## 9H audit in progress · final repeat next

Native fresh and resumed turns and two memory revisions passed on Codex and Antigravity. Codex advisor and review with Qwen worker passed all five message types. npm audit and signature checks passed. Tightened dispatch binding, session credential changes, mixed-team context, project read isolation, restore destinations, expiring grants and per-revision remote note access. Added Studio memory commands, draft export, required capabilities, project fields and pairing controls. Edge first caught the Connection label mismatch, then a transient workspace lock on uncached bundle shutdown. Corrected both, retested including the Settings workflow. Expanded MCP suite now needs the last live repeat. See forthcoming report for outstanding items.

## 9H local verification finished · hosted acceptance pending

Final code passed typechecking and 152 deterministic tests on Windows Node 24.24.0 and 26.4.0, plus 76 overlapping contract tests on 26. Edge passed on both. Clean setup, CLI help, both snapshot generations, release metadata and npm audit passed. Confirmed named Codex dispatch, official MCP client with 17 tools and local inference, scoped project-note reads, handover, cancellation controls, simulated issuer, proposals and revocation. Antigravity passed another fresh and resumed sequence after lazy loading ACP. Final UI runs were 1168 / 867 / 891 ms, about 167 kB and 139 MB service RSS. See [report](PHASE_9_REPORT.md) and [inventory](PHASE_9_INVENTORY.md).

Next acceptance work requires an eligible external MCP client, authorized HTTPS or tunnel, and a real issuer. Also outstanding are multiple native identities, OS packaging and other platform tests. No production account settings or user vaults were changed.

## Follow-up · local integration and GitHub CI

The follow-up authorizes a commit and push to main for the same repository. Live checks are limited to local integrations and GitHub CI. The local HTTPS test exercised discovery, PKCE, synthetic user isolation, MCP calls, Qwen inference and revocation. Static local pairing passed separately. Added crash recovery with a durable per-task brief, including a child-process exit in a separate step directory. Initial restore test correctly rejected an active queue. Retested with an interrupted task and verified restore clears pending writes. Added opt-in desktop shortcut generation and Windows tray controls without changing startup settings.

Windows Node 26.4.0 and a clean Node 24.24.0 install passed typecheck, 154 tests, Edge and release metadata. The 76 overlapping contract tests passed on Node 26. Both upgrade fixtures preserved original data. See [CI by commit](https://github.com/adwaith620/TALOS/actions/workflows/ci.yml) for the six platform and runtime combinations. Hosted clients and real second-provider identities remain unverified.

## TALOS 0.9.0 stable source preparation

The [published candidate](https://github.com/adwaith620/TALOS/releases/tag/v0.9.0-rc.1) remains unchanged. The [qualification record](release.md#talos-090) describes the migration rehearsal, local integration tests, permissions changes and verification limits. Re-check the exact main commit in GitHub Actions before a separate release decision.
