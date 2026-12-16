# Contributing

Start with the [quick start](README.md#run-locally). Run `npm run setup`, `npm run verify` and `npm run release:check` from the project root. The offline suite uses disposable stores, a mock adapter and scripted protocol peers. Run one test file with `node --test test/release.test.ts`. Run [live tests](docs/native.md#live-tests) separately with explicit approval.

Report OS, Node version, expected behavior, actual error code and a minimal synthetic example. Add a regression test for the changed behavior. For performance changes include [before and after measurements](docs/performance.md). For dependency changes review the lockfile, run `npm audit` and `npm audit signatures`, and update [third-party notices](THIRD_PARTY_NOTICES.md). Follow the [release rehearsal](docs/release.md) before proposing a candidate.

Keep changes small and include regression tests. Explain changed behavior and any trust-boundary changes in the pull request. Update [decisions](docs/decisions.md) for architecture changes. Review the [adapter guide](docs/adapters.md) before proposing a provider. Keep CI offline after installation. Never commit personal configuration, databases, native binaries, provider transcripts or credentials.

Run the [Studio browser test](docs/studio.md#verification) with an installed browser for interface changes. Studio adds React, React DOM, declarations and esbuild (MIT), Lucide React (ISC), Inter via Fontsource (OFL-1.1) and Playwright Core (Apache-2.0). Keep their license notices when distributing assets.

The lockfile pins the ACP and MCP TypeScript SDKs (Apache-2.0), OpenTelemetry API (Apache-2.0), Zod (MIT), TypeScript (Apache-2.0), Node type declarations (MIT) and undici-types (MIT). Recheck licenses and attribution when changing dependencies or distributing builds. Contributions are made under the [project license](LICENSE). Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
