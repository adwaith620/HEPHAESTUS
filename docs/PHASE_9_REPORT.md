# TALOS · Phase 9 implementation and verification

**Many minds. One machine.**

22 December 2026 · Windows x64 · local development preview 0.9.0-rc.1 · base `8bd9c8f`

## Executive summary

**Local integration verified. Hosted acceptance remains open.** This development preview can launch Studio, bind named agents to provider profiles, discover runtime capabilities, record project progress and accept bounded jobs through a separately authenticated MCP endpoint. Native Codex, native Antigravity and local Qwen inference ran on this host. A real MCP client completed the local workflow. Hosted assistant access still needs an eligible account, external connectivity, authentication and end-to-end testing.

The follow-up scope covers local integrations, source changes on main and [GitHub CI](https://github.com/adwaith620/HEPHAESTUS/actions/workflows/ci.yml). This preview does not include a tag, release, hosted endpoint, connector submission, global installation, repository rename, vault relocation or change to existing account sign-in.

[Setup and operations](TALOS.md) · [Development checkpoint](PHASE_9_PROGRESS.md) · [Changed files and old names](PHASE_9_INVENTORY.md) · [Architecture](architecture.md) · [Security](../SECURITY.md)

| Stage and acceptance items | Evidence and remaining scope |
| --- | --- |
| 9A · 1–4 | Local brand, package, CLI, launchers, new paths, compatible in-place lookup and restore verified. External identifiers deliberately unchanged. |
| 9B · 5–7 | Multiple profiles, explicit binding and isolation checks implemented. One active Codex identity live tested. Concurrent proprietary identities, OS-specific keychain provisioning and arbitrary account switching remain outside demonstrated support. |
| 9C · 8–10 | Runtime and operator inventories, scoped routing and workflow requirements available. Codex discovery partial. Universal connected account enumeration and external app invocation unverified. |
| 9D · 11–15 | Tracked project checkpoints, approved brief handover, personal approval, import, export and revision handling verified with fixtures and selected live tests. No complete reconstruction of outside sessions or automated proof of implementation claims. |
| 9E · 16–19 | SDK client, tool discovery, work after disconnect, report polling, follow-up, approvals and revocation passed locally. Item 16 remains open for hosted assistants. Local HTTPS and OAuth passed with a real issuer and simulated users. |
| 9F · 20–21, 24 | Persistent setup, portable launchers, controlled background process and recovery verified on Windows. Re-pairing is intentional after restart. Optional shortcuts and a Windows tray controller are included. No signed installer or login service. |
| 9G · 22–23 | Faster median in the final three-run sample, smaller transfer, native clients on demand. Timing varies. |
| 9H · 25–28 | Local regression, dependency, browser, migration and live evidence below. See the per-commit CI matrix for OS results. Hosted checks remain outstanding. |

## Identity and migration

TALOS Core, TALOS Studio, TALOS AI Brain and TALOS MCP use the new identity. The private npm package is `@adwaith620/talos`. The primary bin is `talos`. The old bin remains a compatibility alias for the 0.9 series. The CLI adds start, desktop, status, stop, setup, profiles, inventory, route, projects, memory and mcp entry points. Existing brain, flow, agent and maintenance commands remain. Source launchers and setup work without global npm links. The SDK accepts new `talos-` ACP identities and existing pinned identities. The stdio and HTTP MCP servers identify as `talos-brain` and `talos-mcp`.

Migration v1 resolves one existing registry and one managed vault folder without copying live data. Multiple candidate paths require an explicit choice. New state defaults to `~/.adwaith620-talos`. TALOS environment keys take precedence over old keys. Both frontmatter formats are verified against recorded hashes. Back up before writing new revisions. Use [offline backup and rollback](release.md#upgrade-and-recover) with a separate copy. Restore writes to a new directory, parks old external paths, disables tracking and clears routing approvals. Review all grants. Native credentials and remote tokens must be supplied separately.

The [unscoped npm name](https://www.npmjs.com/package/talos) is in use. [Talos Linux](https://github.com/siderolabs/talos) and [Cisco Talos](https://talosintelligence.com/) are unrelated. No conflicting executable was found on this host's PATH. Prefer the scoped package, a launcher with an explicit path and the proposed application ID `io.github.adwaith620.talos`. Registry availability, commercial use and [trademark clearance](https://www.uspto.gov/trademarks/search/comprehensive-clearance-search-similar-trademarks) remain unconfirmed.

### External rename instructions for the owner

These are deferred steps requiring separate authorization. See [GitHub's rename procedure and redirect exceptions](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository).

1. Check name availability under adwaith620, action consumers, Pages, integrations, badges and release links. Prefer TALOS, or talos-orchestrator if taken. Preserve the prior release artifacts.
2. On [the current repository](https://github.com/adwaith620/HEPHAESTUS) open Settings → General → Repository name. Enter the chosen name and click Rename.
3. Only after the new URL works, run `git remote set-url origin https://github.com/adwaith620/TALOS.git` for an HTTPS clone and `git remote -v` to confirm. Substitute the actual name or use the equivalent SSH URL for SSH clones. Keep local folder and vault names unchanged.
4. Update active repository fields, policy source URL, metadata checks, provenance tests, clone and CI links, descriptions and social preview. Keep migration aliases and historical records. Review any external action consumers and project site separately. Verify old downloads and rerun CI before a release. Avoid reusing the old repository name.

## Technical changes

The [inventory](PHASE_9_INVENTORY.md) lists 25 added files, 84 modified files and the reasons for old identifiers in 24 files. Checks of 144 source-tree files found no path, internal documentation link or recognized credential-pattern issues. This is a limited static check. No project dependency additions or license changes. The project continues using Apache-2.0, Node SQLite, React, Zod, esbuild, the ACP SDK and MCP server SDK. The optional interoperability test loads a separately installed MCP client SDK and optionally oidc-provider for disposable local authorization. No model weights or proprietary clients are distributed.

Core schema 2, ledger schema 1, task event format 1, snapshot format 1 and adapter SDK 1 remain. The existing Studio table stores JSON under workspace-specific namespaces for accounts, inventory, policy grants, setup, tracking, job ownership, nonces and activity. An optional account UUID binds an agent to its workspace. Flow accepts optional step `requires` IDs. The new project-tracker actor records private operational revisions. See [ADR 007](decisions.md#adr-007--talos-local-control-and-delegated-access).

Studio adds setup, account selection, inventory and routing, project timeline and reader controls, note commands and imports, pairing, approval review and shutdown. The authenticated local POST API adds corresponding actions in [actions.ts](../src/studio/actions.ts). The control channel accepts status, reopen and stop with a separate local credential. It never returns the Studio link. The remote endpoint has no administrative routes.

## Profiles, discovery and policy

A profile identifies a connection and optional verified native identity. An agent identifies model, effort and permissions. A role belongs to a workflow step. Named API profiles receive independent secret slots in a request-local context. The application expects a trusted OS-backed launcher for those keys. It never needs browser cookies. Managed session resumption also binds to agent, account, endpoint, key fingerprint and settings. A preferred profile is a suggestion. Changing identity requires explicitly selecting another registered agent. No quota pooling, automatic retry or model substitution.

| Provider or interface | Evidence and boundary |
| --- | --- |
| Codex | App Server reports authentication type. A named ChatGPT profile checks an email fingerprint on dispatch and can display plan and reset information. This does not identify an organization. Apps and skills are bounded runtime results. API-key identities without email use existing unbound mode. |
| Antigravity | Single native ACP route with negotiated model, effort, sessions and exposed options. No external multi-agent delegation or Gemini consumer account inventory. |
| Claude Code | Reviewed direct API-key route only. Installed binary detected. No paid call, consumer subscription reuse or Claude account plugin import. |
| Kiro, Copilot, OpenCode, generic ACP | Negotiated ACP metadata subject to [route policy](PROVIDER_COMPLIANCE.md). Kiro executable absent on PATH. Copilot executable and OpenCode wrapper detection do not prove usable pinned clients. No new live claims. |
| Managed local and compatible APIs | Approved local llama.cpp live. Managed OpenAI and private HTTPS plus stateless OpenAI have named key slots. Endpoints and models remain launcher-controlled. No paid account tests. |
| Hermes, FreeLLMAPI, DeepSeek and others | Hermes binary detected. Upstream review still blocks configured Hermes and FreeLLMAPI. No new DeepSeek consumer access, unreviewed gateway execution or Freebuff support. |
| MCP and external services | Authorized clients can discover TALOS tools. Other services may be labeled manually. An installed tool, a label or a web login cannot authorize execution. |

See [the provider references](TALOS.md#9c--capability-inventory) and [matrix](matrix.md). Inventory entries include source, account, matching agent handles, provider, verification method, availability, permission and freshness. Read/write access remains unknown unless supported. Runtime flags expire for routing after 15 minutes. Explicit app or skill grants apply only to enabled entries. Changed inventory clears grants. Labels and ACP option names cannot satisfy a step requirement. Refresh is manual or opt-in for one profile while Settings is visible. A workflow checks eligibility before dispatch. Native permissions still apply.

On quota errors inspect the task code, profile and reset window when supplied. The tracker saves terminal state for enabled projects. After reset, explicitly resume a successful eligible native session or begin a new task. To change accounts, grant the new agent only the brief and approved notes needed, then start fresh. Old transcripts and credentials are never copied into another native client by the handover.


## Shared AI Brain

The existing flat Markdown layout preserves Obsidian links. The private revision ledger retains before and after hashes, actor, approval and recovery state. Personal changes require local confirmation of exact content. Studio memory commands prepare drafts. CLI changes require an interactive terminal. Only locally enabled project tracking creates automatic notes. Each observed terminal task has a unique note, including failures and cancellations. The timeline distinguishes the approved brief, observed task and Git state and optional unverified report. In-flight status is available through the task store. Use `talos recover` after a dead owner and `talos projects recover` to reconcile pending work. A transaction records each authorized task with its original brief and parent project, including isolated parallel work. Recovery skips untracked tasks and never replays a provider call. Disabling tracking or restoring a backup drops outstanding writes.

A fresh authorized agent gets objectives, phase, completed and pending work, decisions, evidence, files, acceptance criteria, blockers, next action and recent status. Branch, HEAD and working-tree changes make earlier evidence suspect. Remote context omits Git details and filters prior agents to the pairing. The app does not independently inspect every cited file, rerun tests or observe internal native compaction. Keep the brief current. Resume an existing native thread with its original agent.

Search uses a bounded revision-aware in-memory word index with fresh scope and on-disk hash checks. Unapproved external edits are excluded. No paid embeddings. Local import accepts selected text, Markdown or JSON excerpts after review. No automatic harvesting of native histories or unrelated cloud conversations. Forget removes a note from active retrieval. History, exported text, existing provider sessions, past project snapshots and backups can retain copies.

## MCP permissions and security review

The admin UI stays on loopback. The second listener is disabled at startup and requires a tracked project. OAuth deployments need a dedicated protected endpoint and issuer. One OAuth pairing binds the configured subject and client. Local pairing tokens are shown once. Secret proofs live only in memory. A client disconnect does not stop submitted jobs. Sleep, shutdown, expiry, local revocation or loss of the model can interrupt work. A new pairing cannot retrieve old jobs. Review local history after restart.

| Scope | Tools |
| --- | --- |
| discover | list_agents, list_projects, get_agent_capabilities, get_available_roles |
| context | get_project_checkpoint |
| run | assign_task, start_workflow, send_instruction, get_task_status |
| reports | get_agent_report, get_workflow_report |
| cancel | cancel_task |
| memory-read | search_memory, read_memory for selected current project revisions |
| memory-request | request_memory_update, request_memory_deletion, get_approval_status |

Jobs require new nonces, approved agent revisions and project settings. Limits include two concurrent remote jobs, five workflow steps, ten minutes per job, 32 KiB requests, 90 requests per minute per client and bounded excerpts. The endpoint has no arbitrary file, shell, artifact download, installation, credential, Git or deployment tools. It can coordinate local text work and report results. It cannot implement unrestricted changes in a repository. Use the separate supervised local workflow for native tools.

| Finding | Mitigation and remaining risk |
| --- | --- |
| Ambient keys, shared sessions and stale discovery | Bind the route before discovery, require the exact key slot and recheck policy on dispatch. Session identity includes settings and credential fingerprint for managed execution. Profile changes need re-registration. One trusted OS user still controls all local files. |
| Restored settings could point at an original vault | Stage the core, disable tracking, retain the external path only as historical metadata and test reattachment on a disposable copy. Explicit environment overrides still apply. |
| Context exposed through a job or downstream step | Gate handover separately from run, filter remote history and require every workflow participant to be an approved reader. Treat results as untrusted. A model can repeat any input already shared. |
| Stale or forged approval | Local preview, single-use decision, exact bytes and revision, expiry and grant recheck. Client-supplied approval flags fail validation. External edits block retrieval or writes until reconciled. |
| Remote exposure or credential reuse | Exact Host and path, no browser Origin, per-request authentication, limited client and project scope, replay checks, cancellation and a bounded audit history. External proxy, TLS, issuer and local machine remain trust dependencies. Logs and snapshots are plaintext. Credential-pattern filtering is incomplete. |

## Verification evidence

| Check | Observed result |
| --- | --- |
| Baseline | Existing typecheck, 142 deterministic tests and Edge passed before changes. |
| Windows Node 26.4.0 | Typecheck and 154/154 tests passed. All 76 adapter contract tests passed on a separate run. These overlap the full suite. No skips. |
| Clean Windows Node 24.24.0 | Fresh copy, locked setup with lifecycle scripts disabled, typecheck, 154/154 tests, Edge, release metadata and Windows CLI help passed. |
| Browser | Headless Edge passed setup persistence, reopening setup, profile discovery, invalidation, catalogue, registry, memory review and revision rollback, project settings, MCP pairing and revocation, OAuth warning, chat, two-step workflow, reports, replay and mobile navigation. Inference in this browser suite used the offline adapter. |
| Upgrade and lifecycle | Disposable snapshots created with 0.8.0-rc.1 and 0.9.0-rc.1 restored correctly. Agent, task, events, workflow, team, two revisions and Markdown matched. Original bytes unchanged. Isolated background start, status, stop and stopped status passed. |
| Dependencies | npm audit returned zero known vulnerabilities. All 19 installed packages had verified registry signatures and 14 had verified attestations. Metadata checks passed for 44 locked components including optional platforms. |
| Native Codex | gpt-6.3-astra with low effort passed exact random-response and session-resume checks. Named account verification and a separate named-profile prompt passed. Discovery reported nine models, 189 skill labels, 90 app labels and three runtime flags. App list partial. No app operation was attempted. |
| Native Antigravity | gemini-4-hydrogen with low effort passed fresh and resumed responses. Both checks passed again after deferring the ACP SDK import. |
| Shared memory | Both native harnesses retrieved the correct random value for two approved project revisions. Private decoy, denied mutation and rollback covered in the fixture. This used test data and simulated approvals. |
| Cross-provider collaboration | Codex advisor and separate Codex reviewer with a managed local Qwen3-4B-Instruct-2507 worker passed delegation, mid-task question, correlated advice, report, expected digest and review. Worker was local inference. Antigravity workflow authorization remains unresolved. |
| Real MCP client | Official SDK 1.32.3 and local llama.cpp b13465 with Qwen. Final run discovered 17 tools, listed agents and project, read approved data, reconnected during work, retrieved reports, resumed a session and observed checkpoints. A different agent on the same local model returned the exact random value from the approved brief. A synthetic preference was saved after simulated local review. Forged approval and use after revocation failed. Listener stopped. |
| OAuth | Negative claim and expiry fixtures passed. A loopback HTTPS gateway and oidc-provider 9.16.2 completed discovery, authorization code with PKCE, introspection and revocation. A second valid token with a different subject was rejected. Synthetic users, simulated consent and disposable development keys only. |
| Recovery | A child process exited with a running task in a separate step directory. Recovery wrote one checkpoint using the original brief across repeated attempts. Untracked and opted-out work stayed excluded. Restoring an offline snapshot cleared the pending journal. |
| Desktop | Created Windows shortcuts and icon in a temporary folder, checked targets and arguments, initialized and disposed tray controls, and rejected overwrites. Interactive tray actions and OS login were outside this check. |
| Cross-platform | [Offline checks](https://github.com/adwaith620/HEPHAESTUS/actions/workflows/ci.yml) runs setup, verification, browser automation, metadata, reproducible archive rehearsal and benchmark on Linux, macOS and Windows with Node 24 and 26. Consult the run for the specific commit. |

Early failures included a TypeScript overload, payload narrowing, a conflicting import label in the editor, a browser selector and a Windows lock on uncached asset generation. Fixes passed their reruns. The first detached test model launch was blocked. The successful run used a temporary supervised child that stopped after the check. No live credentials were changed. The local follow-up reused Qwen and the official SDK in bearer and OAuth modes. Native client evidence above is from the earlier implementation pass. No hosted assistant, paid API, production identity change or signed installer was part of the follow-up.

## Performance

Windows x64, AMD Ryzen 7 7445HS, Node 26.4.0, local minified Studio and headless Edge. [Startup harness](../tools/startup.mjs) times fresh service processes through visible workflow nodes with an already running browser, a disposable registry and one mock adapter. The first process creates the store. Later processes reuse it. No forced cold OS cache, provider launch, inference or large vault. Results describe this machine.

| Sample | First / repeat / repeat, ms | Median, ms | Encoded resources | Service RSS | CPU over 2 s idle |
| --- | --- | ---: | ---: | ---: | ---: |
| Original 0.8 | 1050 / 926 / 1048 | 1048 | 839 kB | 143 MB | 0–16 ms |
| Phase 9 before optimization | 1494 / 1326 / 1475 | 1475 | 855 kB | 145 MB | 0 ms |
| Setup bundle and gzip | 1046 / 1029 / 899 | 1029 | 164 kB | 142 MB | 0–15 ms |
| Expanded UI before lazy ACP | 1255 / 1312 / 978 | 1255 | 167 kB | 144 MB | 0 ms |
| Final with lazy ACP | 1168 / 867 / 891 | 891 | 166–167 kB | 139 MB | 0 ms |

Final database initialization was 2.2–5.7 ms, server readiness 672–830 ms and shutdown 19–22 ms. Zero CPU means no time registered at the sampling resolution. The last two runs met the provisional warm target. Previous runs varied. Packaging, parsing, startup imports and loading the UI still affect latency. No native process, provider discovery or full memory indexing is needed to render the workflow.

[Mock benchmark](../tools/benchmark.ts) median / p95 in ms. Task dispatch over 250 iterations moved from 10.528 / 12.791 before 9G to 11.206 / 14.109 final. Fifty workflows moved from 32.864 / 41.705 to 34.242 / 41.963. Fifty polls moved from 1.067 / 1.908 to 1.048 / 1.762. Task and workflow medians rose slightly. No speedup claim for inference or orchestration. Repeat on larger workloads and additional platforms.

## Setup in eleven steps

Use the local Phase 9 working tree. On Windows use `npm.cmd` if script execution is restricted. The examples assume the checkout is the current directory. The [operator guide](TALOS.md) includes exact permit strings, settings and transport details.

1. **Launch.** With Node 24.12+ or 26.4+ in the supported majors, run `npm.cmd run setup` once on a new installation. Run `npm.cmd run doctor`, then `npm.cmd run desktop` or double-click TALOS.cmd. For an existing installation do step 2 before opening new state. For another workspace use `node src/cli.ts start --open "ABSOLUTE_PROJECT_DIRECTORY"`. Complete the wizard or skip it.
2. **Migrate.** Stop writers. From the old checkout create an offline backup with the old environment. Keep the old checkout and vault. Follow [upgrade and recovery](release.md#upgrade-and-recover) to rehearse restore into a new private home. In the same project directory select the desired home and vault, run doctor and verify agents, task history, workflows and Markdown before use. Never merge ambiguous roots automatically.
3. **Connect native clients.** Verify `codex login status` and `agy acp --help` in their own installations. Review [policy](PROVIDER_COMPLIANCE.md). For authorized supervised individual use set `$env:TALOS_PERMITS='codex/openai/chatgpt/single,antigravity/google/native/single'` in a private launcher before starting Studio. Use Settings → Provider profiles to add each connection and check it. Do not declare Antigravity for workflows.
4. **Register identities.** Repeat Add profile for each supported independent account. Supply the displayed per-profile key slot through your credential manager for keyed routes. Restart with that launcher. Select Agents → New agent → Harness → Provider profile → Account binding. Discover models, choose model and effort, register and set the main agent. Use distinct handles. Changes in the native sign-in require an explicit recheck.
5. **Set memory.** Choose Create private local vault or Use local vault. For an existing Obsidian vault, from the intended project directory run `node "ABSOLUTE_PATH_TO_CLI_TS" setup "ABSOLUTE_VAULT_DIRECTORY"` and restart Studio. Keep vault and project separate. Set TALOS_READERS to an explicit comma-separated list in the launcher for regular note retrieval. Use Memory to review and approve a test note.
6. **Register a project.** Settings → Project tracking & handover. Enter the objective and current status, select tracking and authorized readers and save. Use only shareable content. Keep reports off unless needed. Repeat from each workspace.
7. **Connect ChatGPT if eligible.** Read [OpenAI's setup instructions](https://developers.openai.com/plugins/deploy/connect-chatgpt) and [tunnel requirements](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels). Configure the [protected gateway and issuer](TALOS.md#https-and-oauth-prerequisites), pin the listener port and follow step 9. Under Plugins choose + → Add custom MCP server. Use the dedicated HTTPS /mcp URL or qualified private tunnel, select OAuth, review the warning and create the plugin. Authenticate and verify list_agents. The local private link cannot serve as this address.
8. **Connect Claude if eligible.** Follow [Claude's connector guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp). Use Customize → Connectors → Custom → Web with the dedicated protected URL. Configure OAuth for the intended client or an eligible short-lived API key connection with the bearer header. Use step 9. Verify tools and test revocation. Do not choose unauthenticated access.
9. **Set remote permissions.** With a tracked project and eligible local text agent open Settings → TALOS MCP → Connection guide. Enable loopback MCP and pair only that agent with discover and a short lifetime. Check the client activity after list_agents. Revoke, then pair again with only the needed operations. Review exact memory proposals locally. Use Disable and revoke all for emergency shutdown.
10. **Control availability.** Use Settings → Background desktop launch for subsequent launches, or `node src/cli.ts start --background`. Check `node src/cli.ts status` and use `node src/cli.ts stop` to stop. Clear the setting for foreground launches. The computer, model and service must stay available for remote jobs.
11. **Resume with another agent.** Inspect the latest checkpoint, approve the next agent as a reader and check the profile's policy. Preview `node src/cli.ts projects handover NAME`. Select the other agent and start a fresh Chat in that workspace. Verify source files and evidence before acting on previous claims. Use native resume only with the original registered agent.

## Remaining work in priority order

1. With separate authorization, qualify the real HTTPS or outbound-only tunnel boundary and OAuth issuer. Test eligible ChatGPT and Claude clients end to end, including expiry, client identity, redirects, disconnected jobs and revocation. No tunnel client was found on PATH. [Gemini eligibility](https://support.google.com/gemini/answer/17209137) must be verified independently.
2. Qualify second account identities where documented and permitted. Expand metadata only through stable authorized interfaces. Test OS secret-store integrations and profile-specific lifecycle events. Retain policy blocks until evidence changes.
3. Extend independent evidence validation for observable milestones and authorized native history import. For now use selected files and explicit summaries. Natural language commands use a fixed grammar in Studio and CLI. Native and remote callers cannot directly approve personal memory.
4. Validate interactive desktop launch and tray behavior on operator devices, large registries and long-lived resource use. Signed installers, opt-in login startup and an update channel require further packaging work.
5. Review the exact commit’s CI and release rehearsal before any separate release decision.
