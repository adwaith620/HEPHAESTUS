# Architecture decisions

## ADR 001 · One local TypeScript package

Accepted for Phase 1. Use strict, erasable TypeScript on Node 24.12+ or 26.4+, with a supported LTS patch recommended. [Node type stripping](https://nodejs.org/api/typescript.html) runs source directly. Type-check separately. Use npm ci and a checked-in lockfile. A pnpm workspace becomes useful when the SDK, Studio or protocol bridges have separate consumers. One package avoids a build graph today. Use Zod at external data boundaries. Native node:test covers the current surface without a test transformer or Vitest dependency.

## ADR 002 · SQLite transactions

Accepted with a compatibility gate. [node:sqlite](https://nodejs.org/api/sqlite.html) avoids platform-specific package builds. Keep its evolving synchronous API in one store. Small explicit SQL transactions enforce identity uniqueness, legal transitions and durable events across CLI processes. No adapter awaits inside transactions. Reject unknown schema versions. Require backups and tested migrations before any destructive upgrade. Revisit a dedicated writer, asynchronous reads and Drizzle if Studio load or schema growth justifies them.

## ADR 003 · Preserve native sessions

Accepted. [LangGraph](https://docs.langchain.com/oss/javascript/langgraph/overview) offers durable graphs and interrupts. The [Agents SDK](https://github.com/openai/openai-agents-js) provides tools, handoffs and tracing. Both are useful references. Neither removes the need to reconcile native session IDs, approvals, cancellation and evidence. Own that small boundary and evaluate graph scheduling again in Phase 4. Prefer the official [ACP](https://github.com/agentclientprotocol/typescript-sdk) and [MCP](https://github.com/modelcontextprotocol/typescript-sdk) SDKs once an adapter or tool requires them. Pin and test negotiated versions then.

## ADR 004 · No background service yet

Accepted. CLI commands use Core in process. Evaluate loopback Fastify, SSE and authenticated commands for Studio. Use WebSockets only for genuinely bidirectional streams. Consider React, Vite, Tailwind and shadcn/ui for UI, React Flow for graph editing, Playwright for browser behavior and xterm.js only for an actual isolated terminal. Defer Tauri until desktop lifecycle and signing are justified. Plain Markdown and GitHub Actions suffice until documentation needs search or versioning via VitePress.
