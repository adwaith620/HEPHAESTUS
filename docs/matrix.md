# Integration assessment · 18 December 2026

[Manifest source](../src/policy.ts) lists the precise mechanism, authentication, maturity, review, controls and evidence for executable paths. [Operator procedures](ecosystem.md) and the [policy assessment](PROVIDER_COMPLIANCE.md) are part of this matrix. No production validation. Historical tests on different profiles do not qualify the current profile.

| Agent | Interface and auth | Review | Maturity and limitation |
| --- | --- | --- | --- |
| Codex | Native App Server, ChatGPT or native API key | Conditional | ChatGPT live, API key untested. Read-only, native sessions and selection. |
| Antigravity | Official agy ACP, native | Conditional single, pending external delegation | Live single and resume this phase. Sandbox, sessions and effort. |
| Claude Code | CLI with direct customer Anthropic key | Conditional | Fixture tested. Subscription and cloud configurations pending. |
| Claude via FreeLLMAPI, direct FreeLLMAPI | Gateway | Pending | Prior compatibility only. Upstream access unresolved. |
| Hermes Agent | Native ACP configured profile | Pending | Fixture tested. Mutable upstream including FreeLLMAPI. CLI or MCP availability does not change this. |
| OpenCode | Native ACP with llama.cpp or Ollama | Conditional for local presets. Arbitrary upstream pending. | Windows OpenCode 1.18.31 with llama.cpp passed live streaming, recall, cancellation and consultation with Codex. Ollama fixture only. |
| Kiro | Native ACP V3, Kiro subscription | Conditional development only | Common peer tests only. Missing CLI. |
| Copilot | Native GitHub ACP stdio | Conditional | Common peer tests only. Shim detected, no verified CLI. |
| Custom ACP | Pinned local owner software | Conditional | Fixture tested only. Requires explicit trust. |
| Offline mock | Built-in, none | Permitted | Synthetic receipts only. No inference or sessions. |
| OpenAI direct | Managed or stateless Chat Completions, customer API key | Conditional | HTTP fixtures only. Fixed host. Exact IDs required. No approved live key. |
| Ollama, LM Studio | Managed or stateless loopback Chat Completions, no key | Conditional | Shared protocol fixtures only. No verified local listener with licensed weights. |
| Custom local, private HTTPS | Managed owner inference, no key locally or dedicated bearer over TLS | Conditional | Local custom API passed a live workflow against llama.cpp. Private HTTPS configuration tested offline only. |
| llama.cpp | Local bearer-free Chat Completions | Conditional | [Setup and sources](ecosystem.md#running-opencode-with-llamacpp). Live Qwen streaming, recall, cancellation and workflow. |
| Subscription proxy | Credential extraction | Prohibited | No implementation. |

## Investigation queue

All rows below have **PENDING_REVIEW** status and discovery maturity only. No verified auth, entitlement, maintenance commitment, capabilities, binary install or live execution. Links are review starting points. Some pages redirect or were inaccessible. Confirm the current publisher and contract before any implementation. The ACP registry may list wrappers from different authors.

| Target | Candidate interface or blocker |
| --- | --- |
| [Cursor](https://cursor.com/docs/cli/headless) | [Terms](https://cursor.com/terms-of-service) and headless docs need reconciliation after product redirects. Consumer access and external delegation unresolved. |
| [Gemini CLI](https://geminicli.com/docs/resources/tos-privacy/) | Separate Google login, Gemini API key and Vertex agreements. Check current availability and [API terms](https://ai.google.dev/gemini-api/terms) before any automation. |
| [Cline](https://docs.cline.bot/) | Investigate maintained CLI or ACP and upstream terms. |
| [Goose](https://block.github.io/goose/) | Investigate maintained CLI or ACP and upstream terms. |
| [Qwen Code](https://github.com/QwenLM/qwen-code) | Investigate maintained CLI or ACP and upstream terms. |
| [Kimi CLI](https://github.com/MoonshotAI/kimi-cli) | Legacy Python repository archived. Reassess successor. |
| [Mistral Vibe](https://github.com/mistralai/mistral-vibe) | Investigate maintained CLI or ACP and upstream terms. |
| [Kilo Code](https://kilo.ai/docs/) | Investigate maintained CLI or ACP and upstream terms. |
| [JetBrains Junie](https://www.jetbrains.com/junie/) | Investigate maintained CLI or ACP and upstream terms. |
| [OpenHands](https://docs.openhands.dev/) | Investigate maintained CLI or ACP and upstream terms. |
| [OpenClaw](https://docs.openclaw.ai/) | Gateway permissions and agent isolation unresolved. |
| [Grok Build](https://docs.x.ai/) | Investigate maintained CLI or ACP and upstream terms. |
| [Auggie](https://docs.augmentcode.com/cli/overview) | Investigate maintained CLI or ACP and upstream terms. |
| [Factory Droid](https://docs.factory.ai/) | Investigate maintained CLI or ACP and upstream terms. |
| [Devin CLI](https://docs.devin.ai/) | Investigate maintained CLI or ACP and upstream terms. |
| [Amp](https://ampcode.com/manual) | Investigate maintained CLI or ACP and upstream terms. |
| [Qoder CLI](https://docs.qoder.com/) | Investigate maintained CLI or ACP and upstream terms. |
| [Pi](https://github.com/badlogic/pi-mono) | Investigate maintained CLI or ACP and upstream terms. |
| [Aider](https://aider.chat/docs/) | CLI only under investigation. |
| [Crush](https://github.com/charmbracelet/crush) | Investigate maintained CLI or ACP and upstream terms. |
| [Continue](https://docs.continue.dev/) | Investigate maintained CLI or ACP and upstream terms. |
| [DeepAgents](https://github.com/langchain-ai/deepagents) | Investigate maintained CLI or ACP and upstream terms. |
| [Docker Agent](https://docs.docker.com/ai/) | Investigate maintained CLI or ACP and upstream terms. |
| [Stakpak](https://github.com/stakpak/agent) | Investigate maintained CLI or ACP and upstream terms. |
| [fast-agent](https://fast-agent.ai/) | Investigate maintained CLI or ACP and upstream terms. |
| [VT Code](https://github.com/vinhnx/vtcode) | Investigate maintained CLI or ACP and upstream terms. |

## Inference protocols

[Managed profiles](ecosystem.md#hephaestus-managed-inference) cover OpenAI direct API, Ollama, llama.cpp, LM Studio and owner-operated Chat Completions endpoints, conditional on grants, licensing and exact routing. Managed and custom profiles ran live against the same local llama-server. No hosted API was tested. [Responses](https://platform.openai.com/docs/api-reference/responses), Anthropic Messages and Gemini's native protocol need different streaming, tool and authentication contracts. They are evaluated only. No compatibility translation is implied.

All other entries below remain pending for provider-specific authentication, terms and model guarantees, with discovery maturity and no live calls. The linked documentation is a review starting point. Compatible syntax alone cannot authorize use.

* [OpenAI](https://developers.openai.com/api/reference/resources/responses/methods/create) — Direct Chat Completions only. Responses pending.
* [Anthropic](https://platform.claude.com/docs/en/api/messages/create) — Review API credentials, protocol, terms and delegation before activation.
* [Google Gemini](https://ai.google.dev/gemini-api/docs/openai) — Review API credentials, protocol, terms and delegation before activation.
* [OpenRouter](https://openrouter.ai/docs/quickstart) — Review API credentials, protocol, terms and delegation before activation.
* [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi) — Review API credentials, protocol, terms and delegation before activation.
* [DeepSeek](https://api-docs.deepseek.com/) — Review API credentials, protocol, terms and delegation before activation.
* [Groq](https://console.groq.com/docs/openai) — Review API credentials, protocol, terms and delegation before activation.
* [Cerebras](https://inference-docs.cerebras.ai/) — Review API credentials, protocol, terms and delegation before activation.
* [Together AI](https://docs.together.ai/) — Review API credentials, protocol, terms and delegation before activation.
* [Fireworks AI](https://docs.fireworks.ai/) — Review API credentials, protocol, terms and delegation before activation.
* [NVIDIA NIM](https://docs.nvidia.com/nim/) — Review API credentials, protocol, terms and delegation before activation.
* [Mistral AI](https://docs.mistral.ai/) — Review API credentials, protocol, terms and delegation before activation.
* [xAI](https://docs.x.ai/) — Review API credentials, protocol, terms and delegation before activation.
* [Hugging Face](https://huggingface.co/docs/inference-providers/) — Review API credentials, protocol, terms and delegation before activation.
* [Moonshot AI](https://platform.moonshot.ai/docs/) — Review API credentials, protocol, terms and delegation before activation.
* [Alibaba DashScope](https://www.alibabacloud.com/help/en/model-studio/compatibility-of-openai-with-dashscope) — Review API credentials, protocol, terms and delegation before activation.
* [Zhipu AI / GLM](https://docs.z.ai/) — Review API credentials, protocol, terms and delegation before activation.
* [MiniMax](https://platform.minimax.io/docs/api-reference/text-openai-api) — Review API credentials, protocol, terms and delegation before activation.
* [Perplexity](https://docs.perplexity.ai/) — Review API credentials, protocol, terms and delegation before activation.
* [Azure OpenAI](https://learn.microsoft.com/en-us/azure/ai-foundry/openai/) — Separate cloud identity, deployment and policy review.
* [AWS Bedrock](https://docs.aws.amazon.com/bedrock/) — Separate cloud identity, deployment and policy review.
* [Google Vertex AI](https://cloud.google.com/vertex-ai/generative-ai/docs) — Separate cloud identity, deployment and policy review.
* [llama.cpp](https://github.com/ggml-org/llama.cpp/tree/master/tools/server) — Live local profile described above. Each deployment must independently review model licensing.
* [vLLM](https://docs.vllm.ai/en/latest/serving/openai_compatible_server.html) — Local server candidate. Check model license and published API.
* [LocalAI](https://localai.io/) — Local server candidate. Check model license and published API.
* [Jan](https://jan.ai/docs/) — Local server candidate. Check model license and published API.
* [MLX](https://github.com/ml-explore/mlx-lm) — Local server candidate. Check model license and published API.
* [KoboldCpp](https://github.com/LostRuins/koboldcpp) — Local server candidate. Check model license and published API.
