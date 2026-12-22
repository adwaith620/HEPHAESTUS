# Installation, recovery and release

## TALOS 0.9.0

This checkout prepares the first stable TALOS **source** release. The supported target is a single trusted operator with a local registry and vault. Follow the [operator guide](TALOS.md) and [provider policy](PROVIDER_COMPLIANCE.md). The published [Phase 9 prerelease](https://github.com/adwaith620/TALOS/releases/tag/v0.9.0-rc.1) stays pinned to [fbfd175](https://github.com/adwaith620/TALOS/commit/fbfd1750922b8fd0bc871890d8dc57023eee933e). Use its original verifier for its files. Version metadata in a checkout does not imply publication. Consult [GitHub Releases](https://github.com/adwaith620/TALOS/releases) for available artifacts.

### Changes since the candidate

- Each saved project configuration has a new revision. Reverting the visible fields cannot restore old MCP access. Saving from Studio stops remote jobs and the listener. Enable it again and pair new clients. CLI edits invalidate prior pairings, so also disable and re-enable the listener to stop any active remote jobs.
- A workflow retry requires the original project settings. Start a fresh workflow after changing grants. For a tracked workflow created in the candidate, keep its timeline and start a new run on 0.9.0. A selected vault that differs from the tracked vault blocks dispatch. Disable tracking before moving to another vault and explicitly enable it again afterwards.
- Clear discovery cancels the effect of outstanding checks. Restoring a snapshot preserves named profile bindings and manual labels, clears cached discovery, pending checks and routing approvals, and disables project tracking. Review profiles and permissions again before use.
- The setup and release checks include desktop launchers, both command aliases and executable modes. A source install includes the optional Windows tray controller. It changes no login settings.

### Upgrade rehearsal

Use a separate clean checkout of the candidate commit. Verify the three candidate files with its verifier, extract the named archive in a private directory and run setup there. From the 0.9.0 checkout with dependencies installed, run

```sh
node test/upgrade.mjs "/absolute/path/to/talos-0.9.0-rc.1"
```

This command executes code from the supplied directory. Use only verified source. It creates disposable RC data including an external vault, profile, team, task, workflow, checkpoint and two personal revisions. It restores snapshots made by both versions into separate homes and checks original bytes, retained history, cleared permissions, fresh discovery and a new checkpoint. Real user state is not needed. For operator data, follow [upgrade and recovery](#upgrade-and-recover).

### Verification scope

On Windows x64 the preparation build passed the following checks.

| Check | Local result |
| --- | --- |
| Node 24.24.0 and 26.4.0 | Type checking, 160 tests, Edge automation, metadata and both upgrade paths passed on each runtime. Node 24 used a clean locked installation. Node 26 passed the 77 overlapping adapter contract tests separately. |
| MCP and Qwen through llama.cpp | The official client discovered 17 tools. Bearer and local HTTPS/OAuth modes passed reconnect, follow-up, handover, a dependent two-step workflow, report retrieval, synthetic memory approval and revocation. A different OAuth subject was denied. |
| Provider isolation | Two synthetic private profiles issued concurrent requests to a loopback test server, resumed their own histories and rejected resumption after a key change. |
| Packaging | The 44 locked component records match the candidate. The version changed without adding or upgrading dependencies. The current test scope does not include a fresh online registry audit. |

The [Phase 9 report](PHASE_9_REPORT.md) records earlier native client evidence. Current qualification uses local integrations and [GitHub Actions](https://github.com/adwaith620/TALOS/actions/workflows/ci.yml). Check all six jobs against the exact source commit before tagging. Compare both archive and inventory hashes across jobs. Do not reuse a candidate archive or rename the files.

Hosted ChatGPT and Claude clients, real concurrent proprietary accounts, paid endpoints, external tunnels, OS credential provisioning and signed platform installers have no stable qualification here. The opt-in loopback gateway is for local testing under explicit scopes. Keep the administrative UI private. No hosted service, credentials, model weights or proprietary binaries ship in the source archive.

## Windows installer

Download the x64 setup executable and its matching `.exe.sha256` from [TALOS releases](https://github.com/adwaith620/TALOS/releases). Compare `Get-FileHash .\TALOS-<version>-windows-x64-setup.exe` with the first field of the checksum file, substituting the version. The setup and launcher are unsigned. Windows may warn about the publisher. A matching checksum verifies file integrity only.

Setup installs for the current user on Windows 10 build 19045 or later. Open TALOS Studio from Start. The bundled Node.js runtime and production modules work offline without adding anything to PATH. Try the Offline mock first. Shut down in Settings before upgrading or uninstalling. The stable, beta and RC channels have separate shortcuts, installation IDs and data under `%LOCALAPPDATA%\TALOS\Stable`, `Beta` and `RC` respectively. Uninstall through Settings → Apps. The State and Workspace directories remain available.

### Build and test

Use a clean Git checkout on Windows x64 with PowerShell 7.2+, Git, supported Node.js and npm, Visual Studio C++ x64 build tools and the Windows SDK. Run `npm.cmd run windows:build`. The script packages the HEAD archive, verifies pinned Node.js and portable Inno Setup inputs, installs locked production modules with lifecycle scripts disabled, prepares Studio and compiles the launcher. The executable and checksum go to `dist/windows/`. Build timestamps can change the digest. For a local input cache pass `-- -ToolCache C:\path\to\inputs` containing node.exe, NODE-LICENSE.txt and inno.exe with the exact hashes in [build.ps1](../packaging/windows/build.ps1). npm still needs its package cache or registry access.

For a beta build of 0.9.0, use `npm.cmd run windows:build -- -Tag v0.9.0-beta.2`. On a disposable Windows account run `pwsh -NoProfile -File packaging/windows/smoke.ps1 -Tag v0.9.0-beta.2` with the same tag. Omit the tag on both commands to use the package version. The test installs into a temporary directory, checks real shortcuts and version metadata, starts and stops Studio twice without system Node, runs Atlas offline and verifies uninstall preserves its database.

### Release automation

[Windows installer](https://github.com/adwaith620/TALOS/actions/workflows/windows-installer.yml) builds and tests on main pushes, manual runs and [published GitHub releases](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#release). Publish a reviewed tag containing the workflow through GitHub Releases. Use `vX.Y.Z` for stable or mark `vX.Y.Z-beta.N` and `vX.Y.Z-rc.N` as prereleases. The package version must equal the tag without v or its numeric base. Use positive prerelease numbers and keep all four version components within 0–65535.

Only publication triggers attachment of the tested setup and its SHA-256 file. The upload job checks the release ID, tag commit and checksum, refuses existing filenames and compares the uploaded digests. Review the run and both downloads. If interrupted, inspect the existing assets before retrying. Build artifacts are available for 14 days. Source archives and dependency inventories still follow the separate verification procedure below.

Releases created by another workflow using [GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token) may skip the release trigger. For these or [immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases), dispatch the build on the intended tag, check the commit and attach the verified files to the draft before publishing. Published immutable assets cannot be replaced.

## Install from source

Use Git, npm and Node 24.12+ or 26.4+ within those major versions. Use a current security patch. The CLI uses [Node SQLite](https://nodejs.org/api/sqlite.html) and runs TypeScript directly. No global npm install, account, browser download or native agent is required for the offline CLI.

```sh
git clone https://github.com/adwaith620/TALOS.git
cd TALOS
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

* Inspect the exact commit in [Actions](https://github.com/adwaith620/TALOS/actions/workflows/ci.yml). Require all six jobs, Node 24 and 26 on Windows, Linux and [macOS Intel](https://docs.github.com/en/actions/reference/runners/github-hosted-runners). Each job installs, verifies, runs Studio in headless Chrome with the offline adapter, checks metadata, rehearses source installation and benchmarks. A queued or cancelled job supplies no platform evidence.
* Recheck `npm audit`, `npm audit signatures`, [licensing and security](audit.md), manual source and screenshot review, and the [changelog](../CHANGELOG.md). Rehearse migration with disposable state. Review [performance](performance.md) and repeat the [browser test](studio.md#verification).
* With separate live authorization, follow the agent guides and run `test:live`, `test:brain:live`, `test:flow:live`, `test:providers:live` for each profile and `test:studio` via npm. Live inference consumes quota. Keep tokens and raw transcripts out of CI.
* From a clean trusted Git checkout run `npm run release:check` for metadata and `npm run release:prepare` for a source archive, dependency inventory and SHA-256 file in dist. Review changes if an unexpected file, license or credential pattern stops packaging. Run `npm run release:rehearse` with Git and tar to build twice, verify identical local checksums, extract, install and run the suite from the archive. Byte identity across Git or compression versions is unproven.
* Keep the npm package private. No command uploads, signs, tags or publishes artifacts. Record the source commit and all platform results. Obtain explicit release approval before distribution.

## Scope of v0.8.0

The following historical evidence applies only to that build.

The stable target is a single-operator local source installation from [this repository](https://github.com/adwaith620/TALOS). It covers Core, Studio, explicit Markdown memory, workflow orchestration, the offline adapter and the policy checks for integrations. See the [distribution decision](audit.md#naming-and-release-decision) and [provider matrix](matrix.md). Native executables, models, API entitlements and npm distribution are outside this package.

External routes remain opt-in with their existing maturity and permission checks. Live Windows evidence covers Codex, single-agent Antigravity, and OpenCode and managed clients using one local llama.cpp server. The Linux and macOS jobs exercise offline scenarios. Kiro, standalone Copilot, Ollama, LM Studio, direct API credentials and private HTTPS require separate live qualification. FreeLLMAPI, unresolved Hermes profiles and Antigravity delegation remain suspended.

Keep published candidates immutable. Compare both SHA-256 values across all six jobs for the exact commit and independently verify any downloads after publication. Retest any changed commit.

## Windows qualification

18–19 December 2026

Windows x64 with Node 26.4.0 passed type checking, 142 offline tests including 76 adapter contract cases, and the offline Edge journey. The npm audit reported zero known vulnerabilities, 19 verified registry signatures and 14 verified attestations for this installation. Release metadata checks covered 44 lockfile entries.

| Check | Result |
| --- | --- |
| Upgrade from [rc.1](https://github.com/adwaith620/TALOS/commit/7146afd3de76dee6a7af08456c3413bb6055e41c) | Verified the archive against Git and created disposable state with the extracted candidate. Restored snapshots made by both versions. Compared the agent, task, events, workflow messages, Studio team, two approved revisions and Markdown. Source databases and note bytes were unchanged. |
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
