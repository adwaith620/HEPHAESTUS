# Hephaestus

**Many minds. One forge.**

Hephaestus is a local-first project for coordinating independently installed AI agents. The goal is to let people choose each agent's native harness, provider, model and reasoning settings while retaining control of their data.

**Phase 1 · Offline foundation.** Register named agents, discover capabilities, run individual mock tasks and inspect their history across restarts. The only adapter is a deterministic mock. It returns a byte count and never calls a model. Native harnesses, shared memory, multi-agent workflows and Studio are [planned](docs/roadmap.md).

## Run locally

Use Git, npm and a maintained [Node.js](https://nodejs.org/en/download) 24 or 26 release (minimum 24.12 or 26.4 respectively). No API key, vault, account or global tool installation is required. Install dependencies once. All commands below work from the checkout.

```sh
git clone https://github.com/adwaith620/HEPHAESTUS.git
cd HEPHAESTUS
npm ci --ignore-scripts
npm run verify
node src/cli.ts capabilities mock offline
node src/cli.ts register examples/atlas.json
node src/cli.ts register examples/forge.json
node src/cli.ts agents
node src/cli.ts run Atlas "Check this local task"
node src/cli.ts tasks
```

The run returns a task and a mock receipt. Copy the task's `id` into the next commands in place of `TASK_ID`.

```sh
node src/cli.ts task TASK_ID
node src/cli.ts events TASK_ID
```

A successful run records `queued → running → succeeded`. This confirms that the adapter finished. The `verified` field remains null. Change the effort in a copy of [Atlas](examples/atlas.json) to an unsupported value and registration will return `UNSUPPORTED_EFFORT`. Names are case-insensitive and survive restarts, so register each name once.

## Operate the CLI

* Run `node src/cli.ts help` for the full command list. Commands emit JSON except help. Usage errors exit 2, failures exit 1 and aborted runs exit 130.
* Use `node src/cli.ts run Forge -` to read a prompt from stdin. Command-line arguments can appear in shell history.
* State lives in `~/.hephaestus/core.sqlite`. Set `HEPHAESTUS_HOME` to an absolute, private local directory for a separate registry. Keep it outside repositories and synced vaults.
* Run `node src/cli.ts recover` after a crash. It marks abandoned tasks interrupted when the local owner process is known to have exited. It never retries a task. Use `tasks` to inspect the result.
* The registry stores names and selection metadata. The event log stores transitions and error codes. Prompts and output text are transient. Read the [security model](SECURITY.md) before adding adapters.

## Engineering guide

| Question | Reference |
| --- | --- |
| What is installed and what still needs proof? | [Integration feasibility](docs/feasibility.md) |
| How do task states, protocols and event logs fit together? | [Architecture](docs/architecture.md) |
| Why TypeScript, SQLite and a single package? | [Decision records](docs/decisions.md) |
| How do I implement and test an adapter? | [Adapter contract](docs/adapters.md) |
| What will count as a live milestone? | [Roadmap and acceptance criteria](docs/roadmap.md) |

See [Contributing](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Source is licensed under [Apache-2.0](LICENSE).
