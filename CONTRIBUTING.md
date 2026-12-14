# Contributing

Start with the [quick start](README.md#run-locally). Use a current Node 24 or 26 patch, install with `npm ci --ignore-scripts` and run `npm run verify` from the project root. The suite uses disposable stores and a mock adapter. It requires no external service. Run `npm audit` separately when reviewing dependencies.

Keep changes small and include regression tests. Explain changed behavior and any trust-boundary changes in the pull request. Update [decisions](docs/decisions.md) for architecture changes. Review the [adapter guide](docs/adapters.md) before proposing a provider. Keep CI offline after installation. Never commit personal configuration, databases, native binaries, provider transcripts or credentials.

The lockfile pins Zod (MIT), TypeScript (Apache-2.0), Node type declarations (MIT) and undici-types (MIT). Recheck licenses and attribution when changing dependencies or distributing builds. Contributions are made under the [project license](LICENSE). Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
