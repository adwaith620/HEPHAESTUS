# Native agents

Read [the current policy](PROVIDER_COMPLIANCE.md) first. For eligible individual coding sessions, declare codex/openai/chatgpt/single or codex/openai/apiKey/single to match the actual native login. For supervised Antigravity use antigravity/google/native/single. Antigravity workflow delegation is suspended. See [new ACP presets](ecosystem.md#native-presets).

Phase 2 connects to installed, signed-in Codex and Antigravity harnesses. See [Phase 5](providers.md) for Claude Code, Hermes and generic ACP. Native operations can use account quota and transmit workspace context to the selected provider. Use a trusted workspace and review [security limitations](../SECURITY.md). No sign-in token belongs in a registry file.

## Setup

Install dependencies with `npm ci --ignore-scripts`. Use your own native login and confirm that the harness works standalone. Run the following from a trusted checkout.

| Adapter / provider | Native interface | Requirements |
| --- | --- | --- |
| codex / openai | [Codex App Server](https://developers.openai.com/codex/app-server/) over stdio | A signed-in Codex CLI with model/list, thread/start, thread/resume and turn/start support. Check `codex login status`. Use the OpenAI provider. |
| antigravity / google | [Antigravity CLI ACP](https://antigravity.google/docs/cli/acp/) over stdio | Native agy with ACP v1 and [session configuration](https://agentclientprotocol.com/protocol/session-config-options). Check `agy acp --help` and complete sign-in using the official CLI if necessary. |

Hephaestus searches absolute PATH entries and also checks `~/.gemini/bin` for agy. Set `HEPHAESTUS_CODEX` or `HEPHAESTUS_AGY` to an absolute executable path if needed. Windows requires the actual .exe, including for npm installations with a .cmd shim. Do not set these variables from untrusted project files.

```sh
node src/cli.ts capabilities codex openai
node src/cli.ts capabilities antigravity google
node src/cli.ts capabilities antigravity google MODEL_ID
```

Replace MODEL_ID with a listed ID. Antigravity exposes effort options for the active model. Query each model separately. Discovery initializes a new ACP session, which may leave an empty entry in native history. Codex enumerates model pages. A listed model does not guarantee available quota.

Create a local JSON file per agent, replacing the placeholder values with exact tokens from discovery. Omit effort to use the harness default. No automatic model or effort fallback is implemented.

```json
{"name":"AtlasNative","adapter":"codex","provider":"openai","model":"MODEL_ID","effort":"EFFORT"}
```

```json
{"name":"ForgeNative","adapter":"antigravity","provider":"google","model":"MODEL_ID","effort":"EFFORT"}
```

```sh
node src/cli.ts register atlas-local.json
node src/cli.ts register forge-local.json
node src/cli.ts stream AtlasNative "Use no tools. Reply only with ready."
node src/cli.ts run ForgeNative "Use no tools. Reply only with ready."
node src/cli.ts resume TASK_ID "Use no tools. Repeat your last reply."
```

Use the successful task's id for TASK_ID. Run from the same canonical directory with the same state directory. A normal run starts a fresh session. Resume continues the current native history, even when the supplied task is an older turn. SQLite serializes resume claims for the same agent and session. After an abrupt CLI exit, inspect the native session and run `recover` before retrying.

The `stream` command writes JSON Lines with text deltas and a final result. Deltas are provisional and may precede a failed or cancelled result. Always check the terminal state. A dash in place of the prompt reads stdin. Ctrl+C requests cancellation. Hephaestus never invokes a shell to interpret prompts.

## Behavior and evidence

* Codex requests read-only execution with on-request approvals. It checks the returned provider, sandbox, thread model and requested effort before sending a turn. It sends the same selection on turn/start and treats a reroute notification as failure. Only the current turn's assistant message deltas are streamed.
* Antigravity runs `agy acp --sandbox` using the official [TypeScript SDK](https://github.com/agentclientprotocol/typescript-sdk). It checks returned model and thought level after selection, uses session/resume or the advertised session/load fallback and ignores replayed history. A successful turn needs end_turn. Hephaestus declines permission prompts. The native CLI's terminal sandbox is not a universal read-only filesystem.
* Both use native settings and authentication. Respect [OpenAI terms](https://openai.com/policies/terms-of-use/), [Antigravity terms](https://antigravity.google/terms/) and applicable account agreements. No OAuth export, proxy, account switching or quota workaround is involved. The process environment excludes API keys by default. Custom environment-only authentication is outside this version.
* `reported` records native **configuration** evidence. It cannot attest to the underlying inference system. `verified` stays null. Standalone tasks omit prompt and output text. [Workflows](flow.md) persist final agent outputs and messages in SQLite. Native agents may retain both. Task JSON adds optional sessionId, workspace hash and resumedFrom fields. Back up the state directory before upgrading. Older strict readers may reject newer records.
* Missing binaries, known authentication and quota failures, permission denials and early exits produce bounded error codes. Unknown native errors are redacted. Setup has a 45-second deadline. The bridge sets no token or generation time limit. On cancellation it attempts turn/interrupt or session/cancel before closing stdin and stopping an unresponsive child. External work may continue.

## Live tests

Each selected adapter consumes two live turns. These tests run in an empty temporary working directory with separate disposable SQLite state. They send no repository files intentionally. The harness may load its own global instructions or extensions. The suite imposes a three-minute deadline per agent. It never runs in GitHub Actions.

PowerShell example after discovering both model IDs and effort tokens:

```powershell
$env:HEPHAESTUS_LIVE = 'both'
$env:LIVE_CODEX_MODEL = 'CODEX_MODEL_ID'
$env:LIVE_CODEX_EFFORT = 'CODEX_EFFORT'
$env:LIVE_ANTIGRAVITY_MODEL = 'ANTIGRAVITY_MODEL_ID'
$env:LIVE_ANTIGRAVITY_EFFORT = 'ANTIGRAVITY_EFFORT'
npm run test:live
```

On macOS or Linux export the same environment variables. Select `codex` or `antigravity` instead of `both` to exercise just one harness.

## Verification record

On 14 December 2026 the Windows live suite passed with Node 26.4.0. Test selections below came from local discovery. They are not product defaults.

| Harness | Model and effort reported by the harness | Fresh turn | Resumed turn |
| --- | --- | --- | --- |
| Codex 0.177.4 | gpt-6.3-astra, low | Passed | Passed |
| Antigravity CLI 1.5.30 | gemini-4-hydrogen, low | Passed | Passed |

Each first turn streamed and returned a new random 64-bit hex value. A new harness process received the second prompt without that value and returned the same value in the same session. The final run reopened SQLite before each turn. Assertions checked both responses, streamed text and configuration metadata. Cancellation, denials, quota errors, provider rerouting and failure injection were tested with offline protocol peers. No live destructive action, exhaustion test or independent inference benchmark was performed.
