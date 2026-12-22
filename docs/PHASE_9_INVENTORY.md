# TALOS Phase 9 file inventory

22 December 2026 · [Report](PHASE_9_REPORT.md) · candidate changes from `8bd9c8f` to `fbfd175`. Line numbers refer to the candidate.

## Legacy references

Scanned all tracked and nonignored new text files case-insensitively for the old name, its four-letter abbreviation and the previous tagline. Line numbers identify matching lines. Generated bundles, installed dependencies, private state and ignored test assets are outside the source inventory. The Studio screenshot was replaced with a capture of the renamed local build.

| Path | Lines | Why it remains |
| --- | --- | --- |
| `.gitignore` | 4, 5, 9 | Prevent old data folders from entering Git |
| `CHANGELOG.md` | 5, 15 | Historical name, release or migration record |
| `README.md` | 38, 39, 64 | Candidate repository links and previous state paths |
| `docs/PHASE_8_REPORT.md` | 1, 5, 148 | Historical name, release or migration record |
| `docs/PHASE_9_PROGRESS.md` | 51 | Actual GitHub source and provenance checks |
| `docs/PHASE_9_REPORT.md` | 11, 39, 120 | Actual GitHub source and provenance checks |
| `docs/TALOS.md` | 5, 7 | Migration instructions and compatibility alias |
| `docs/audit.md` | 30, 32 | Historical name, release or migration record |
| `docs/feasibility.md` | 21 | Historical name, release or migration record |
| `docs/release.md` | 3, 10, 11, 25, 65, 75, 89 | Candidate repository links and previous state paths |
| `package-lock.json` | 11 | Old command alias |
| `package.json` | 4, 6 | Old command alias and candidate GitHub repository |
| `src/brain/files.ts` | 62 | Preserve existing folders, Markdown headers and revision hashes |
| `src/brain/model.ts` | 49, 50, 73 | Preserve existing folders, Markdown headers and revision hashes |
| `src/config.ts` | 15 | Compatibility environment lookup |
| `src/maintenance.ts` | 21 | Discover existing state without moving it |
| `src/native/generic.ts` | 17 | Honor legacy pinned ACP identifiers |
| `src/policy.ts` | 48 | Actual GitHub source and provenance checks |
| `src/sdk.ts` | 34 | Honor legacy pinned ACP identifiers |
| `test/cli.test.ts` | 30 | Actual GitHub source and provenance checks |
| `test/phase9.test.ts` | 13, 187, 215 | Compatibility and migration fixtures |
| `test/release.test.ts` | 34, 50 | Compatibility and migration fixtures |
| `test/sdk.test.ts` | 39 | Honor legacy pinned ACP identifiers |
| `tools/release.mjs` | 15 | Actual GitHub source and provenance checks |

## Added · 25

- `TALOS.cmd`
- `docs/PHASE_9_INVENTORY.md`
- `docs/PHASE_9_PROGRESS.md`
- `docs/PHASE_9_REPORT.md`
- `docs/TALOS.md`
- `src/brain/intent.ts`
- `src/config.ts`
- `src/desktop.ts`
- `src/inventory.ts`
- `src/oauth.ts`
- `src/profiles.ts`
- `src/projects.ts`
- `src/remote.ts`
- `src/roles.ts`
- `src/studio/assets.ts`
- `src/studio/ui/settings.tsx`
- `src/studio/ui/setup.tsx`
- `talos`
- `test/oauth-live.mjs`
- `test/phase9.test.ts`
- `test/remote-live.mjs`
- `test/remote.test.ts`
- `tools/shortcut.mjs`
- `tools/startup.mjs`
- `tools/tray.ps1`

## Modified · 84

- `.gitignore`
- `CHANGELOG.md`
- `CONTRIBUTING.md`
- `README.md`
- `SECURITY.md`
- `docs/PROVIDER_COMPLIANCE.md`
- `docs/architecture.md`
- `docs/brain.md`
- `docs/decisions.md`
- `docs/ecosystem.md`
- `docs/flow.md`
- `docs/matrix.md`
- `docs/native.md`
- `docs/performance.md`
- `docs/providers.md`
- `docs/release.md`
- `docs/roadmap.md`
- `docs/sdk.md`
- `docs/studio.md`
- `docs/studio.png`
- `package-lock.json`
- `package.json`
- `src/brain/commands.ts`
- `src/brain/files.ts`
- `src/brain/mcp.ts`
- `src/brain/model.ts`
- `src/brain/search.ts`
- `src/brain/vault.ts`
- `src/cli.ts`
- `src/contract.ts`
- `src/core.ts`
- `src/flow/commands.ts`
- `src/flow/engine.ts`
- `src/flow/model.ts`
- `src/maintenance.ts`
- `src/native/acp.ts`
- `src/native/catalogue.ts`
- `src/native/claude.ts`
- `src/native/codex.ts`
- `src/native/generic.ts`
- `src/native/process.ts`
- `src/native/text-mcp.ts`
- `src/policy.ts`
- `src/privacy.ts`
- `src/providers/managed.ts`
- `src/providers/openai-compatible.ts`
- `src/sdk.ts`
- `src/store.ts`
- `src/studio/actions.ts`
- `src/studio/catalogue.ts`
- `src/studio/server.ts`
- `src/studio/ui/agents.tsx`
- `src/studio/ui/api.ts`
- `src/studio/ui/app.tsx`
- `src/studio/ui/catalogue.tsx`
- `src/studio/ui/flows.tsx`
- `src/studio/ui/memory.tsx`
- `src/studio/ui/style.css`
- `test/artifacts.test.ts`
- `test/brain-cli.test.ts`
- `test/brain-live.ts`
- `test/brain.test.ts`
- `test/cli.test.ts`
- `test/fixtures/claude.mjs`
- `test/fixtures/harness.mjs`
- `test/flow-live.ts`
- `test/flow.test.ts`
- `test/live.ts`
- `test/managed.test.ts`
- `test/native.test.ts`
- `test/policy.test.ts`
- `test/providers-live.ts`
- `test/providers.test.ts`
- `test/registry.test.ts`
- `test/release.test.ts`
- `test/sdk.test.ts`
- `test/studio-browser.ts`
- `test/studio.test.ts`
- `tools/artifacts.ts`
- `tools/benchmark.ts`
- `tools/live-benchmark.ts`
- `tools/rehearse.mjs`
- `tools/release.mjs`
- `tools/setup.mjs`
