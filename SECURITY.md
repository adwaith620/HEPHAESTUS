# Security policy and trust boundaries

Phase 7 is a local release candidate. Read the [audit findings and remaining risks](docs/audit.md). For a suspected vulnerability, use GitHub's private vulnerability reporting option if enabled. If unavailable, open a minimal issue requesting a private contact channel. Keep exploit details, secrets, prompts and databases out of public issues. Only the current main branch is maintained during development.

## What the current implementation enforces

* Only the explicit Studio command opens a listening port. Native operations start the selected local agent over stdio. The mock remains offline. Config files contain identifiers, no shell commands, executable paths to launch or credential fields. Unknown keys fail validation. Prompt content is data.
* Registry writes use parameterized SQL and name uniqueness. State and event writes share a SQLite transaction. Recovery checks local process existence, with no signal delivered. PID reuse or inadequate visibility can leave stale tasks unresolved.
* CLI errors and event metadata use fixed codes. Individual task rows exclude prompts, raw exceptions and outputs. Workflow reports in the same database retain agent messages and outputs. Names, model identifiers and adapter-reported metadata are persisted. Never enter sensitive values in these fields.
* The CLI requires an absolute state directory. It rejects symlinks at the directory leaf and checks database files and SQLite sidecars for links before opening. New directories request owner-only Unix permissions. Databases and [snapshots](docs/release.md) contain plaintext. Use private Windows ACLs or Unix ownership. Parent directories, filesystem races and same-user processes remain trusted. Use one local machine per store.
* The runtime trusts its own code, dependencies, OS account, environment, config file selection, installed native executables and private state directory. Review PATH, any executable override and the current workspace before running native commands. An in-process adapter has the same rights as the CLI. Abort signals are cooperative. The event log is inspectable and mutable by the OS user. Do not treat it as tamper-proof.

## Studio

The [Studio server](docs/studio.md) binds an ephemeral port on 127.0.0.1 and checks the Host header. Its public surface contains only the HTML shell and local JS and CSS. All API actions including reads require JSON POST, an exact Origin, same-origin Fetch Metadata when supplied, and a fresh process-specific 256-bit bearer key. There is no CORS grant, WebSocket, proxy or network login. The private launch link carries the key in a fragment. The UI removes the fragment and retains the key in tab session storage for reloads. Keep the terminal and browser profile private. Do not expose the port through tunnels or share the link. Stop the process to invalidate access.

The key authorizes the whole operator interface including provider spending, workspace inspection and vault editing. Anyone with this key can approve changes. Browser defenses do not protect against same-user malware, privileged extensions or a compromised renderer. Studio never renders provider text or Markdown as HTML. Requests are limited to 1 MiB. Studio holds up to four active chats or one workflow per process. Its task history is workspace-scoped. The agent registry and operator vault can span multiple workspaces. Saved workflows and runtime reports contain plaintext. Git output may contain secrets. Do not use an untrusted workspace or Git configuration. Inspecting changes does not stage or commit files.

## Native execution

The [native bridge](docs/native.md) runs reviewed binaries directly with fixed arguments and an environment allowlist. Native credentials, extensions, network traffic and history remain under the harness's control. Native discovery can initialize services and open empty sessions. Use trusted workspaces, hooks and MCP servers only. CLI registration is a local user action and a configuration may select a real provider. Review it before use.

Codex requests a read-only sandbox. Antigravity requests its terminal sandbox and rejects advertised auto or accept-edits modes. Neither adapter grants approval requests. Native pre-authorized tools can still act within their own policies. Session IDs are sensitive metadata. SQLite checks identity and workspace before resume. It cannot detect activity in another client or direct changes to the OS account. Cancellation sends the native interrupt when available and terminates a stuck direct child after a grace period. Detached descendants and remote work may outlive the client. Verify native state after interruption.

## Additional providers

[Provider profiles](docs/providers.md) are operator-controlled process settings. Only configure trusted executables, arguments, endpoints and native profiles. A named registration can invoke any profile the local operator has enabled. Review the environment on every run, especially before resuming a session. The registry does not pin executable contents, endpoints or native accounts. Changing a profile can change the recipient of prompts and granted memory.

The HTTP adapter sends a profile's bearer key to its selected API base over HTTPS or loopback HTTP and rejects redirects. Loopback is a trust boundary. Verify which application owns the port. A local gateway can transmit content to remote services. Claude Code can receive its own Anthropic environment variables. Other harnesses do not receive them from the bridge. Native settings, instructions and hooks can still access local resources. Never embed credentials in ACP arguments, URL paths, IDs or registrations. Some ACP model identifiers include a provider or host name and will be saved as metadata.

## Shared memory

[Shared AI Brain](docs/brain.md) requires a user-selected local vault and an explicit reader allowlist. Set environment variables yourself in a trusted shell. Do not load them from untrusted projects. Keep the vault and its plaintext revision ledger out of agent workspaces, Git and live database sync. The CLI blocks configured vault and workspace overlap before native dispatch. Use restrictive OS permissions, trusted parent directories and separate accounts for untrusted code.

Only the interactive CLI and authenticated Studio editor offer memory approvals. Studio binds each two-minute, single-use approval to the exact preview and rejects stale revisions. Every change has a short-lived challenge and a digest of the preview. The programmatic confirmation callback is trusted host code. Never expose it to a model, remote caller or plugin. Treat Markdown, terminal content and retrieved text as untrusted. The [MCP tools](https://modelcontextprotocol.io/specification/latest/server/tools) are read-only. They rely on a trusted local stdio client and process environment. There is no network endpoint.

File checks and revision hashes detect ordinary edits and conflicts. They cannot defend against hostile parent-directory replacement, a compromised host, direct same-user SQLite edits or arbitrary processes controlling a terminal. A restricted [Node permission model](https://nodejs.org/api/permissions.html) test verifies denial in a test process. It does not certify any native sandbox. Review actual provider file and network access before sharing sensitive notes. Revocation and rollback affect future retrieval only.

## Multi-agent workflows

Treat a workflow file as a request to invoke all listed harnesses and share results on every declared dependency. Verify the file, recipients, quotas and local environment. Never start an unreviewed plan from a third party. The runtime validates the graph and binds each consultation to its configured advisor. Models cannot extend the graph or select arbitrary recipients. The CLI requires explicit team memory opt-in with grants for every participant. It excludes private and agent-specific notes from team retrieval.

The [workflow guide](docs/flow.md) describes limits, evidence and retention. Every report may contain sensitive input echoed by a model. The small credential-pattern filter is not exhaustive. Protect core.sqlite, terminal logs and backups. Parallel workspaces are disposable working directories. They provide no OS security boundary. Native approval controls and local access restrictions remain necessary. Never execute model-generated report text as commands.

## Gates for future phases

Treat every repository, document, model response, inter-agent message and MCP result as untrusted data. Default to denial. Keep approvals bound to the original user, action, workspace, exact inputs and expiry. Require explicit authorization for pushes, deployment, destructive changes, elevated tools and personal memory changes. Preserve native sandbox and approval controls. A role or agent message cannot grant a permission.

Use documented executable paths, argument arrays without shell interpolation, minimal environments, OS credential stores and isolated workspaces. Bound delegation, consultation and concurrency. Test descendant cleanup on each OS. Constrain filesystem access with native sandboxes or separate OS users before allowing untrusted tools to run near a vault. Application checks alone cannot stop a process with direct write access.

Any future service must bind to loopback, authenticate each client, validate Host and browser Origin, protect state changes from CSRF, authorize each tool and scope event streams. Follow [MCP security guidance](https://modelcontextprotocol.io/specification/latest/basic/security_best_practices). Do not forward bearer tokens between services. Review dependencies, back up data and rehearse migration recovery before upgrades.
