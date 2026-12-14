# Integration assessment · 14 December 2026

This is the Phase 0 baseline. See [Phase 2 live evidence](native.md#verification-record) for subsequent findings, including the local agy executable outside PATH.

Local Windows observations use version, help, status and readiness commands only. No model requests, authenticated workflow tests or quota checks. No credentials were read from configuration files. Local readiness says nothing about other machines. Recheck official terms, account eligibility, provider routing and installed protocol versions before each integration.

| Candidate | Observed or documented interface | Gate before enabling |
| --- | --- | --- |
| Codex | CLI 0.177.4 indicated login. Local help advertises exec, experimental app-server, stdio and schema generation. [App Server](https://developers.openai.com/codex/app-server/) is the preferred rich interface. | Verify exact model and effort availability, native approvals, sandbox, stream, cancellation, quota errors and thread resume. Respect [account terms](https://openai.com/policies/terms-of-use/) and any organization agreement. Never copy credentials. |
| Google Antigravity | Desktop 2.40.0 and IDE 2.10.0 found. No agy on PATH. [Official ACP](https://antigravity.google/docs/cli/acp/) uses agy acp over stdio. | CLI availability, sign-in, Windows support for the installed build, session options and effort control remain unverified. [Terms](https://antigravity.google/terms/) allow supported use of the unmodified harness. No token extraction, proxying entitlements, pooling or quota workarounds. |
| Claude Code | 2.1.312 reported authenticated. [CLI](https://code.claude.com/docs/en/cli-reference) offers print, stream-json, model, effort and resume. | Auth status cannot prove upstream routing. Confirm actual backend, permission behavior, model support and applicable terms. |
| Hermes | 1.0.2. Local status and acp --check exited successfully. [Source](https://github.com/NousResearch/hermes-agent) includes ACP. | Provider authentication and routing unverified. Test capability and permission behavior. Keep optional. |
| Custom endpoints, FreeLLM | OpenAI-style requests are a candidate only. The name FreeLLM alone does not identify a unique service contract. | Require explicit endpoint, terms, auth mechanism and a supported model list. Check streaming and effort individually. Never silently replace a harness with this adapter. |
| Ollama | [Partial OpenAI compatibility](https://docs.ollama.com/api/openai-compatibility). CLI absent from PATH. | Test installed model tags, options and context defaults. Keep local endpoints explicit. |
| Generic ACP, OpenCode, Gemini CLI | [Initialization](https://agentclientprotocol.com/protocol/initialization) negotiates capabilities. OpenCode 1.18.31 advertises [acp](https://opencode.ai/docs/cli/acp/). [Gemini CLI ACP](https://geminicli.com/docs/cli/acp-mode/) documented, CLI absent from PATH. | Verify current availability and support lifecycle, auth, session load, cancellation and permissions for each build. |

Environment also included Node 26.4.0, npm 11.17.0, pnpm 11.25.0, Git 2.53 and Obsidian. No agent or vault is required. Use the [Node release schedule](https://nodejs.org/en/about/previous-releases) to choose maintained patches. Treat differences in Windows process trees, quoting, path aliases and file locking as native integration risks.

## Naming and distribution

The [unscoped npm name](https://www.npmjs.com/package/hephaestus) is already taken (0.2.1 at inspection). [Other projects](https://github.com/HomericIntelligence/Hephaestus) use the name. Keep this package private to npm under a scoped working name. No claim of trademark clearance. Before branding or a package release, check relevant jurisdictions, similar marks, channels and product overlap following [clearance guidance](https://www.uspto.gov/trademarks/search/comprehensive-clearance-search-similar-trademarks). Apache-2.0 is the proposed project license adopted for this source. Review attribution again on dependency changes. No provider binaries or subscription rights are distributed.
