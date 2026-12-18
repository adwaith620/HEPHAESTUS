# Installation, recovery and release

The [Phase 8 source candidate](https://github.com/adwaith620/HEPHAESTUS/releases/tag/v0.8.0-rc.1) is v0.8.0-rc.1. Follow the [current restrictions](PROVIDER_COMPLIANCE.md) and [verification report](PHASE_8_REPORT.md). The Windows records at the end describe earlier builds. Use a backup and a new state directory when testing an older reader. New fields in existing JSON records can be rejected by older strict readers.

## Install from source

Use Git, npm and Node 24.12+ or 26.4+ within those major versions. Use a current security patch. The CLI uses [Node SQLite](https://nodejs.org/api/sqlite.html) and runs TypeScript directly. No global npm install, account, browser download or native agent is required for the offline CLI.

```sh
git clone https://github.com/adwaith620/HEPHAESTUS.git
cd HEPHAESTUS
git checkout --detach v0.8.0-rc.1
npm run setup
npm run doctor
npm run verify
npm run studio
```

On Windows use `npm.cmd` if PowerShell blocks npm scripts. For an extracted candidate start in its top-level directory at the setup step. To reproduce a particular build check out the full commit recorded in its inventory. Setup replaces local node_modules with a locked installation including development and optional platform dependencies. Lifecycle scripts are disabled. It smoke tests the mock CLI, SQLite and esbuild in temporary state. A missing esbuild binary usually warrants checking whether npm omitted optional packages. Never copy node_modules between platforms.

Doctor checks the core database format and integrity if present and reports executable discovery. A missing optional agent is fine. Discovery alone cannot confirm authentication, access or model availability. See the [offline walkthrough](../README.md#run-locally), [native setup](native.md), [other providers](providers.md) and [Studio guide](studio.md).

## Upgrade and recover

1. Keep your prior checkout and state. Install the new code in a separate trusted directory. Stop Studio, native runs, CLI writers, MCP and vault editors before snapshotting. Do not run backup against a live store. A snapshot covers two databases separately.
2. From the candidate, point `HEPHAESTUS_HOME` to the existing private absolute state directory, or leave it unset for `~/.hephaestus`. Select your existing vault with `HEPHAESTUS_VAULT`. Otherwise the local StudioVault is included if present. Back up each separately if you use multiple vaults. Review the returned vault flag and note count.
3. Choose new absolute backup and restore paths under an existing private parent outside all workspaces. The commands refuse existing targets. The following examples use the default home and local StudioVault in a fresh shell. Change the destination names on subsequent runs.

PowerShell

```powershell
node src/cli.ts backup "$HOME/heph-snapshot"
node src/cli.ts restore "$HOME/heph-snapshot" "$HOME/heph-restored"
$env:HEPHAESTUS_HOME = "$HOME/heph-restored"
npm.cmd run doctor
node src/cli.ts agents
```

macOS or Linux

```sh
node src/cli.ts backup "$HOME/heph-snapshot"
node src/cli.ts restore "$HOME/heph-snapshot" "$HOME/heph-restored"
export HEPHAESTUS_HOME="$HOME/heph-restored"
npm run doctor
node src/cli.ts agents
```

If a vault was included, select the restored `StudioVault` inside the new home for CLI memory and Studio. Replace any old `HEPHAESTUS_VAULT` value in this shell before starting Studio. Verify `tasks`, `flow list`, `brain history NOTE_ID` and relevant Markdown. Core schema 1 migrates to 2 on normal open. The ledger stays at version 1. Workspace identity uses canonical directory paths, so use the original working directory to inspect workspace-scoped UI history. Review native account and reader grants separately.

Backups use SQLite [VACUUM INTO](https://www.sqlite.org/lang_vacuum.html) and a final manifest with SHA-256 hashes. Restore checks hashes and database integrity and reconstructs approved Markdown from the revision ledger. Forgotten history remains in that ledger. Back up unrelated Obsidian files, plugins, native sessions and provider configuration separately. Keep snapshots encrypted or access-controlled. Hashes detect corruption only. Never restore an untrusted directory.

If a snapshot fails, discard the incomplete destination after review and choose a fresh path. Check for active owners before `recover` and `flow show ID`, reconcile pending notes using `brain recover ID`, and review external edits before adoption. Never force a schema downgrade. To roll back, stop all clients and select the old checkout and untouched home and vault. Reconcile any later writes manually. Removing a checkout removes its installed tooling. State and vaults persist separately.

## Verify source artifacts

Start in an independently trusted, clean checkout of the exact release commit. Install with `npm run setup`. Put the three matching hephaestus-VERSION files from GitHub Releases in `dist`. Run `npm run release:verify` before extraction. This read-only operation checks the SHA-256 file, recomputes the inventory from the checked-out lockfile and compares the decompressed source archive byte for byte with Git's tar output. A changed Git archiver or local export settings may require investigation. Never run prepare or rehearse over downloads you intend to check. Both commands replace local artifacts for the current version.

The trusted commit is the reference point. A self-consistent checksum file alone does not authenticate the publisher. Keep the original downloads and investigate any discrepancy before using the archive.

## Qualification checklist

* Inspect the exact commit in [Actions](https://github.com/adwaith620/HEPHAESTUS/actions/workflows/ci.yml). Require all six jobs, Node 24 and 26 on Windows, Linux and [macOS Intel](https://docs.github.com/en/actions/reference/runners/github-hosted-runners). Each job installs, verifies, runs Studio in headless Chrome with the offline adapter, checks metadata, rehearses source installation and benchmarks. A queued or cancelled job supplies no platform evidence.
* Recheck `npm audit`, `npm audit signatures`, [licensing and security](audit.md), manual source and screenshot review, and the [changelog](../CHANGELOG.md). Rehearse migration with disposable state. Review [performance](performance.md) and repeat the [browser test](studio.md#verification).
* With separate live authorization, follow the agent guides and run `test:live`, `test:brain:live`, `test:flow:live`, `test:providers:live` for each profile and `test:studio` via npm. Live inference consumes quota. Keep tokens and raw transcripts out of CI.
* From a clean trusted Git checkout run `npm run release:check` for metadata and `npm run release:prepare` for a source archive, dependency inventory and SHA-256 file in dist. Review changes if an unexpected file, license or credential pattern stops packaging. Run `npm run release:rehearse` with Git and tar to build twice, verify identical local checksums, extract, install and run the suite from the archive. Byte identity across Git or compression versions is unproven.
* Keep the npm package private. No command uploads, signs, tags or publishes artifacts. Resolve naming, review platform and provider gaps, establish artifact provenance and obtain explicit release approval before distribution.

## First stable source release

Keep published release candidates immutable. After resolving the [name review](audit.md#naming-and-release-decision), choose a stable version, update package and lock versions together, add an exact changelog heading and update the README. Retest the resulting commit using the checklist above. Changing the version changes the runtime identifier, inventory and source archive. Never rename an earlier candidate's files for promotion. Compare all six build hashes and independently verify the final downloads against the approved commit.

## Windows live record · 17 December 2026

During rc.2 preparation, Codex and Antigravity passed fresh and resumed turns, shared retrieval across two revisions, mid-task consultation, independent review and the Edge Studio workflow. Claude Code via the gateway and OpenCode via ACP passed session recall. Both HTTP profiles passed the streaming and exact reply checks with gemini-3.5-flash-lite on one local FreeLLMAPI gateway. These results cover only the tested profiles on Windows. Linux and macOS CI exercises browser and protocol fixtures without provider accounts.

## Windows live record · 16 December 2026

Node 26.4.0 ran fresh and resumed Codex and Antigravity turns, shared revision retrieval, an Advisor–Worker consultation with independent review, and the Edge Studio journey including memory, chat, workflow replay and mobile navigation. All passed. The 94 offline tests also passed on Node 24.24.0.

Claude Code via the local gateway and OpenCode via ACP passed native recall. Hermes passed a fresh turn, timed out on recall, then passed both turns on a new test with the same profile. The two HTTP profiles exercised the same local FreeLLMAPI endpoint. The original Gemini Flash requests encountered a provider error after 60 seconds and a quota error. Requests for gpt-oss-20b failed the exact selection check. Separate explicit gemini-3.5-flash-lite tests passed streaming, reported model and exact output for both profiles. No automatic fallback was used. The [provider record](providers.md#verification-record) describes the scope and limitations. Live vendor behavior on Linux and macOS remains unverified.
