# Contributing

Start with the [quick start](README.md#run-locally). Run `npm run setup`, `npm run verify` and `npm run release:check` from the project root. The offline suite uses disposable stores, a mock adapter and scripted protocol peers. Run one test file with `node --test test/release.test.ts`. Run [live tests](docs/native.md#live-tests) separately with explicit approval.

Report OS, Node version, expected behavior, actual error code and a minimal synthetic example. Add a regression test for the changed behavior. For performance changes include [before and after measurements](docs/performance.md). For dependency changes review the lockfile, run `npm audit` and `npm audit signatures`, and update [third-party notices](THIRD_PARTY_NOTICES.md). Follow the [release rehearsal](docs/release.md) before proposing a candidate.

Keep changes small and include regression tests. Explain changed behavior and any trust-boundary changes in the pull request. Update [decisions](docs/decisions.md) for architecture changes. Review the [adapter guide](docs/adapters.md) before proposing a provider. Keep CI offline after installation. Never commit personal configuration, databases, native binaries, provider transcripts or credentials.

Run the [Studio browser test](docs/studio.md#verification) with an installed browser for interface changes. Studio adds React, React DOM, declarations and esbuild (MIT), Lucide React (ISC), Inter via Fontsource (OFL-1.1) and Playwright Core (Apache-2.0). Keep their license notices when distributing assets.

The lockfile pins the ACP and MCP TypeScript SDKs (Apache-2.0), OpenTelemetry API (Apache-2.0), Zod (MIT), TypeScript (Apache-2.0), Node type declarations (MIT) and undici-types (MIT). Recheck licenses and attribution when changing dependencies or distributing builds. Contributions are made under the [project license](LICENSE). Follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Adding integrations

Read [the SDK contract](docs/sdk.md), [assessment](docs/PROVIDER_COMPLIANCE.md) and [evidence matrix](docs/matrix.md). Supply official policy and protocol URLs with review and expiry dates, account type, supported platforms, task modes, licensing, billing, restrictions, failure behavior and remaining uncertainty. Keep the route pending until reviewed. Compliance and maturity require separate evidence. Do not ship native binaries, credentials, unattended installers or provider-dependent CI jobs.

Use deterministic peers and run `npm run test:contracts`, `npm run verify` and `npm run test:studio`. Include unavailable models, contradictory reports, denied permissions, changed policies, session recovery, cleanup and malicious input tests. Verify memory scope, revocation, roles, workflow reporting and coordinator limits. Document unsupported features explicitly. Require separate authorization before live tests. Record minimal redacted results per platform and account type.

## Phase 9 checks

Use [TALOS setup and tests](docs/TALOS.md) with disposable state. Exercise both CLI prefixes and historical fixtures when changing migration. Keep account bindings immutable, project history separate from personal notes and remote permissions explicit. Test rejection and cleanup as well as success. A fixture issuer does not establish interoperability with a hosted service. Do not include private links, identities or tokens in reports.
