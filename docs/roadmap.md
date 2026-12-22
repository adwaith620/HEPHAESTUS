# Delivery gates

0. **Research.** Record observed versions, evidence gaps, protocol choices, trust boundaries, task lifecycle and design decisions. Separate installation from proven execution.
1. **Foundation.** Register multiple mock identities, reject unsupported settings, execute locally, inspect ordered events after restart, recover orphaned tasks and test state, concurrency, failure and confidentiality offline. No native claims.
2. **Native bridge.** The [Phase 2 bridge](native.md) supports Codex and Antigravity. Repeat validation when native versions change. Exercise discovery, explicit selection, streaming, permission denial, cancellation, cleanup, quota reporting and resume. A missing capability must produce an explicit error. Run opt-in comparisons below.
3. **Brain.** See [Shared AI Brain](brain.md) for implementation and verification evidence. Test scoped retrieval from an ordinary Markdown directory, optional Obsidian frontmatter, approved updates and MCP tools. Demonstrate rejection of injected write requests, symlinks, traversal and stale revisions. Verify rollback after a simulated crash and denial of direct worker writes inside the chosen sandbox.
4. **Flow.** [Workflows and evidence](flow.md) cover runtime roles, bounded delegation, structured consultations, native resumption, dependencies, parallel steps, consensus, review and persisted reports. A retry restarts incomplete steps. It cannot guarantee deterministic model output.
5. **Additional providers.** [Configuration and live evidence](providers.md) cover Claude Code, Hermes, OpenAI-compatible APIs including FreeLLMAPI, and generic ACP. Repeat the opt-in tests for each new endpoint, agent version and account type.
6. **Studio.** [Local Studio and live evidence](studio.md) cover the visual editor, reports, event history, chat, permission boundaries, workspace inspection and memory approvals. Continue to test browser protections and expose richer provider usage when the harness supplies it.
7. **Release.** See [installation and release gates](release.md), [security and licensing review](audit.md), [performance evidence](performance.md) and [contributor instructions](../CONTRIBUTING.md). Use the [repository-qualified name](audit.md#naming-and-release-decision) for the source package. Publication requires a separate decision after verification.

8. **Ecosystem.** [Progress and gates](PHASE_8_REPORT.md) cover route policy, ACP, native presets, managed inference, Studio and SDK. The OpenCode, custom API and llama.cpp workflow demonstrations passed on Windows. Recheck platform behavior and provider terms before promotion.

9. **TALOS.** [Implementation and verification](PHASE_9_REPORT.md) cover migration, accounts, tool discovery, project memory, remote MCP, onboarding and startup. See the [0.9.0 qualification record](release.md#talos-090) for cross-platform checks. Hosted clients remain unverified.

## Historical first live milestone (after Phases 2–4)

Current provider restrictions supersede this earlier target. See [eligible workflow combinations](flow.md#test-evidence).

Register two named native agents, Codex and Antigravity. Check actual model options, retrieve a relevant approved note with each, delegate one bounded task and capture a worker question and advisor reply within the same worker session. Show persisted states, separate outputs and a consolidated report. Verify a workspace result with an external deterministic check. Exercise a denied memory write and a failed run. Require green offline tests and explicit consent for a minimal live demonstration. Mock output cannot satisfy this gate.

For standalone vs mediated regression trials, freeze harness version, auth context, workspace snapshot, sandbox, tools, prompt, memory, model, effort and session freshness. Randomize paired run order, repeat within an approved quota and record sample counts, median and tail latency, time to first event, tool results, native usage where available, errors and independent test outcomes. Flag lost settings, truncation, permission changes or missing events immediately. Establish latency budgets from measured baselines before enforcing them. Report uncertainty and unknown provider metadata.
