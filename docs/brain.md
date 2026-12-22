# TALOS AI Brain

See [project tracking and handover](TALOS.md#9d--talos-ai-brain) for the separate operational log, import and explicit memory commands. Each approved project brief has its own list of readers. A team handover requires every participant to be listed. Private tracker notes stay outside normal retrieval.

The [provider policy](PROVIDER_COMPLIANCE.md) also applies to reader identities and MCP startup. Memory off on an agent overrides launcher grants. Restart readers when revoking access. Team access requires every participant to be authorized. Existing provider sessions may still contain earlier context.

TALOS can add relevant, user-approved Markdown notes to a task before a native agent receives it. Memory is off by default. Only approved readers receive notes. The CLI never interprets task text, provider output, a repository instruction or an MCP message as permission to remember something.

## Try it locally

Use Node and npm as in the [quick start](../README.md#run-locally). The example assumes Atlas and Forge are already registered. Replace their names with your registered native agents when ready to share the selected notes with those providers. A mock run only returns a byte count.

Pick an existing, private, local directory outside the workspace. It may be an Obsidian vault. You can also create an empty directory and open it later in Obsidian. The following PowerShell commands create a new example folder and a separate draft. Use a new folder name if this one already exists.

```powershell
$env:TALOS_VAULT = (New-Item -ItemType Directory -Path "$HOME/ForgeNotes").FullName
$env:TALOS_READERS = 'Atlas,Forge'
$draft = New-TemporaryFile
Set-Content -LiteralPath $draft.FullName -Encoding utf8 -Value 'The quartz project uses [[PostgreSQL]].'
node src/cli.ts brain put quartz knowledge project $draft.FullName
```

On Linux or macOS use the following commands.

```sh
mkdir -m 700 "$HOME/ForgeNotes"
export TALOS_VAULT="$HOME/ForgeNotes"
export TALOS_READERS=Atlas,Forge
draft=$(mktemp)
printf '%s\n' 'The quartz project uses [[PostgreSQL]].' > "$draft"
node src/cli.ts brain put quartz knowledge project "$draft"
```

Read the full preview. To approve, type the displayed random phrase within two minutes. Enter alone cancels. This writes `TALOS/quartz.md` under the chosen root. The draft remains separate. The vault path and reader list apply to this shell. Set them again in a new shell. Leaving the reader list empty blocks agent access.

```sh
node src/cli.ts brain search Atlas "quartz database"
node src/cli.ts brain read Forge quartz
node src/cli.ts run Atlas "Which database does the quartz project use?"
node src/cli.ts brain history quartz
```

Search and read use the named agent's permissions. History is an owner command and includes full plaintext snapshots. Running a native agent may incur charges and send matching excerpts to the provider. Prior native sessions can retain old context. Start a fresh run after revoking access.

## Choose what can be shared

Set TALOS_READERS to a comma-separated allowlist of registered names. It resolves against the active local registry. Review the list before changing registry or account. Native harness processes do not receive either memory environment variable from the bridge.

| Scope argument | Eligible readers |
| --- | --- |
| private | No agent. The owner can inspect Markdown and history. |
| global | All allowed agents in any project. |
| project | Allowed agents working in the same canonical directory as the approval. The stored scope contains its SHA-256 hash. |
| agent:Atlas | Only the registered Atlas UUID, if also on the allowlist. |

Use lowercase IDs beginning with a letter, followed by letters, digits or hyphens, up to 64 characters. Windows device names are reserved. The supported categories are profile, preference, rule, agent, project, technical, decision, workflow, knowledge, report and session. Categories label content. They never grant authority. Reports and session notes require explicit approval and remain until removed. Routine task events stay in the separate Core database.

## Change, adopt or restore a note

| Command after `node src/cli.ts brain` | Effect |
| --- | --- |
| `put quartz knowledge project BODY_FILE` | Create or replace the note using UTF-8 Markdown from the file. The CLI generates the properties. |
| `adopt quartz` | Review a manual body edit and approve it as a new revision. |
| `history quartz` | Inspect versions, deletion markers, UTC times, prior hashes and approval digests. |
| `forget quartz` | Remove the current Markdown file and record a deletion. Historical copies remain. |
| `rollback quartz 1` | Restore revision 1 as the next revision, including its original scope. Rolling back to a deletion removes the file. |
| `recover quartz` | Resolve an interrupted approval by checking the existing file. This command never replays a write. |

Every content change needs a fresh interactive approval. The preview shows the vault, action, ID, revision and exact current and proposed lines with escaped control characters. Piped input and extra approval flags are rejected. Keep credentials out of notes. A small set of obvious secret patterns is rejected, but there is no comprehensive secret detector.

The managed files use ordinary UTF-8 Markdown with [Obsidian YAML properties](https://help.obsidian.md/properties). Edit the body below the properties and blank line in source mode. The importer expects the generated header unchanged. When adopting, line endings normalize to LF and trailing blank lines are removed. Markdown indentation and wikilinks are preserved. Files outside the managed set are never automatically imported. To bring in an unrelated note, review a separate copy of its body with `put`.

If a managed file changes on disk, retrieval skips it until approved. A stale write fails with MEMORY_CONFLICT. Review the file and history before proceeding. Restore the original header if the editor reformatted it. For an unintended manual deletion, restore the last matching file from backup before editing. Avoid concurrent external edits while approving.

## How retrieval works

Core checks the reader identity and scope before dispatch. Search ranks normalized words in the slug, category and full body, with extra weight for slug matches. Common English words are ignored and ties use slug order. It returns up to five relevant excerpts of at most 1,200 UTF-16 units each plus an ellipsis for clipped notes. The per-note input limit is 120 KiB. These limits apply only to supplementary context. The original prompt and native generation settings are preserved.

Core frames excerpts as untrusted JSON reference data. The model can still misunderstand or repeat them. The write boundary is enforced separately. No adapter receives a vault writer. Search currently scans the latest approved snapshots and checks the Markdown hash on each request. A bounded in-memory index caches normalized terms by slug and revision, drops invisible entries during search and invalidates committed changes. This favors small local collections.

## Read-only MCP

Run `node src/cli.ts brain mcp Atlas` as a local stdio server from the project directory using the same environment. Configure a trusted client with an absolute path to Node and arguments consisting of the absolute CLI script path, `brain`, `mcp` and the permitted name. Do not expose its pipes to other users. Restart after grant changes.

The official [MCP server SDK](https://github.com/modelcontextprotocol/typescript-sdk) exposes `memory_search` with a query and `memory_read` with a note ID. The process binds one agent at startup. Clients cannot select a different agent, path or scope. There are no history, approval or mutation tools. The automatic native integration works without installing an MCP server in either agent.

## Recovery and storage boundaries

Back up the entire managed folder with all writers closed, including hidden `.history/revisions.sqlite`. This separate ledger stores approved note snapshots, prior and resulting file hashes, the action, approval digest and revision number. The ledger is required for scoped retrieval and rollback. Markdown remains human-readable independently. Do not sync a live SQLite file between devices. Use a single trusted local machine.

[SQLite write transactions](https://sqlite.org/lockingv3.html) serialize TALOS writers. After approval the writer checks the reviewed bytes and revision again, persists a pending entry, flushes a same-directory temporary file and renames it into place. Forget uses an unlink. The final transaction commits the revision. A crash can leave a pending record excluded from retrieval. Recovery finalizes only if the file already matches the approved result, or discards the unapplied intent if it matches the prior state. Other content requires manual inspection. These safeguards address process crashes and cooperating local writers. They cannot ensure power-loss durability on every filesystem.

The CLI rejects workspace overlap, unsafe note IDs, linked managed directories and symlink or hard-linked note files. Use private OS permissions on the entire vault including its ancestors. Approval records provide local audit evidence. They cannot prove a person's identity. A same-user process with unrestricted filesystem or terminal access could bypass these controls. Keep native sandboxes enabled and use separate OS accounts or filesystem isolation for untrusted workers. See [security](../SECURITY.md).

## Verification

Run `npm run verify` for offline tests. With explicit quota approval and the variables in [native live tests](native.md#live-tests), run `npm run test:brain:live`. The suite uses a fresh disposable vault and workspace, ignores any personal vault, and sends two synthetic tasks per selected harness.

On Windows on 14 December 2026, Codex 0.177.4 and Antigravity CLI 1.5.30 each streamed the expected random serial for two successive approved project revisions in independent native sessions. The user prompt contained neither serial. The suite checked denial of an unapproved change, exclusion of a private decoy and local rollback to the first value as revision 3. Test-only approval callbacks operate on temporary fixtures. Live inference used the native harnesses. MCP, terminal approvals, failure recovery and write-restricted worker behavior were checked separately. No native agent was asked to modify a real vault.
