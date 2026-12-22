# TALOS

**Many minds. One machine.**

TALOS is a local-first project for coordinating independently installed AI agents. The goal is to let people choose each agent's native harness, provider, model and reasoning settings while retaining control of their data.

**TALOS 0.9.0 · stable source preparation** · [Release checks](docs/release.md#talos-090) · [Setup and migration](docs/TALOS.md) · [Phase 9 report](docs/PHASE_9_REPORT.md) · [Progress](docs/PHASE_9_PROGRESS.md). No affiliation with Talos Linux or Cisco Talos.

**Windows x64** · [Download the beta installer](https://github.com/adwaith620/TALOS/releases/tag/v0.9.0-beta.1) or check [all releases](https://github.com/adwaith620/TALOS/releases). The unsigned setup includes a private Node.js runtime. See [Windows installation and checksums](docs/release.md#windows-installer).

With Node 24.12+ or 26.4+ in the corresponding major version, run these from a trusted checkout. Setup replaces the local dependency directory using the lockfile.

```sh
npm run setup
npm run doctor
npm run studio
```

On Windows you can also double-click **TALOS.cmd** after setup. On any supported system use `npm run desktop` to open your browser automatically.

Open the private launch link printed in the terminal. Use **Agents → New agent → Offline mock** to try Studio without a provider account. [Open the Studio guide](docs/studio.md).

![TALOS Studio workflow designer](docs/studio.png)

Open **Agents → Catalogue** or run `node src/cli.ts policies`. Review [provider restrictions](docs/PROVIDER_COMPLIANCE.md) and [current verification](docs/matrix.md) before enabling any external connection. Each permitted account and execution mode requires an explicit launcher declaration. FreeLLMAPI and unresolved gateway profiles, including configured Hermes, are suspended.

Use the [native and API setup guide](docs/providers.md) for Claude Code, [pinned ACP clients and managed local inference](docs/ecosystem.md) or [build a reviewed adapter](docs/sdk.md). See [troubleshooting](docs/troubleshooting.md) for blocked settings and sessions.

Assign an advisor, let a worker consult it mid-task and resume both native sessions. Run parallel steps, request a separate review and inspect the saved reports. [Run a workflow](docs/flow.md).

Keep approved notes in a local Markdown vault, control which agents can read them and restore earlier revisions. [Set up shared memory](docs/brain.md).

Run Codex through App Server or use Antigravity through ACP for supervised individual tasks. Discover models, select reasoning effort, stream a response and resume the native session across restarts. [Set up native agents](docs/native.md) or start with the offline walkthrough below.

## Run locally

For Phase 9 use this local directory and start at the setup step. The clone commands retrieve the current GitHub version. Use Git, npm and a maintained [Node.js](https://nodejs.org/en/download) 24 or 26 release (minimum 24.12 or 26.4 respectively). The offline walkthrough needs no API key, vault or agent account. Install dependencies once. All commands below work from the checkout.

```sh
git clone https://github.com/adwaith620/TALOS.git
cd TALOS
npm run setup
npm run verify
node src/cli.ts capabilities mock offline
node src/cli.ts register examples/atlas.json
node src/cli.ts register examples/forge.json
node src/cli.ts agents
node src/cli.ts run Atlas "Check this local task"
node src/cli.ts tasks
node src/cli.ts flow run examples/parallel.json
```

The single-agent command returns a task and a mock receipt. The parallel example runs two mock workers and a third step that receives both results. Copy the single task's `id` into the next commands in place of `TASK_ID`.

```sh
node src/cli.ts task TASK_ID
node src/cli.ts events TASK_ID
```

A successful run records `queued → running → succeeded`. This confirms that the adapter finished. The `verified` field remains null. Change the effort in a copy of [Atlas](examples/atlas.json) to an unsupported value and registration will return `UNSUPPORTED_EFFORT`. Names are case-insensitive and survive restarts, so register each name once.

## Operate the CLI

* Run `node src/cli.ts help` for the full command list. Most commands emit JSON. `stream` emits JSON Lines, memory edits use an interactive preview and `brain mcp` uses stdio. Usage errors exit 2, failures exit 1 and aborted runs exit 130.
* Use `node src/cli.ts run Forge -` to read a prompt from stdin. Command-line arguments can appear in shell history.
* New installations use `~/.adwaith620-talos/core.sqlite`. Existing installations can keep `~/.adwaith620-hephaestus` or `~/.hephaestus`. If several homes exist, select your registry with an absolute, private `TALOS_HOME` outside repositories and synced vaults. [Upgrade and recovery](docs/release.md#upgrade-and-recover).
* Run `node src/cli.ts recover` after a crash. It marks abandoned tasks interrupted when the local owner process is known to have exited. It never retries a task. Use `tasks` to inspect the result.
* The registry stores names and selection metadata. Studio also stores explicitly saved workflow instructions and team settings. The event log stores transitions and error codes. Standalone task records omit prompt and output text. Tracked project logs can include report excerpts. Remote jobs store bounded results in the private database. **Workflow reports store agent outputs in plaintext** and can contain sensitive context. Native agents maintain their own history. Tasks can contain native session identifiers and a hash of the workspace path. Read the [security model](SECURITY.md) before adding adapters.

## Engineering guide

| Question | Reference |
| --- | --- |
| How do I upgrade, back up or restore local data? | [Release guide](docs/release.md) |
| What changed and which licenses apply? | [Changelog](CHANGELOG.md) and [third-party notices](THIRD_PARTY_NOTICES.md) |
| How do I connect a CLI, ACP agent or API? | [Provider guide](docs/providers.md) |
| How do I orchestrate agents or retry a failed step? | [Workflow guide](docs/flow.md) |
| How do I share and revise Markdown notes? | [Shared AI Brain](docs/brain.md) |
| What is installed and what still needs proof? | [Integration feasibility](docs/feasibility.md) |
| How do task states, protocols and event logs fit together? | [Architecture](docs/architecture.md) |
| Why TypeScript, SQLite and a single package? | [Decision records](docs/decisions.md) |
| How do I implement and test an adapter? | [Adapter contract](docs/adapters.md) |
| What will count as a live milestone? | [Roadmap and acceptance criteria](docs/roadmap.md) |

See [Contributing](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Source is licensed under [Apache-2.0](LICENSE).
