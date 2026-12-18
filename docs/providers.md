# Provider connections

Start with the [operator declaration](PROVIDER_COMPLIANCE.md), [current matrix](matrix.md) and [setup guide](ecosystem.md). Review the runtime, task, account, endpoint, organizational approval and model license before granting either single or workflow use. Check `node src/cli.ts policies` for policy eligibility. A declaration cannot enable a pending route.

## Choose and register

For managed Ollama, configure the [local model profile](ecosystem.md#hephaestus-managed-inference). Copy [local.json](../examples/local.json), replace MODEL_ID with the exact ID and check it before registration.

```sh
node src/cli.ts capabilities managed ollama
node src/cli.ts register my-local.json
node src/cli.ts agents
```

Use the launcher for secrets and paths. Agent files contain handles and settings only. The same workflow and scoped memory rules apply to every adapter. Start with memory off. Configure inference, install native clients and authenticate separately. Never add a key to source, prompts, plans or the vault.

## Claude Code

For direct API billing only, review [Anthropic's terms and CLI rules](PROVIDER_COMPLIANCE.md#evidence-and-limits), the user settings, hooks and installed binary. Use a trusted native profile without gateway, cloud overrides or external credential helpers. Set ANTHROPIC_API_KEY in a private launcher, with no ANTHROPIC_AUTH_TOKEN or ANTHROPIC_BASE_URL. Set HEPHAESTUS_CLAUDE_MODELS to a JSON map of eligible Claude IDs to supported efforts, using [] if unsupported. Declare claude/configured/apiKey/single. Check `node src/cli.ts capabilities claude configured`. Registration checks the executable and configured model list. Only a turn exercises authentication and checks native reports. The bridge requests Read, Glob and Grep. Native defaults and OS permissions still matter.

## ACP and gateway restrictions

[ACP setup](ecosystem.md) covers the local custom binary, native presets and official catalogue. Hermes configured, mutable OpenCode, FreeLLMAPI and Claude gateway profiles remain suspended. The previous Hermes ACP bridge, OpenAI-style bearer gateway client and Claude gateway handling remain in source for compatibility tests. Neither successful authentication nor a model list establishes permission for upstream access. Reassess the exact installation and terms first.

## Stateless API profiles

The existing openai-compatible adapter accepts only openai, ollama or lmstudio, with the same fixed origins as [managed inference](ecosystem.md#hephaestus-managed-inference). Set HEPHAESTUS_API_OLLAMA_URL to http://127.0.0.1:11434/v1 or substitute the appropriate suffix and fixed URL. Only OpenAI accepts and requires a dedicated HEPHAESTUS_API_OPENAI_KEY. Use HEPHAESTUS_API_OLLAMA_EFFORTS or equivalent only with a documented JSON model-to-efforts map. Declare openai-compatible/ollama/local/single or the corresponding route. This path requires GET /models, streams text and has no tools or session continuity. Use managed for consultation. Previous custom aliases require a separately reviewed registration. No automatic conversion or credential reuse.

## Opt-in live verification

These commands send real prompts, may use quota and retain history in native profiles. Use a trusted shell and only eligible accounts. Run `npm run test:providers:live` with one HEPHAESTUS_LIVE value below. Set LIVE_PREFIX_MODEL and optionally LIVE_PREFIX_EFFORT using the indicated prefix in place of PREFIX. LIVE_RESUME=yes adds a recall check where supported.

| Value | Prefix | Provider |
| --- | --- | --- |
| claude | CLAUDE | configured |
| acp | ACP | custom |
| kiro | KIRO | aws |
| copilot | COPILOT | github |
| opencode | OPENCODE | Set LIVE_OPENCODE_PROFILE to llamacpp or ollama. Use the provider-qualified ID. |
| managed or compatible | API | Set LIVE_API_PROFILE explicitly |

The test requires a plain-text exact echo and model report. Disable JSON-only output for this test. See [workflow tests](flow.md#test-evidence) for the opt-in Advisor–Worker case. LIVE_CANCEL=yes sends an additional request and aborts on the first text delta. Select only streaming profiles for that test.

## Verification record

Historical Phase 5 observations only. These do not authorize the previously tested routes.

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
