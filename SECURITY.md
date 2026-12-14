# Security policy and trust boundaries

Phase 1 is a local development foundation. For a suspected vulnerability, use GitHub's private vulnerability reporting option if enabled. If unavailable, open a minimal issue requesting a private contact channel. Keep exploit details, secrets, prompts and databases out of public issues. Only the current main branch is maintained during development.

## What the current implementation enforces

* The CLI starts no server or native agent. Only the built-in mock is registered. Config files contain identifiers, no shell commands, executable paths to launch or credential fields. Unknown keys fail validation. Prompt content is data.
* Registry writes use parameterized SQL and name uniqueness. State and event writes share a SQLite transaction. Recovery checks local process existence, with no signal delivered. PID reuse or inadequate visibility can leave stale tasks unresolved.
* CLI errors and event metadata use fixed codes. No prompt, raw exception, credential file or output is saved to the task store. Names, model identifiers and adapter-reported metadata are persisted. Never enter sensitive values in these fields.
* The CLI requires an absolute state directory and rejects symlinks at the directory and database leaves. New directories request owner-only Unix permissions. Database contents are plaintext. Use private Windows ACLs or Unix ownership. Parent directories, filesystem races, hard links and same-user processes are outside this protection. Use one local machine per store.
* The runtime trusts its own code, dependencies, OS account, environment, config file selection and private state directory. An in-process adapter has the same rights as the CLI. Abort signals are cooperative. The event log is inspectable and mutable by the OS user. Do not treat it as tamper-proof.

## Gates for future phases

Treat every repository, document, model response, inter-agent message and MCP result as untrusted data. Default to denial. Keep approvals bound to the original user, action, workspace, exact inputs and expiry. Require explicit authorization for pushes, deployment, destructive changes, elevated tools and personal memory changes. Preserve native sandbox and approval controls. A role or agent message cannot grant a permission.

Use documented executable paths, argument arrays without shell interpolation, minimal environments, OS credential stores and isolated workspaces. Bound delegation, consultation and concurrency. Test descendant cleanup on each OS. Constrain filesystem access with native sandboxes or separate OS users before allowing untrusted tools to run near a vault. Application checks alone cannot stop a process with direct write access.

Any future service must bind to loopback, authenticate each client, validate Host and browser Origin, protect state changes from CSRF, authorize each tool and scope event streams. Follow [MCP security guidance](https://modelcontextprotocol.io/specification/latest/basic/security_best_practices). Do not forward bearer tokens between services. Review dependencies, back up data and rehearse migration recovery before upgrades.
