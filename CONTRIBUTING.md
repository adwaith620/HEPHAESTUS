# Contributing

Start with the [quick start](README.md#run-locally). Use a current Node 24 or 26 patch, install with `npm ci --ignore-scripts` and run `npm run verify` from the project root. The suite uses disposable stores, a mock adapter and scripted protocol peers. Run [live tests](docs/native.md#live-tests) separately with explicit approval. It requires no external service. Run `npm audit` separately when reviewing dependencies.

Keep changes small and include regression tests. Explain changed behavior and any trust-boundary changes in the pull request. Update [decisions](docs/decisions.md) for architecture changes. Review the [adapter guide](docs/adapters.md) before proposing a provider. Keep CI offline after installation. Never commit personal configuration, databases, native binaries, provider transcripts or credentials.

The lockfile pins the ACP and MCP TypeScript SDKs (Apache-2.0), OpenTelemetry API (Apache-2.0), Zod (MIT), TypeScript (Apache-2.0), Node type declarations (MIT) and undici-types (MIT). Recheck licenses and attribution when changing dependencies or distributing builds. Contributions are made under the [project license](LICENSE). Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
