# Installation, recovery and release

This working tree contains **TALOS 0.9.0-rc.1**, a local development preview. It has no published Phase 9 package. Follow [TALOS setup and migration](TALOS.md) for this copy. The clone instructions below apply to published code. Check [published releases](https://github.com/adwaith620/HEPHAESTUS/releases) for available downloads. The [rc.1 archive](https://github.com/adwaith620/HEPHAESTUS/releases/tag/v0.8.0-rc.1) belongs to its original commit. Use its own verifier for that version. Review [Phase 8 changes](PHASE_8_REPORT.md) and [provider restrictions](PROVIDER_COMPLIANCE.md) before upgrading.

## Install from source

Use Git, npm and Node 24.12+ or 26.4+ within those major versions. Use a current security patch. The CLI uses [Node SQLite](https://nodejs.org/api/sqlite.html) and runs TypeScript directly. No global npm install, account, browser download or native agent is required for the offline CLI.

```sh
git clone https://github.com/adwaith620/HEPHAESTUS.git
cd HEPHAESTUS
git checkout --detach APPROVED_COMMIT
npm run setup
npm run doctor
npm run verify
npm run studio
```

Replace `APPROVED_COMMIT` with the full commit ID from the trusted release record. A checkout of main may change. On Windows use `npm.cmd` if PowerShell blocks npm scripts. For a verified source archive start in its top-level directory at the setup step. To reproduce a particular build check out the full commit recorded in its inventory. Setup replaces local node_modules with a locked installation including development and optional platform dependencies. Lifecycle scripts are disabled. It smoke tests the mock CLI, SQLite and esbuild in temporary state. A missing esbuild binary usually warrants checking whether npm omitted optional packages. Never copy node_modules between platforms.

Doctor checks the core database format and integrity if present and reports executable discovery. A missing optional agent is fine. Discovery alone cannot confirm authentication, access or model availability. See the [offline walkthrough](../README.md#run-locally), [native setup](native.md), [other providers](providers.md) and [Studio guide](studio.md).

## Upgrade and recover

New installations default to `~/.adwaith620-talos`. With no explicit `TALOS_HOME` or legacy override, a single existing registry in `~/.adwaith620-hephaestus` or `~/.hephaestus` is recognized by its table layout and schema version. No directories move. If the new directory also exists, startup reports `AMBIGUOUS_HOME`. Select one home explicitly. For `INCOMPATIBLE_STORE`, check the application, path and version before opening another copy. Leave unknown files intact.

1. Keep your prior checkout and state. Install the new code in a separate trusted directory. Stop Studio, native runs, CLI writers, MCP and vault editors before snapshotting. Do not run backup against a live store. A snapshot covers two databases separately.
2. From the new checkout, point `TALOS_HOME` to the existing private absolute state directory. Select your existing vault with `TALOS_VAULT`. Otherwise the saved workspace vault or local StudioVault is included if present. Back up each separately if you use multiple vaults. Review the returned vault flag and note count.
3. Choose new absolute backup and restore paths under an existing private parent outside all workspaces. The commands refuse existing targets. The following examples use the default home and local StudioVault in a fresh shell. Change the destination names on subsequent runs.

PowerShell

```powershell
node src/cli.ts backup "$HOME/talos-snapshot"
node src/cli.ts restore "$HOME/talos-snapshot" "$HOME/talos-restored"
$env:TALOS_HOME = "$HOME/talos-restored"
npm.cmd run doctor
node src/cli.ts agents
```

macOS or Linux

```sh
node src/cli.ts backup "$HOME/talos-snapshot"
node src/cli.ts restore "$HOME/talos-snapshot" "$HOME/talos-restored"
export TALOS_HOME="$HOME/talos-restored"
npm run doctor
node src/cli.ts agents
```

Restore stages the database before activation, disables tracked projects, removes tool routing grants and parks saved external vault paths. Reconnect the intended vault, audit reader lists, re-enable tracking, clear and refresh discovery and pair clients again. Restore launcher settings and credentials separately. If a vault was included, select the restored `StudioVault` inside the new home for CLI memory and Studio. Replace any old `TALOS_VAULT` value in this shell before starting Studio. Verify `tasks`, `flow list`, `brain history NOTE_ID` and relevant Markdown. Core schema 1 migrates to 2 on normal open. The ledger stays at version 1. Workspace identity uses canonical directory paths, so use the original working directory to inspect workspace-scoped UI history. Review native account and reader grants separately.

Backups use SQLite [VACUUM INTO](https://www.sqlite.org/lang_vacuum.html) and a final manifest with SHA-256 hashes. Restore checks hashes and database integrity and reconstructs approved Markdown from the revision ledger. Forgotten history remains in that ledger. Back up unrelated Obsidian files, plugins, native sessions and provider configuration separately. Keep snapshots encrypted or access-controlled. Hashes detect corruption only. Never restore an untrusted directory.

If a snapshot fails, discard the incomplete destination after review and choose a fresh path. Check for active owners before `recover` and `flow show ID`, reconcile pending notes using `brain recover ID`, and review external edits before adoption. Never force a schema downgrade. To roll back, stop all clients and select the old checkout and untouched home and vault. Reconcile any later writes manually. Removing a checkout removes its installed tooling. State and vaults persist separately.

## Verify source artifacts

Use an independently trusted, clean checkout at the exact release commit. Install with `npm run setup`. Save all three matching talos-VERSION files in a separate private directory. Run `npm run release:verify -- "/absolute/path/to/downloads"` before extracting anything. With no argument the command reads `dist`. Use ordinary local files with a single link. The limits are 64 MiB for compressed source, 4 MiB for inventory and 1 KiB for the checksum file.

Verification checks the SHA-256 file, rebuilds the inventory from the repository identity, commit and lockfile, and compares the decompressed source byte for byte with Git's tar output. Check Git versions and export settings if this differs. Prepare and rehearse replace local artifacts in `dist` for this version. Keep downloads separate. The trusted commit is the reference point. A self-consistent checksum file alone does not authenticate the publisher. Keep the original downloads and investigate any discrepancy before using the archive.

## Qualification checklist

* Inspect the exact commit in [Actions](https://github.com/adwaith620/HEPHAESTUS/actions/workflows/ci.yml). Require all six jobs, Node 24 and 26 on Windows, Linux and [macOS Intel](https://docs.github.com/en/actions/reference/runners/github-hosted-runners). Each job installs, verifies, runs Studio in headless Chrome with the offline adapter, checks metadata, rehearses source installation and benchmarks. A queued or cancelled job supplies no platform evidence.
* Recheck `npm audit`, `npm audit signatures`, [licensing and security](audit.md), manual source and screenshot review, and the [changelog](../CHANGELOG.md). Rehearse migration with disposable state. Review [performance](performance.md) and repeat the [browser test](studio.md#verification).
* With separate live authorization, follow the agent guides and run `test:live`, `test:brain:live`, `test:flow:live`, `test:providers:live` for each profile and `test:studio` via npm. Live inference consumes quota. Keep tokens and raw transcripts out of CI.
* From a clean trusted Git checkout run `npm run release:check` for metadata and `npm run release:prepare` for a source archive, dependency inventory and SHA-256 file in dist. Review changes if an unexpected file, license or credential pattern stops packaging. Run `npm run release:rehearse` with Git and tar to build twice, verify identical local checksums, extract, install and run the suite from the archive. Byte identity across Git or compression versions is unproven.
* Keep the npm package private. No command uploads, signs, tags or publishes artifacts. Record the source commit and all platform results. Obtain explicit release approval before distribution.

## Scope of v0.8.0

The following historical evidence applies only to that build.

The stable target is a single-operator local source installation from [this repository](https://github.com/adwaith620/HEPHAESTUS). It covers Core, Studio, explicit Markdown memory, workflow orchestration, the offline adapter and the policy checks for integrations. See the [distribution decision](audit.md#naming-and-release-decision) and [provider matrix](matrix.md). Native executables, models, API entitlements and npm distribution are outside this package.

External routes remain opt-in with their existing maturity and permission checks. Live Windows evidence covers Codex, single-agent Antigravity, and OpenCode and managed clients using one local llama.cpp server. The Linux and macOS jobs exercise offline scenarios. Kiro, standalone Copilot, Ollama, LM Studio, direct API credentials and private HTTPS require separate live qualification. FreeLLMAPI, unresolved Hermes profiles and Antigravity delegation remain suspended.

Keep published candidates immutable. Compare both SHA-256 values across all six jobs for the exact commit and independently verify any downloads after publication. Retest any changed commit.

## Windows qualification

18–19 December 2026

Windows x64 with Node 26.4.0 passed type checking, 142 offline tests including 76 adapter contract cases, and the offline Edge journey. The npm audit reported zero known vulnerabilities, 19 verified registry signatures and 14 verified attestations for this installation. Release metadata checks covered 44 lockfile entries.

| Check | Result |
| --- | --- |
| Upgrade from [rc.1](https://github.com/adwaith620/HEPHAESTUS/commit/7146afd3de76dee6a7af08456c3413bb6055e41c) | Verified the archive against Git and created disposable state with the extracted candidate. Restored snapshots made by both versions. Compared the agent, task, events, workflow messages, Studio team, two approved revisions and Markdown. Source databases and note bytes were unchanged. |
| Native agents | Codex gpt-6.3-astra and Antigravity gemini-4-hydrogen at low effort passed fresh and resumed streamed replies, both approved revisions, refusal of an unapproved edit and rollback checks. |
| Local inference | OpenCode ACP, managed llama.cpp and managed custom passed streaming, exact selection, session recall and cancellation after first text. All three used the same Qwen3-4B-Instruct-2507 deployment. After shutdown the local profile reported ENDPOINT_UNAVAILABLE. |
| Consultation | Each of those three worker routes passed delegation, mid-task consultation with Codex, resumption, report and separate Codex review. No external Antigravity delegation. |
| Live Studio | Edge with Codex passed agent registration, team setup, rejection and approval of memory, history, chat routing, workflow handoff, report replay and mobile navigation. |

These local results supplement the [Phase 8 report](PHASE_8_REPORT.md). Check the Actions run for the exact commit separately. No account or provider settings need to change to install the offline package.

## Windows live record · 17 December 2026

During rc.2 preparation, Codex and Antigravity passed fresh and resumed turns, shared retrieval across two revisions, mid-task consultation, independent review and the Edge Studio workflow. Claude Code via the gateway and OpenCode via ACP passed session recall. Both HTTP profiles passed the streaming and exact reply checks with gemini-3.5-flash-lite on one local FreeLLMAPI gateway. These results cover only the tested profiles on Windows. Linux and macOS CI exercises browser and protocol fixtures without provider accounts.

## Windows live record · 16 December 2026

Node 26.4.0 ran fresh and resumed Codex and Antigravity turns, shared revision retrieval, an Advisor–Worker consultation with independent review, and the Edge Studio journey including memory, chat, workflow replay and mobile navigation. All passed. The 94 offline tests also passed on Node 24.24.0.

Claude Code via the local gateway and OpenCode via ACP passed native recall. Hermes passed a fresh turn, timed out on recall, then passed both turns on a new test with the same profile. The two HTTP profiles exercised the same local FreeLLMAPI endpoint. The original Gemini Flash requests encountered a provider error after 60 seconds and a quota error. Requests for gpt-oss-20b failed the exact selection check. Separate explicit gemini-3.5-flash-lite tests passed streaming, reported model and exact output for both profiles. No automatic fallback was used. The [provider record](providers.md#verification-record) describes the scope and limitations. Live vendor behavior on Linux and macOS remains unverified.
