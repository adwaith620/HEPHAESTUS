# Phase 5 provider guide

Install dependencies with `npm ci --ignore-scripts` and use a trusted shell and workspace. Each integration is optional. Native logins, gateways and account terms remain under your control. Check the [security boundaries](../SECURITY.md) before sending prompts, files or shared notes. Discovery can contact an endpoint or create an empty native session.

| Adapter | Provider | How to select a model | Session support |
| --- | --- | --- | --- |
| `claude` | `configured` | Operator list checked against native CLI reports | Claude Code resume |
| `claude` | `freellm` | Local gateway catalog and native CLI reports | Claude Code resume |
| `hermes` | `configured` | Hermes ACP catalog, including provider-qualified IDs | As advertised by Hermes |
| `acp` | Local profile name | ACP session configuration | As advertised by the peer |
| `openai-compatible` | API profile name, including `freellm` | Endpoint model list | Stateless text |

## Choose and register

Configure the selected integration below. Run its discovery command and copy an exact model ID into a private JSON file. Do not include an endpoint, command or credential in this file. For example, save one of these objects as `agent.json` after replacing MODEL_ID.

```json
{"name":"Sentinel","adapter":"claude","provider":"freellm","model":"MODEL_ID"}
```

```json
{"name":"Scout","adapter":"hermes","provider":"configured","model":"MODEL_ID"}
```

```json
{"name":"Planner","adapter":"acp","provider":"opencode","model":"MODEL_ID"}
```

```json
{"name":"Oracle","adapter":"openai-compatible","provider":"freellm","model":"MODEL_ID"}
```

```sh
node src/cli.ts register agent.json
node src/cli.ts agents
node src/cli.ts stream NAME "Use no tools. Reply only with ready."
node src/cli.ts task TASK_ID
node src/cli.ts resume TASK_ID "Use no tools. Repeat your previous reply."
```

Use the registered name and a successful task ID. Resume requires a session-capable agent and the original workspace. [Workflows](flow.md) can use stateless APIs for independent steps. Advisor consultations require native sessions on both sides. [Memory grants](brain.md) also apply to these providers. A local endpoint can still forward prompts to remote services.

The optional JSON field `"effort":"TOKEN"` must match a listed token. Omit it to leave the default to the provider. The runtime rechecks capabilities before each dispatch. It rejects contradictory reports, including different provider prefixes, without retrying on another model. Streamed text is provisional until success. The `reported` field describes only the evidence returned by the harness or endpoint. Independent verification stays null.

## Claude Code

Install the [native CLI](https://code.claude.com/docs/en/cli-reference) and confirm it works standalone. Optionally set `HEPHAESTUS_CLAUDE` to an absolute executable path. The bridge uses print mode with partial stream-json events, stdin prompts, exact model and optional effort arguments and native resume. It restricts tools to Read, Glob and Grep, uses dontAsk, selects user settings and disables automatic MCP configuration. User hooks and native account policies still apply.

* For `configured`, provide an exact JSON model-to-efforts map in `HEPHAESTUS_CLAUDE_MODELS`, for example `{"MODEL_ID":["low","high"]}`. Use empty arrays when no effort control is confirmed. This declares what your installation supports. It cannot prove availability. The CLI must also report the selected model at runtime. Native login or the existing Anthropic environment provides authentication.
* For `freellm`, use an existing FreeLLMAPI setup with `ANTHROPIC_BASE_URL` pointing at the gateway root and `ANTHROPIC_AUTH_TOKEN` set to that gateway's own token. The bridge queries its `/v1/models` catalog and supplies the same origin and token to Claude Code. It offers no unconfirmed effort settings. Never repurpose a subscription token or a key issued for another service.

```sh
node src/cli.ts capabilities claude configured
node src/cli.ts capabilities claude freellm
```

**Support boundary.** [Anthropic's gateway documentation](https://code.claude.com/docs/en/llm-gateway) excludes non-Claude inference from its supported routing. The FreeLLMAPI profile describes observed third-party compatibility with the installed CLI. No Anthropic subscription or Claude inference is implied. Check the [Claude Code terms and policies](https://code.claude.com/docs/en/legal-and-compliance) and your gateway and upstream agreements before use.

## Hermes Agent and other ACP agents

Install and configure [Hermes ACP](https://hermes-agent.nousresearch.com/docs/user-guide/features/acp/) in the native application. Check `hermes acp --check`. Set `HEPHAESTUS_HERMES` to an absolute executable path if needed. The bridge starts `hermes acp` with the native profile. Select its full provider-qualified ID, including any punctuation. Selecting a gateway within Hermes requires a model already available to that profile.

```sh
node src/cli.ts capabilities hermes configured
node src/cli.ts capabilities hermes configured MODEL_ID
```

For a generic agent, set `HEPHAESTUS_ACP_NAME` to a JSON array with the absolute executable and each fixed argument as its own string. Use a lowercase provider name starting with a letter and containing only letters, digits and underscores. The environment suffix uses uppercase. Windows requires an actual .exe. Here is a PowerShell example for [OpenCode ACP](https://opencode.ai/docs/cli/acp/).

```powershell
$env:HEPHAESTUS_ACP_OPENCODE = ConvertTo-Json -InputObject @('C:\Tools\opencode.exe','acp','--pure') -Compress
node src/cli.ts capabilities acp opencode
node src/cli.ts capabilities acp opencode MODEL_ID
```

Commands run directly without shell interpolation. Trust the entire executable and argument list. Never put secrets or permission overrides in arguments. The process receives a limited environment. Configure credentials through the native agent. Review its tools, access policy and [provider data practices](https://opencode.ai/docs/zen/) before use.

Both integrations require ACP v1 over stdio, a selectable model in [session config options](https://agentclientprotocol.com/protocol/session-config-options) and text updates. Query the selected model to see its effort options. Legacy agents without model configuration cannot establish the selection. Permission requests are declined. A generic peer in build mode must offer plan mode to proceed. Mode checks and permission responses provide no OS isolation. The bridge uses native resume or load when advertised, ignores replayed history, requests cancellation on abort and requires end_turn.

## OpenAI-compatible endpoints and FreeLLMAPI

Use a separate environment profile per endpoint. For provider `lab`, set the following in the process that runs the CLI. Use the same naming rules as ACP. The examples are placeholders.

```powershell
$env:HEPHAESTUS_API_LAB_URL = 'https://example.org/v1'
$env:HEPHAESTUS_API_LAB_EFFORTS = '{"MODEL_ID":["low","high"]}'
node src/cli.ts capabilities openai-compatible lab
```

Supply `HEPHAESTUS_API_LAB_KEY` through a secret manager when the server requires a bearer key. The optional efforts map declares known `reasoning_effort` values per model. The base URL must support [GET /models](https://platform.openai.com/docs/api-reference/models/list) and [POST /chat/completions](https://platform.openai.com/docs/api-reference/chat/create). HTTPS is required outside loopback. Userinfo, URL queries, fragments and redirects are rejected. No endpoint is inferred from a registration or from another agent's credentials.

For [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/api/01-rest-api.md), start your gateway, verify its listener and use the reserved profile `freellm`. Set `HEPHAESTUS_API_FREELLM_URL` to the gateway API base ending in `/v1` and supply its local bearer key via `HEPHAESTUS_API_FREELLM_KEY`. Run `node src/cli.ts capabilities openai-compatible freellm`. This profile excludes known routing aliases such as auto, fusion and Claude-family selectors, skips unavailable entries and requires a model report. An ID in the catalog does not guarantee a route, quota or matching response.

The HTTP adapter requests streaming text and accepts SSE or a single JSON completion. It sends one user message, never executes tool calls and requires a normal stop. There is no generation budget imposed by the adapter. A missing model report on an ordinary profile stays unknown. HTTP 401, 403 and 429 return AUTH_REQUIRED, PERMISSION_DENIED and QUOTA_EXHAUSTED. Provider error bodies are excluded from the event log.

## Opt-in live verification

Run `npm run test:providers:live` after configuring one target. These tests use real provider quota. They register an agent, send a random code in a temporary workspace, check the exact reply, stream and model report, then discard the local test state. Native history and provider retention still apply. Only offline fixtures and local HTTP tests run in CI.

| HEPHAESTUS_LIVE | Required model variable | Profile |
| --- | --- | --- |
| claude | LIVE_CLAUDE_MODEL | LIVE_CLAUDE_PROFILE defaults to freellm |
| hermes | LIVE_HERMES_MODEL | configured |
| acp | LIVE_ACP_MODEL | LIVE_ACP_PROFILE defaults to opencode |
| freellm | LIVE_API_MODEL | freellm |
| compatible | LIVE_API_MODEL | Set LIVE_API_PROFILE |

Set the corresponding `LIVE_*_EFFORT` if needed. For native sessions, `LIVE_RESUME=yes` adds a second turn without repeating the code in the prompt. The suite has a five-minute deadline per invocation.

```powershell
$env:HEPHAESTUS_LIVE = 'acp'
$env:LIVE_ACP_MODEL = 'MODEL_ID'
$env:LIVE_RESUME = 'yes'
npm run test:providers:live
```

## Verification record

Windows live tests on 15–16 December 2026 used Node 26.4.0, disposable working directories and synthetic prompts. Each passing fresh turn included discovery, registration, dispatch, streamed text, an exact random-code reply and a matching model report. The selections below are examples from this machine. Catalog availability varies.

| Path | Reported selection | Result |
| --- | --- | --- |
| Claude Code via FreeLLMAPI | gpt-oss-20b | Fresh turn and native session recall passed |
| Hermes Agent via native ACP | Local profile with gpt-oss-20b | Fresh turn passed on 15 December |
| Hermes Agent via native ACP | Local profile with gemini-3.5-flash | Fresh turn and native session recall passed on 16 December |
| Generic ACP via OpenCode | opencode/big-pickle | Fresh turn and native session recall passed |
| FreeLLMAPI profile | gemini-3.5-flash | Streaming Chat Completions passed |
| Generic OpenAI-compatible profile | gemini-3.5-flash | Separate request to the same FreeLLMAPI endpoint passed |

The gateway also returned a provider-qualified ID for a direct gpt-oss-20b request. Hephaestus rejected that mismatch. A later Hermes run with gpt-oss-20b failed and the gateway subsequently marked the route exhausted. The Hermes Gemini run encountered upstream 503 and 429 errors before the native harness returned a reply. The bridge does not switch accounts or models. Native retries and upstream routing remain outside its control.

These tests cover the local harnesses and gateway. They establish neither first-party Anthropic or OpenAI inference nor independent proof of upstream model identity, reasoning effort or performance. Offline tests cover permission denial, cancellation, model and effort mismatches, session behavior, quota handling, HTTP redirects, fragmented streams and malformed responses.
