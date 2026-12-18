# ACP and the agent catalogue

Run `node src/cli.ts registry refresh` for an explicit fetch from the [official registry](https://github.com/agentclientprotocol/registry). Run `node src/cli.ts registry` for the cached snapshot. A successful v1 response replaces descriptive metadata in the local SQLite store. Refresh failures preserve the last snapshot. There is no installer. Distributions and OS keys describe registry packages only. Review publisher, package, signature, license and policy independently before installing anything. Never execute commands from metadata.

The bridge uses the pinned [ACP SDK](https://github.com/agentclientprotocol/typescript-sdk), [initialization](https://agentclientprotocol.com/protocol/initialization) and [configuration options](https://agentclientprotocol.com/protocol/session-config-options). It reports protocol, method identifiers, available option IDs and load/resume support. Only select-based models and advertised effort tokens are implemented. Legacy model lists and arbitrary settings fail closed. Authenticate outside Studio. Permission requests are declined and tool status events exclude raw arguments. No external MCP servers are automatically attached. Disposable discovery sessions close explicitly when advertised. Resumable execution sessions retain their IDs. For owner-operated custom ACP, HEPHAESTUS_ACP_CUSTOM_MODE may request an advertised safe select mode such as plan. A missing or permissive value fails before prompting. Leave unset for native defaults within the supported mode list.

For a reviewed custom ACP client only, set HEPHAESTUS_ACP_TEXT_TOOLS to one exact agent handle to attach the built-in stdio word_count server for individual turns. It counts words in up to 4,096 characters supplied by the agent. It receives no vault parameters or keys from Hephaestus. Verify the client can run trusted Node stdio tools. The client controls execution, inheritance and shutdown. No browser commands, registry scripts, external MCP packages or workflow attachments. The separate [read-only Brain MCP interface](brain.md) remains opt-in.

## Owner-operated ACP

For an offline implementation you control, package a directly executable binary named heph-NAME with matching ACP agentInfo.name. On Windows add .exe to the filename. In the private launch environment set HEPHAESTUS_ACP_CUSTOM to a JSON array containing its absolute path and optionally the literal argument acp. Set HEPHAESTUS_ACP_CUSTOM_ID to the name without extension and HEPHAESTUS_ACP_CUSTOM_SHA256 to its independently checked lowercase file digest. Review all dependency code and licenses first. Approve acp/custom/local/single and optionally acp/custom/local/workflow in HEPHAESTUS_PERMITS, then run `node src/cli.ts capabilities acp custom`. Register with adapter acp and provider custom. Recheck every binary update. Do not repoint an existing profile to a different provider.

Use a separate OS account with network and filesystem isolation for experimental agents. A digest binds bytes, without establishing publisher trust. The host cannot prove offline behavior or prevent arbitrary code running under the same OS user. Launches use argument arrays, an environment allowlist, a process cap and a startup deadline. Cancellation escalates to a process group on POSIX or taskkill tree cleanup on Windows for a stuck child. Already detached children and remote operations can survive. Remove the profile and declarations to disable execution.

## Native presets

Kiro, GitHub Copilot and OpenCode use the common ACP session implementation. Install and sign in yourself through the official vendor. Verify the package origin, native policies and executable digest. Set HEPHAESTUS_KIRO_FILE to its absolute executable, HEPHAESTUS_KIRO_SHA256 to that digest and HEPHAESTUS_KIRO_ID to the expected ACP identity when different from kiro-cli. Substitute COPILOT or OPENCODE for the other presets. No package runner, shell shim, permissive launch flag or automatic installer. The account and plan declaration is the operator's responsibility. Do not run any preset whose native defaults can perform unapproved actions.

| CLI and profile | Evidence | Scope and limitations |
| --- | --- | --- |
| kiro aws | [ACP](https://kiro.dev/docs/cli/acp/) and [subscription restrictions](https://kiro.dev/docs/billing/related-questions/) | kiro/aws/native/single or workflow for software development only. Use 3.9+ V3 and an untrusted workspace. Confirm no automatic V2 agent upgrades before launch. No automatic spec or custom-agent selection. |
| copilot github | [ACP](https://docs.github.com/en/copilot/reference/acp-server), [SDK](https://github.com/github/copilot-sdk), [acceptable use](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies) | copilot/github/native/single or workflow. Official CLI and entitled GitHub sign-in only. ACP stdio gives existing protocol isolation without embedding a second SDK. VS Code shim alone is insufficient. |
| opencode ollama | [Models](https://opencode.ai/docs/models/) and [ACP](https://opencode.ai/docs/acp/) | opencode/ollama/local/single or workflow. Only licensed local Ollama models with the ollama/ prefix, no cloud, custom overrides or other providers. Verify the underlying native configuration independently. |
| opencode llamacpp | [OpenCode v1 local provider](https://opencode.ai/v1/docs/providers/#llamacpp) and [ACP](https://opencode.ai/v1/docs/acp/) | opencode/llamacpp/local/single or workflow. Requires a separate trusted home, direct binary, one licensed model and a local llama-server. |

Run `node src/cli.ts capabilities kiro aws` or substitute another pair above. Use a supported select-based model and optional effort exactly as returned. A missing model selector, incompatible protocol or extra permission request blocks that session. The CLI commands do not certify agent version or infer a license. See [policy and safety controls](PROVIDER_COMPLIANCE.md).

## Hephaestus-managed inference

The managed adapter owns a text Chat Completions loop. It uses a strict owner-provided model list and optionally intersects it with GET /models. Efforts and limits are operator declarations. Set HEPHAESTUS_MANAGED_OLLAMA in the launcher to JSON like the following, substituting your licensed, installed model ID. Enable managed/ollama/local/single and separately managed/ollama/local/workflow after checking [Ollama compatibility](https://docs.ollama.com/api/openai-compatibility), [license](https://github.com/ollama/ollama/blob/main/LICENSE) and model rights. Disable cloud features. Start your existing server yourself.

```json
{"display":"Local writer","protocol":"chat-completions","discovery":"models","models":{"MODEL_ID":[]},"streaming":true,"contextBytes":65536,"timeoutMs":120000,"requestsPerMinute":20,"retries":0}
```

Inspect `node src/cli.ts capabilities managed ollama`. Use adapter managed, provider ollama and the returned exact ID in the registration file. Use the same uppercased provider suffix for other launch profiles.

| Provider | URL and authority | Credential |
| --- | --- | --- |
| ollama | IPv4 loopback port 11434, /v1 | local, none |
| lmstudio | IPv4 loopback port 1234, /v1 via [published API](https://lmstudio.ai/docs/developer/openai-compat) under [app terms](https://lmstudio.ai/terms) | local, none |
| llamacpp | Explicit high loopback port as for custom, with [llama-server](https://github.com/ggml-org/llama.cpp/tree/master/tools/server) | local, none |
| custom | Explicit url of form http://127.0.0.1:PORT/v1 on 32768–65535, exclusively owner-operated | local, none |
| private | Explicit HTTPS url at a dedicated inference subdomain on 443 with /v1 and separate HEPHAESTUS_MANAGED_PRIVATE_HOST hostname pin | bearer, HEPHAESTUS_MANAGED_PRIVATE_KEY |
| openai | https://api.openai.com/v1 under the [API agreement](https://openai.com/policies/services-agreement/) | apiKey, HEPHAESTUS_MANAGED_OPENAI_KEY |

Set key variables through a private launcher, never in JSON. Check local listener ownership and trusted DNS before connecting. Never point private/custom at gateways, shared subscriptions, unrelated services or cloud metadata. No arbitrary URLs from the browser or agent. No redirects. Local profiles reject keys. Profiles with discovery configured make no discovery request. A real request can cost money. Use exact reported IDs. Provider aliases can fail selection checks. Configure only supported temperature, maxTokens, json (JSON object), streaming and tools. Tool mode uses non-streaming responses only. Allowed tools are word_count and memory_search. Search requires a separate grant and uses the same scoped reader as MCP. No agent-controlled external MCP servers, writes or tool execution in team memory. Workflow tool access excludes memory_search. Four rounds maximum. A 32 MiB stream or 8 MiB JSON limit bounds replies. Request budgets are per adapter process. No retries. Tool context, model count, GPU and memory allocation remain runtime responsibilities.

Sessions retain up to 64 conversations in the adapter process with a 30-minute idle expiry checked on use. A process restart loses managed sessions. Transcript continuity in CLI is limited to one invocation including consultation. Native sessions remain native. A successful report is configuration evidence only. Missing usage totals mean unknown. Prior prompts and answers may remain in a native session or managed process after memory revocation. Restart before changing grants.

## Running OpenCode with llama.cpp

Use a verified [llama.cpp release](https://github.com/ggml-org/llama.cpp/releases) and licensed GGUF weights. Verify the model digest and review its license. Run the server in a private test environment with a dedicated user-owned loopback port between 32768 and 65535. Disable the web UI. Restrict cross-origin access and stop the listener when done. Example with a model alias you choose and a trusted path to the weights:

```sh
llama-server -m MODEL.gguf -a MODEL_ID --host 127.0.0.1 --port 52841 -c 16384 -np 1 --no-ui --jinja
```

Set HEPHAESTUS_MANAGED_LLAMACPP to the following JSON, replacing MODEL_ID and port to match the server. Only use simple literal model IDs. Supply no key.

```json
{"url":"http://127.0.0.1:52841/v1","models":{"MODEL_ID":[]},"discovery":"models","streaming":true,"temperature":0,"maxTokens":512}
```

For managed inference use managed/llamacpp/local/single and the bare model ID. For a separate custom API evaluation set HEPHAESTUS_MANAGED_CUSTOM with the endpoint details and authorize managed/custom/local/single. Only the managed client uses the generation settings from this JSON.

For native execution, install and verify the OpenCode executable as described above. Set HEPHAESTUS_OPENCODE_FILE and HEPHAESTUS_OPENCODE_SHA256. Set HEPHAESTUS_OPENCODE_LOCAL_HOME to a new, private, empty absolute directory outside workspaces and vaults. Retain it between runs for native history. Do not reuse your normal account home. Review all system and organization settings and use this route only where a dedicated local profile is allowed. The default advertised identity is OpenCode. Set opencode/llamacpp/local/single in HEPHAESTUS_PERMITS. Add the matching workflow permit for each participant when needed.

```sh
node src/cli.ts capabilities opencode llamacpp
node src/cli.ts capabilities managed llamacpp
```

Run only the commands for routes you authorized. The native model ID is llamacpp/MODEL_ID. This preset uses OpenCode ACP with --pure, plan mode, denied tool permissions, a single local provider and the same small model. It requires the peer to advertise and confirm plan mode before prompting. Losing that confirmation during a turn fails the run. It supports no effort setting. Native settings and title-generation calls remain under OpenCode control. No launcher key is passed to this profile. Keep the directory and binary trusted and protect network egress independently. See [live tests](providers.md#opt-in-live-verification) and [workflow verification](flow.md#test-evidence).
