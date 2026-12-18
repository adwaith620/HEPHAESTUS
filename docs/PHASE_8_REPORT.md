# Hephaestus Phase 8 implementation and verification

18 December 2026 · Windows x64 · Node 26.4.0 · baseline 55b5240 · Phase 8 source candidate v0.8.0-rc.1

Live results below cover [the Phase 8 implementation](https://github.com/adwaith620/HEPHAESTUS/commit/e8a6b81231cd396d49168ede8cca48491dff0054). See [the prerelease](https://github.com/adwaith620/HEPHAESTUS/releases/tag/v0.8.0-rc.1) for the release commit, build verification and downloads.

## Executive summary

**All six subphases are implemented. The three outstanding live workflow demonstrations passed on Windows.** OpenCode ACP, a custom Chat Completions profile and the dedicated llama.cpp profile each worked with Codex. They used a single locally hosted Qwen model through three distinct integration paths. No hosted or private HTTPS service was used. Unsupported provider routes stay restricted. No route is classified as production validated.

The application now separates the public discovery catalogue, trusted operator settings, reviewed policy, registered agents and runtime evidence. The official ACP registry supplied 46 descriptive records. The local policy index contains 24 routes including distinct authentication methods, held profiles and a blocked mechanism. Only the offline mock was enabled without launcher declarations.

| Subphase | Implemented and checked | Outstanding limits |
| --- | --- | --- |
| 8A | Versioned route manifests, account and mode declarations, expiry, Core, Flow and reader gates, negative tests | Manual re-review on policy change. External entitlement, terms and actual use cannot be inferred from login. |
| 8B | Official SDK negotiation, session handling, selections, stream updates, permission refusal, cancellation, bounded processes, registry refresh and cached fallback | Select-based config only. No arbitrary registry launch, general MCP package loader or unrestricted option editor. |
| 8C | Native Codex and Antigravity preserved. Pinned ACP profiles for Kiro, Copilot and OpenCode. OpenCode 1.18.31 with llama.cpp verified live. | Kiro and Copilot still need eligible standalone clients. Hosted gateways remain restricted. |
| 8D | Managed Chat Completions, local and private profiles, tool loop, structured output, token metadata and session-bound consultation. Existing stateless HTTP adapter retained. | Text only. Configured capabilities need endpoint confirmation. Live coverage uses owner-operated loopback inference. |
| 8E | Searchable catalogue, restrictions, setup, optional confirmed probes, agent edits, duplicate, retirement, chat and workflow roles, access and usage | Executable, endpoint, credential and account setup stays with the trusted launcher. Browser testing included offline peers and two live Codex registrations. |
| 8F | Versioned SDK types, policies, descriptors, example, registration, community ACP checks and contracts | In-process code remains fully trusted. Community binaries require independent verification and OS isolation. |

## Provider integration matrix

The [complete assessment by provider](matrix.md), [dated policy and source links](PROVIDER_COMPLIANCE.md), [all executable route manifests](../src/policy.ts) and [profile requirements](ecosystem.md) form the detailed matrix. The table below summarizes actual operation. Review dates 17–18 December 2026. External declarations expire on 17 March 2027 UTC unless suspended earlier. These are project assessments. The provider and customer agreements control actual use.

| Integration and authorization | Capability and technical evidence | Restrictions and remaining blocker |
| --- | --- | --- |
| Codex App Server, native ChatGPT or API key, conditional | Native configuration, streaming and persistent session recall live on ChatGPT. API account path untested live. | Individual development with matching native account type, read-only sandbox. No API billing inferred from ChatGPT. |
| Antigravity, native Google ACP, conditional single | Native sandbox, streaming, model, effort and recall live | External delegation pending. No workflow or gateway conversion. |
| Claude Code CLI, direct API key, conditional | Configured Claude-family model list, stream and session protocol fixtures | No eligible direct key here. Third-party gateways and subscription automation unresolved. |
| Hermes ACP, gateway Claude, FreeLLMAPI and arbitrary OpenCode profiles, pending | Protocol fixtures and historical observations only | Unresolved upstream identity, authorization or delegation. No live gateway requests in this phase. |
| Kiro ACP, native AWS entitlement, conditional | Shared ACP tests and a simulated mixed workflow | CLI absent. Requires suitable V3 workspace restrictions. No claims about specification commands. |
| Copilot ACP, native GitHub entitlement, conditional | Shared ACP peer tests | Only a VS Code shim detected. Verify standalone CLI and organization policy. |
| OpenCode ACP with local llama.cpp or Ollama, conditional | Verified direct Windows binary, live llama.cpp streaming, recall, cancellation, scoped memory and mixed workflow | Ollama preset has shared protocol coverage only. No hosted access. |
| llama.cpp managed, local, conditional | Live discovery, streaming, session recall, cancellation, workflow and unavailable endpoint handling | Verified model and deployment only. No configurable effort reported. |
| Owner custom ACP and community binary, conditional | Hash, protocol, identity, session, safe option and permission fixtures | No independent external installation. Only reviewed local software and licensed models. |
| OpenAI API, direct key, conditional | Managed or stateless Chat Completions via HTTP fixtures | No authorized direct API credentials supplied. |
| Ollama and LM Studio, local, conditional | Shared HTTP fixtures, exact loopback origins | No verified server listening with suitable licensed weights. |
| Owner-operated custom loopback or private HTTPS with dedicated bearer, conditional | Live loopback custom discovery, streaming, session recall and workflow. Private host and credential rejection tests | Private TLS path has configuration coverage only. |
| Offline mock, permitted | Synthetic receipts and browser tests | No model invocation. |
| Subscription proxy or credential extraction, prohibited | Rejection tests | No implementation. |
| [Other named agents](matrix.md#investigation-queue), [API and runtime candidates](matrix.md#inference-protocols) | Discovery or documentation only, pending | No verified execution, supported auth or live claim. Verify each publisher, plan, protocol, upstream and model license before enabling. |

## Architecture, contracts and migration

The [architecture](architecture.md) and [ADR 006](decisions.md) explain the separation of policy, SDK and execution. Existing native adapters retain their own authentication and transport. The CLI supplies an allowlist. Core authorizes discovery and registration and rechecks each dispatch before injecting memory. Flow preflights participants and workspace restrictions. Assignment, messages, approval, retries and consultation budgets remain host-controlled. A role changes task instructions without granting authority.

New commands include `policies`, `registry` and `registry refresh`. Authenticated Studio actions include catalogue, refreshRegistry, probe, edit and retire. New SDK fields cover ACP capabilities, sanitized tool status, optional usage, configured identity fields and workflow turn provenance. [SDK guide and contract tests](sdk.md) describe how to add a reviewed adapter without editing Core.

No application dependency or lockfile change, new database, SQL schema migration, package version bump or native account edit. Prettier 3.6.2 was used only from the ignored build directory with install scripts disabled. The Apache-2.0 project license is unchanged. No provider binary is bundled.

**Upgrade behavior.** Back up state before opening it with this build. Older registrations without the new optional JSON fields remain readable. New or edited Codex identities bind their declared billing method. Permanent handles and UUIDs survive edits. Revision mismatches block stale writes, old resumes and incompatible retries. Retirement preserves prior tasks, vault records and handle reservations. Reassign saved plans that reference retired agents. Older strict readers may reject newer fields. Roll back with a separate pre-upgrade backup using the [recovery guide](release.md).

External discovery now needs a reviewed single-mode declaration. Workflows need their own mode too. Existing registrations are retained even when blocked. Arbitrary historical HTTP aliases and unpinned ACP commands require a reviewed replacement. No automatic credential migration or fallback. See [provider setup](providers.md), [local example](../examples/local.json), [Studio](studio.md) and [troubleshooting](troubleshooting.md).

### Added files (25)

* docs — `PHASE_8_PROGRESS.md`, `PHASE_8_REPORT.md`, `PROVIDER_COMPLIANCE.md`, `ecosystem.md`, `matrix.md`, `sdk.md`, `troubleshooting.md`
* examples — `local.json`
* src — `policy.ts`, `registry.ts`, `sdk-testing.ts`, `sdk.ts`
* src/native — `catalogue.ts`, `identity.ts`, `text-mcp.ts`
* src/providers — `endpoints.ts`, `managed.ts`, `text-tools.ts`
* src/studio — `catalogue.ts`
* src/studio/ui — `catalogue.tsx`
* test — `managed.test.ts`, `policy.test.ts`, `registry.test.ts`, `sdk.test.ts`
* test/fixtures — `peer.ts`

### Modified files (48)

* Repository root — `CHANGELOG.md`, `CONTRIBUTING.md`, `README.md`, `SECURITY.md`, `package.json`
* docs — `adapters.md`, `architecture.md`, `brain.md`, `decisions.md`, `flow.md`, `native.md`, `providers.md`, `release.md`, `roadmap.md`, `studio.md`
* src — `cli.ts`, `contract.ts`, `core.ts`, `lifecycle.ts`, `privacy.ts`, `store.ts`
* src/brain — `commands.ts`
* src/flow — `dialogue.ts`, `engine.ts`, `model.ts`
* src/native — `acp.ts`, `claude.ts`, `codex.ts`, `generic.ts`, `process.ts`
* src/providers — `openai-compatible.ts`
* src/studio — `actions.ts`, `server.ts`
* src/studio/ui — `agents.tsx`, `api.ts`, `app.tsx`, `chat.tsx`, `common.tsx`, `flows.tsx`, `style.css`
* test — `flow-live.ts`, `native.test.ts`, `providers-live.ts`, `providers.test.ts`, `studio-browser.ts`, `studio.test.ts`
* test/fixtures — `harness.mjs`
* tools — `live-benchmark.ts`

## Security audit

| Finding | Control and residual limitation |
| --- | --- |
| Successful login, registry entries or old sessions could be mistaken for authorization | Policy is application-owned and keyed by adapter, provider, auth and mode. Tests cover unknown, suspended, expired, prohibited, mismatched and ambiguous paths. Operator declarations cannot create a rule. Human review still determines permitted use. |
| Arbitrary launch commands and community metadata | Registry parsing discards commands. Hash and identity verification, fixed arguments, restricted environment, no shell, startup deadline, eight-process ceiling, pipe limits and cancellation cleanup. No automatic installs. Signatures, executable replacement races, native hooks, detached processes and OS rights require separate review. |
| Endpoint substitution, redirects, retries and leaked credentials | Launcher-only keys, exact origins, dedicated private hostname pin, explicit loopback ports, no redirects or automatic retries, response and context limits, typed failures and literal reflection checks across text frames. No DNS address pinning. Check service ownership, TLS and network policy. Encoded or transformed secrets can evade matching. |
| Prompt content, tool calls and memory scope | Native approval requests declined. Managed tools use strict schemas, at most four model rounds, no write tool, and scoped search only for authorized individual turns. Workflow memory requires all participants. Existing vault approval, history, rollback and isolation tests pass. Reading prior context from an existing native session may remain possible after a grant is revoked. |
| Browser and workspace | Existing authenticated loopback POST, host and origin validation retained. No new WebSocket or remote service. Probes require confirmation, use a temporary registry and omit shared memory. No raw provider reply is returned by the probe. Local agents and their tools still run with their own settings. Temporary working directories do not isolate arbitrary code. |
| Identity and historical data | Optimistic revisions, workspace checks, preserved task links, scoped grants and independent duplicates. Task events omit prompts. Plans, agent instructions, workflow outputs, native history and the vault can contain plaintext. Treat backups as sensitive. |

See [security boundaries](../SECURITY.md). The review covered the code and deterministic negative tests. It does not certify remote providers, local plugins or third-party terms. No production security assurance is claimed.

## Verification record

| Check | Result |
| --- | --- |
| Baseline before Phase 8 | Type checking, 98 tests and offline Edge journey passed. |
| Final `npm run verify` | Type checking and 136 tests passed. Zero failed, cancelled or skipped. Includes unit, integration, policy, security, CLI, memory, workflow, storage, recovery and Studio server coverage. |
| `npm run test:contracts` | 75 passed, a subset of the 136. Scripted native peers, billing changes, invalid protocol/identity, unknown routes, quota, malformed streams, credential reflection, endpoint safety, managed tools, workflow and SDK checks. |
| Mixed Advisor–Worker | Scripted ACP worker using the Kiro adapter key and a loopback managed advisor exchanged delegation, consultation, advice and report. Missing reader grant rejected before retrieval. Two authorized reads, distinct resumed sessions, correct output. No vendor client or model used. |
| `npm run test:studio` | Separate offline Edge journey passed. Catalogue search, filters, policy, connection wizard, edits, duplicate, retirement, approvals, chat, handoff and report replay. Manual layout inspection via headless Edge at 1300 and 390 CSS pixels. No mobile horizontal overflow measured. |
| ACP CDN and local tool | Fetched and cached registry v1.0.0, 46 entries. Cache read verified. Separate local stdio MCP initialization, list and word-count invocation passed. |
| `npm run test:live` | Both native clients passed on 17 December and again on 18 December in temporary workspaces. Each returned an exact streamed random code and recalled it in a second native process after SQLite reopen. Codex reported gpt-6.3-astra with low effort. Antigravity reported gemini-4-hydrogen with low effort. Both kept the original session ID. Independent verification stayed null. |
| Live memory and Studio | Both Codex and Antigravity read two approved revisions after vault reopen. The Edge journey with two Codex identities passed a mention, memory approval, handoff, report replay and narrow-screen navigation. |
| Dependencies and release | npm audit returned zero known vulnerabilities on 18 December. Release metadata and 44 locked component records passed. The push workflow runs the archive rehearsal in a clean checkout. |

**Corrections during development.** An incomplete usage fixture initially failed one of 37 managed checks. Correcting the missing round allowed all 37 to pass without inferring unknown usage. Type checking caught a selector type. Edge found an inaccessible category label. Both were corrected and rerun. The final audit removed a production mock shortcut, corrected the gateway reference, tightened identity checks, endpoint binding and stale-session handling, and added mixed-adapter and secret-reflection regression coverage. See the [checkpoint](PHASE_8_PROGRESS.md) for intermediate results.

### Live blocker verification · 18 December

Used a temporary, loopback-only [llama.cpp b13465 Vulkan server](https://github.com/ggml-org/llama.cpp/releases/tag/b13465) on Windows x64 and [Qwen3-4B-Instruct-2507 Q4_K_M](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/tree/a06e946bb6b655725eafa393f4a9745d460374c9). Verified the release zip and weights against publisher SHA-256 values. OpenCode 1.18.31 matched the npm distribution after package integrity verification. The client advertised OpenCode with ACP protocol 1, model and mode selectors, session close, load and resume. The initial lowercase identity failed closed. The new preset uses the exact advertised name. It runs in a dedicated home, selects the same local model for primary and small-model calls and denies tools. See [configuration and limits](ecosystem.md#running-opencode-with-llamacpp). No models, binaries or session data are distributed in Git.

| Worker with Codex advisor and independent reviewer identity | Live elapsed | Result |
| --- | ---: | --- |
| Managed custom API, local Chat Completions | 27.38 s | Passed on the second test after clarifying the required first action |
| OpenCode native ACP with llama.cpp | 30.66 s | Passed |
| Managed llama.cpp local profile | 20.48 s | Passed |

The first custom run reported an answer without consultation. The digest check failed and blocked review. The test now explicitly requests the consult action on the first turn and report after advice. No assertion was removed. Each successful run verified delegate, consult, advice, report and review, a hidden random suffix, scoped project context, both session links, an independent host digest and report persistence. Reviewer and advisor were separate Codex registrations on the same account. The runs demonstrate prompted consultation, not a guarantee that a model will decide to ask for help.

Both the native OpenCode and managed llama.cpp paths cancelled after the first text delta and withheld partial results. The custom and dedicated local profiles used the same model alias and server. The server was stopped and a further discovery returned ENDPOINT_UNAVAILABLE. No private HTTPS server, paid API, unresolved gateway or external Antigravity delegation was exercised. Denied account access and exhausted quota were simulated to avoid affecting real accounts.

## Performance and native fidelity

Measured on Windows x64, Node 26.4.0 using `npm run benchmark`, on-disk SQLite and synthetic responses. These are whole local operations. Earlier candidate medians are from the [previous measurements](performance.md). The runs were not interleaved or controlled for host load.

| Workload | Samples | Phase 8 median / p95 ms | Prior candidate median ms |
| --- | ---: | ---: | ---: |
| Serial dispatch after warmup | 250 | 10.877 / 12.696 | 8.037 |
| One-step workflow, 24 KiB output | 50 | 32.971 / 45.482 | 25.142 |
| First timeline read | 1 | 25.408 / — | 11.071 |
| Repeated timeline read with serialization | 50 | 1.817 / 2.297 | 0.745 |

The initial sample above was slower. After consolidating workflow preflight reads, we repeated the same benchmark in baseline, Phase 8, Phase 8, baseline order using source from 55b5240 and the same Node installation. Dispatch medians were 6.926, 7.018, 7.859 and 6.813 ms. Workflow medians were 22.922, 27.191, 22.076 and 22.513 ms. Repeated timeline medians were 0.855, 0.762, 0.709 and 1.011 ms. The dispatch increase merits continued profiling. Storage and host load vary.

One live pair per original agent compared the direct adapter with Core including discovery, storage and checks. Codex completed in 4.359 s direct and 4.972 s through Core. Antigravity completed in 8.909 s direct and 9.547 s through Core. These single observations cannot isolate orchestration cost from provider variance. No independent inference attestation, native tool parity, peak resource or token cost comparison was made.

ACP negotiates on the same peer that receives a turn. The scheduler keeps consultation optional and avoids reinjecting team context on resume. Managed sessions are process-local, limited to 64 transcripts and expire after 30 idle minutes on subsequent use. Reopening the CLI loses a managed transcript. Native continuation stays with the native harness. Managed usage is reported only when all rounds supply counts. No silent model, effort or provider fallback is supported.

## Remaining limits and follow-up

1. Reassess standalone Kiro and Copilot only with suitable installations and entitlements. Keep new releases, profiles and platforms distinct from this Windows evidence.
2. Private HTTPS, third-party API credentials, Ollama and LM Studio still need separate live environments. The tested local API and native preset satisfy the local demonstration only.
3. Keep unresolved gateways and external Antigravity delegation suspended. Review material vendor changes immediately. Resolve provider-specific contracts, platforms and live permissions before expanding the [investigation queue](matrix.md#investigation-queue).
4. Check the [push workflow](https://github.com/adwaith620/HEPHAESTUS/actions/workflows/ci.yml) for offline Windows, Linux and macOS coverage on Node 24 and 26. Vendor-specific live behavior outside Windows remains unverified.
5. Keep publication and any account configuration changes separate from this source update.
