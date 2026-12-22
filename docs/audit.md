# Security and licensing review

For v0.8.0, the core and revision ledger check for the required strict SQLite tables and ordered columns before migration and snapshot. This detects accidental database collisions. Schema recognition cannot authenticate a store, so continue to require a private, trusted directory. The isolated OpenCode route requires explicit plan mode through execution. The artifact reader checks file type, link count and size before reading a download. [Release procedure](release.md).

Reviewed 16 December 2026 for 0.7.0-rc.1. This is a first-party source review with regression tests and local live checks. It covers a single trusted operator on a private machine. No independent penetration test, provider assessment or legal opinion was commissioned. See the [security policy](../SECURITY.md) for reporting and operating assumptions.

## TALOS 0.9.0 review

Regression tests cover invalidation during discovery, restoration of account bindings without capability grants, rejection of stale project permissions and credentials, separate vaults, retries and controller shutdown. The concurrent provider test uses a test-only transport and two synthetic credentials on loopback. It exercises the managed adapter without access to any production endpoint. The local HTTPS test uses temporary trust in the test process. See the [release scope](release.md#talos-090) and [original Phase 9 review](PHASE_9_REPORT.md#mcp-permissions-and-security-review).

## Findings and checks

The 17 December 2026 follow-up for rc.2 repeated the Windows npm checks with the same results. The pinned FreeLLMAPI profile buffers early text until its selected model is reported. An incompatible report fails the turn. Already delivered text cannot be recalled if a later frame changes the report. The generic profile still permits missing reports. Backup and restore now validate historical revisions in addition to the current file. The [artifact verifier](release.md#verify-source-artifacts) checks release files against a trusted checkout.

| Area | Finding and action | Verification and remaining risk |
| --- | --- | --- |
| Studio | Task and report responses exposed unnecessary native session identifiers. Return a resume flag and remove native IDs, owner and workspace fields from those responses. Compare the launch credential with a timing-safe comparison. | The release suite checks streamed responses, history and workflow reports. Loopback tests cover access control. Anyone holding the launch key has operator rights. Agent text may still contain private data. |
| Persistence | Linked database or SQLite sidecar files could cross the intended state boundary. Check regular files and link count at open. Validate integrity and schema on backup and restore. | Tests cover hard links, changed snapshots, note conflicts and migration. Protect ancestors and filesystem permissions. Concurrent same-user replacements remain outside the model. |
| Credential handling | Consolidated checks across memory, workflow messages, draft storage and Git display. Keep legacy history inspectable while preventing newly flagged notes from reaching readers or rollback. | Synthetic patterns and a legacy ledger test exercise the filter. False positives and missed formats are possible. Plaintext history survives deletion. Rotate any exposed secret and review affected backups and provider history. |
| Native dispatch | Redundant ACP discovery increased startup and used a different session from execution. Validate capabilities with the receiving peer before Core supplies prompts or memory. | Scripted peers cover unsupported settings, refusal, cancellation, selection mismatch and resume. Native policies, hooks, detached children and upstream routing still need operator review. |
| Delegation and memory | Reviewed bounded plans, recipient checks, explicit grants, revision previews, read-only MCP and pending write recovery. | Tests cover unauthorized reads, approval replay and conflicts. The live browser test rejected then approved a change. Both native agents retrieved two approved revisions. A trusted host callback can authorize writes. |
| Supply chain | Locked install with lifecycle scripts disabled. Read-only CI token, pinned Actions and no provider secrets in CI. Release preparation checks tracked paths and common credential patterns. | Inspect source, screenshots and release artifacts manually. Pattern matching cannot certify clean content. Install and audit require trusted registry access. |

Reproduce using `npm run setup`, `npm run verify`, `npm run test:studio` and the [release checklist](release.md). Use [OWASP secret management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) for credential lifecycle planning.

## Dependencies and distribution

The Windows installation reported zero known vulnerabilities via [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/). Signature verification covered 19 installed packages and npm reported 14 verified attestations. These results are time and platform specific. Recheck on the intended distribution platforms.

The lockfile contains 44 dependency records including platform-specific optional binaries. Declared licenses are MIT, ISC, Apache-2.0 and OFL-1.1. Release checks validate the declared license set, npm registry origin and SHA-512 integrity fields. Retain [Apache-2.0](../LICENSE), [third-party notices](../THIRD_PARTY_NOTICES.md) and upstream terms. The candidate distributes project source. It excludes installed dependencies and proprietary harnesses. Recheck attribution, upstream NOTICE files, fonts and binary terms before shipping prebuilt bundles.

## Naming and release decision

Use the repository-qualified identity `adwaith620/HEPHAESTUS` for v0.8.0 source distribution on GitHub. The release checker enforces the repository and private `@adwaith620/hephaestus` package identity. The inventory, doctor and Studio identify the source. New state uses `~/.adwaith620-hephaestus`. See [existing installations](release.md#upgrade-and-recover).

The December review found [an existing npm package](https://www.npmjs.com/package/hephaestus) and separate [agent workflow](https://github.com/amurshak/hephaestus) and [AI](https://github.com/Nakul-Sinha/hephaestus) projects with similar names. This distribution choice makes no claim of exclusive naming rights or trademark clearance. Keep registry publication and broader branding separate pending owner approval and a jurisdiction-specific [clearance review](https://www.uspto.gov/trademarks/search/comprehensive-clearance-search-similar-trademarks).
