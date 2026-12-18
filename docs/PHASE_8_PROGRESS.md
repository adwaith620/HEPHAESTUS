# Phase 8 checkpoint

**19 December 2026 · v0.8.0 preparation.** The [Windows qualification record](release.md#windows-qualification) covers the rc.1 upgrade, native and local inference tests, three consultations, Studio, offline checks and dependency review. The user authorized pushing the preparation changes. The published candidate stays intact. Check the exact push in Actions before tagging or distributing a stable build.

**18 December 2026 · Follow-up verification completed.** The three live workflow blockers below are resolved on Windows. See the [report](PHASE_8_REPORT.md) for 25 added files and 48 modifications. Earlier entries preserve the initial constraints and findings.

Base 55b5240 · 17 December 2026 · Local changes only. No AGENTS.md in the checkout. No initial worktree changes. The Phase 8 attachment governs execution, with no commit, push, deployment or publication.

## Preliminary audit

Reviewed the source inventory, ADRs, protocol bridges, pinned dependencies, storage and recovery, Studio, memory, Flow and tests. Node 26.4 on Windows passed 98 tests, type checking and the Edge mock journey before editing. Core already negotiates settings, Flow bounds concurrency and consultation, the vault requires explicit changes, and Studio uses authenticated loopback POST. Reuse these. Gaps include static UI profiles, no policy checks, unpinned generic commands, unchecked upstream routing, missing catalogues and incomplete process cleanup. Existing live records describe prior versions only.

Current work starts with 8A. Next steps are ACP, native expansion, managed inference, Studio, SDK and the final audit. The project brief requires independent compliance and maturity ratings. Never turn successful authentication into authorization.

## 8A implemented · 8B next

src/policy.ts, Core, contract, CLI, Flow, MCP, Codex and benchmark gates, test/policy and isolated protocol fixtures. See PROVIDER_COMPLIANCE.md for the dated sources, conditions and unresolved gateway routes. Type check and 56 focused tests passed. Fixtures run through the synthetic adapter slot and use no real accounts. Actual upstream identity and operator use remain trust assumptions.

## 8B implemented · 8C next

src/registry.ts, CLI, contract, native ACP, identity, process and generic profile, test/registry and docs/ecosystem.md. Type check and 44 tests passed. Official registry v1.0.0 returned and cached 46 agents. No installations. SDK negotiation, config and session metadata, permission denial, cancellation and hash checks tested. OS isolation and identity trust remain operator duties. Arbitrary MCP attachment and arbitrary config writes intentionally excluded.

## 8C implemented with restrictions · 8D next

Added native/catalogue.ts, policy and CLI presets, native fixtures and docs/matrix.md. P0 requires upstream review independently. 57 tests and type check passed. Live Windows native tests passed fresh and resumed Codex and Antigravity with exact model, effort and streamed random code. No delegation via Antigravity. VS Code Copilot shim is excluded, Kiro absent, no verified local weights, managed keys or additional authorized profile. P1/P2 remain investigation only. FreeLLMAPI tests from prior phases are not current evidence.

## 8D implemented for Chat Completions · 8E next

providers/managed.ts, shared HTTP parser, Core, CLI, lifecycle and flow turn metadata, contract and test/managed. Policy, URLs, provider research and unsupported protocols in matrix and ecosystem docs. First use of the tool fixture lacked first-round usage. Corrected fixture, retained unknown for incomplete usage. Rerun 37/37 passed including managed consultation. No recognized local listener or approved custom inference service available. Live local and custom workflows pending. Tool mode restricted to two safe functions. No external MCP plugin loading.

## 8E implemented · 8F next

Studio catalogue, agents, workflow defaults, status, usage, server and actions. Updated registration and lifecycle contracts, store, flow retry binding, memory grants and scoped dispatch. No SQL migration. 35 tests passed. Type checking caught a memory selector type, then Edge exposed an inaccessible category label. Fixed both. Edge passed catalogue filtering, policy, edit, duplicate, retirement, chat, memory and workflow replay. See docs/studio.md. Secrets, endpoint and executable trust stay in the launcher.

## 8F SDK implemented · final audit underway

Added sdk.ts and sdk-testing.ts, descriptor schema, binding and optional community ACP descriptor with independent pins. Updated Core/CLI and catalogue descriptors, fixture and normalized tool event tests. 67 contract tests passed. SDK documentation in docs/sdk.md. Headless desktop and mobile review found no horizontal overflow. Next check the entire diff, unsupported combinations, stale docs, recovery and performance. No plugins installed.

## Final audit · first correction pass

Removed the production mock shortcut. Test-only peer mapping now lives under test/fixtures. Restricted legacy stateless profiles to three exact hosts. Added a 64 MiB native pipe limit, cache link revalidation, billing-method binding on new Codex identities, workflow workspace preflight, optional confirmed in-memory Studio connection tests and stale conversation invalidation. ACP closes advertised discovery sessions and supports a narrowly scoped text MCP utility and safe mode selection for local peers. Updated live test selectors. Found and corrected a similarly named gateway citation. Full runs passed 127, then 131, then 132 tests and the offline Edge journey. Remaining work includes final documentation, format and release checks, performance run and report. No policy relaxations for unresolved gateways. See [matrix](matrix.md) for evidence.

## Final verification · 18 December

Completed disclosure protections for literal key reflection across streamed frames, setup status, credential checks, supported registry runtime hints and explicit confirmation when losing a prior effort. Updated the guides, ADR, security notes, provider matrix, live selectors and SDK procedures. Reviewed links, changed file inventory, dependency licenses and the working diff. The version and lockfile remain unchanged.

Type checking and 135 offline tests passed, including 74 contract cases. The mixed ACP and managed session test uses a scripted Kiro worker, with no vendor connection. Edge passed the offline workflow, agent lifecycle and memory journey. The local stdio word-count invocation passed. Windows native Codex and Antigravity each passed fresh and resumed exact-code streaming again on 18 December. npm audit reported zero known vulnerabilities. Release metadata checks passed for 44 components. The local benchmark showed higher medians than the earlier candidate. See the [performance table](PHASE_8_REPORT.md#performance-and-native-fidelity).

Next actionable gate is an independently approved standalone native client, dedicated API service or licensed runtime for live consultation with Codex. None was available. Verify Linux and macOS separately. Do not reuse the existing gateway settings as authorization. No release or Git write performed.

## Authorized follow-up · 18 December

The user subsequently authorized commit and push to the existing repository. Verified the installed OpenCode binary against its npm package and used its exact reported ACP identity. Verified the temporary llama.cpp release and quantized weights. Added dedicated local profiles, restricted native configuration, negative policy tests and an opt-in cancellation check. Fixed the first test's ambiguous consultation instruction after an incorrect immediate report failed host verification. Three live runs then passed with separate native OpenCode, custom API and managed llama.cpp workers. Each used the same local Qwen deployment with Codex as advisor and a separate reviewer identity. Confirmed cancellation and stopped the local listener. No change to existing accounts.

Final Windows results include 136 deterministic tests, 75 overlapping adapter contracts, offline and live Edge journeys, both original native clients, both shared memory revisions, a direct versus Core timing pair per original agent, repeat baseline measurements, dependency audit and metadata checks. [Report and evidence](PHASE_8_REPORT.md#verification-record). Check the push workflow for the clean archive rehearsal and six-platform matrix. Other providers retain their original restrictions.
