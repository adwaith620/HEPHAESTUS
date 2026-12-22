# Architecture decisions

## ADR 001 · One local TypeScript package

Accepted for Phase 1. Use strict, erasable TypeScript on Node 24.12+ or 26.4+, with a supported LTS patch recommended. [Node type stripping](https://nodejs.org/api/typescript.html) runs source directly. Type-check separately. Use npm ci and a checked-in lockfile. A pnpm workspace becomes useful when the SDK, Studio or protocol bridges have separate consumers. One package avoids a build graph today. Use Zod at external data boundaries. Native node:test covers the current surface without a test transformer or Vitest dependency.

## ADR 002 · SQLite transactions

Accepted with a compatibility gate. [node:sqlite](https://nodejs.org/api/sqlite.html) avoids platform-specific package builds. Keep its evolving synchronous API in one store. Small explicit SQL transactions enforce identity uniqueness, legal transitions and durable events across CLI processes. No adapter awaits inside transactions. Reject unknown schema versions. Require backups and tested migrations before any destructive upgrade. Revisit a dedicated writer, asynchronous reads and Drizzle if Studio load or schema growth justifies them.

## ADR 003 · Preserve native sessions

Accepted. [LangGraph](https://docs.langchain.com/oss/javascript/langgraph/overview) offers durable graphs and interrupts. The [Agents SDK](https://github.com/openai/openai-agents-js) provides tools, handoffs and tracing. Both are useful references. Neither removes the need to reconcile native session IDs, approvals, cancellation and evidence. Own that small boundary and evaluate graph scheduling again in Phase 4. Prefer the official [ACP](https://github.com/agentclientprotocol/typescript-sdk) and [MCP](https://github.com/modelcontextprotocol/typescript-sdk) SDKs once an adapter or tool requires them. Pin and test negotiated versions then.

## ADR 004 · No background service yet

Accepted. CLI commands use Core in process. Evaluate loopback Fastify, SSE and authenticated commands for Studio. Use WebSockets only for genuinely bidirectional streams. Consider React, Vite, Tailwind and shadcn/ui for UI, React Flow for graph editing, Playwright for browser behavior and xterm.js only for an actual isolated terminal. Defer Tauri until desktop lifecycle and signing are justified. Plain Markdown and GitHub Actions suffice until documentation needs search or versioning via VitePress.

## ADR 005 · Local operator interface

Phase 6 updates ADR 004 for the explicit Studio command. A small Node HTTP server calls Core, Flow and the vault directly. The browser uses authenticated POST with streamed JSON Lines for chat and polls durable state for the execution view. This keeps cancellation, reports and reloads on the existing contract. Polling trades some latency for simplicity and should be revisited for large registries. Studio has no remote clients or background daemon. See [browser security](../SECURITY.md#studio).

React components, CSS, Lucide and local Inter assets are bundled in memory with esbuild at startup. A small SVG dependency graph supports the current bounded workflow plans. Separate frontend services, a component framework and a general graph library would increase the deployment surface for this release. Playwright Core drives an installed browser in a separate integration suite. The optional Studio table holds workspace settings and explicitly saved drafts. Core task and event formats remain unchanged.

## ADR 006 · Separate discovery, permission and evidence

A provider name alone cannot identify an allowed use. Review the adapter, provider, authentication method and task mode together. Keep versioned policies under source review, with expiry dates. Local declarations can narrow the eligible routes. Re-evaluate before prompting, on resume and before a workflow. Keep capabilities, maturity and per-turn reports separate. A registry entry, an authentication success and a technically successful fixture each answer different questions.

Reuse the official ACP client for native presets. Keep a separate managed inference adapter for operator-declared Chat Completions features. Store model settings and optional revisions with the existing JSON records, leave the SQL schema intact, and keep secrets out of the browser and registrations. Permanent handles preserve references. Soft retirement preserves prior events and prevents grant inheritance. Source plugins require host trust. External extensions use explicit OS isolation and independently pinned identities.

## ADR 007 · TALOS local control and delegated access

Phase 9 supersedes the service assumptions of ADRs 004 and 005. Keep one Studio process per state home, with optional background launch. A private control file permits status, browser reopen and shutdown. Keep the operator key out of remote requests. Use a separate MCP server, port, credentials, narrow schemas and expiring client grants. Restrict this listener to local text execution. Require a local review for memory proposals and invalidate pairing on restart. An external authorization server can supply short-lived tokens. Reuse the existing MCP SDK and orchestration engine.

Use lookup migration v1 for state and Markdown. Keep prior names readable and avoid physical moves. Store account metadata, inventory, tracking and remote job records in existing SQLite namespaces. Bind profile and workspace IDs to the agent, with keys supplied only at dispatch. Evaluate policy on use. Cache discovery with short eligibility and explicit grants. No automatic account substitution.

Record a private Markdown checkpoint per observed terminal task for enabled projects. Project briefs, optional agent reports and approved personal notes have separate authorization and provenance. A new session may receive selected context. Never transfer a native session to an unrelated agent. A restored registry starts with tracking off to avoid writing to the original vault.
