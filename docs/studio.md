# TALOS Studio

Studio is a local graphical interface to the same agent registry, tasks, workflows and Markdown vault as the CLI. Use a trusted checkout and an up-to-date Node 24 or 26 release. Installation is described in the [quick start](../README.md#run-locally).

```sh
npm run setup
npm run studio
```

Open the private link printed in the terminal. Keep the terminal running and press Ctrl+C to stop. The link gives full local operator access, including the ability to invoke real agents. Keep it out of logs, screenshots and chat. A restart creates a new port and key. Keep Studio private. The separate [TALOS MCP listener](TALOS.md#9e--talos-mcp) is opt-in. See [desktop and background controls](TALOS.md#9f--desktop).

![Studio with the unassigned research workflow template, connections, timeline and step editor](studio.png)

## Choose a workspace

The default workspace is the checkout. To run against another trusted directory, launch from the checkout with `npm run studio -- "/absolute/path/to/project"`. One server owns one workspace. Restart to switch. Workspace displays the actual path, loaded adapters and recorded task counts. **Inspect changes** runs read-only Git status and staged and unstaged diffs for the selected directory. It omits untracked file contents and refuses very large diffs. Review repository settings first. Git filters and native agents run under your OS account.

Use a private absolute `TALOS_HOME` for a separate registry. The registry is shared across workspaces within that home. Workspace-specific team settings, saved workflows and run history follow the canonical directory. Use a separate home and vault for unrelated trust boundaries.

## Connect and chat

1. In **Agents**, select **New agent** and a harness. Choose **Offline mock** to explore without a provider. Native agents require a working standalone installation. See [Codex and Antigravity](native.md) and [additional providers](providers.md). API and generic ACP profiles must be configured in the server environment.
2. Enter a unique name, select **Discover models** and choose an exact ID. Discovery can open a native session. Select an available effort or leave the provider default. Register a new identity to change the model or provider. Existing registrations keep their original selection.
3. Select a main agent and optional default advisors, then save team settings. Advisor cycles are rejected. Defaults prefill newly assigned workflow steps. An advisor receives a consultation only within an explicitly confirmed workflow.
4. In **Chat**, choose a conversation or use the unified view. A leading `@Name` sends that turn to the named agent. Other agents do not receive the chat transcript. The main agent is the default, followed by the first registered identity if no main is selected. Native conversations continue the latest successful session for that agent. Stateless adapters receive a single message. Use **New session** for a fresh start.
5. Use **Stop** to request cancellation. Closing the tab interrupts its streaming chat. Chat text is held in the tab, and the task history keeps metadata. Native providers can retain transcripts. **Runs** shows the ordered events and model evidence. A successful native task with a session can be resumed from there.

## Design and inspect a workflow

* Click the workflow name to start blank, load a saved plan or open the four-step template. Templates have no assigned agents. Drag cards to reposition them, drag the canvas to pan and use the lower-left zoom, fit and layout controls.
* Select a step to edit its name, role, instructions and agent. **Add step** creates a dependent of the selected step. Click a lower port, then a destination card to toggle the connection. The dependency checklist provides the same control. The engine validates the complete graph. Reviewers need separate identities and at least one input.
* Choose an advisor and consultation limit on a worker to enable mid-task consultation. Both agents need native session support. Workflow settings control parallelism, timeout and shared memory. With multiple parallel slots, steps use disposable directories. See [workflow semantics](flow.md).
* **Save** writes a named plan, including its instructions and layout, in plaintext. Unsaved edits last only in the open editor. **Run workflow** presents the selected agents, instructions and limits for confirmation. Live providers may consume quota. Leaving the page does not cancel a workflow.
* The execution drawer follows actual step states, routed messages and individual and consolidated reports. Stop a running workflow or retry a failed run with its original configuration while it is open. Use **Runs** to inspect persisted results after a reload. The CLI supports retry with the original JSON configuration. No output is independently verified unless a separate check supplies evidence.

## Manage shared memory

In **Memory**, choose **Use local vault** to explicitly open or create the fixed StudioVault directory in the private state folder. This selection is remembered for this workspace. Alternatively, set `TALOS_VAULT` before starting Studio to select an existing absolute directory outside the workspace. The environment choice takes precedence. The CLI uses the environment variable, so point it at the same folder to share the vault.

Set `TALOS_READERS` before launch to a comma-separated list of registered names to grant retrieval. Inspect the grants in **Permissions**. Private notes stay out of agent retrieval. Team runs require explicit shared memory and grants for every participant. Register only trusted agents under granted names.

Search by note ID, body or category. Select a scope and category, edit Markdown and review the exact change. Approval expires after two minutes. A changed revision invalidates the preview. **History** can restore a prior revision with a new approval. **Forget** removes the current Markdown file while retaining history. Review edits made in Obsidian before adopting them. For crash recovery see [Shared AI Brain](brain.md). Native permission requests remain denied by the bridge. The browser cannot relax native tool restrictions.

## Verification

`npm run verify` runs type checking and offline tests including loopback authentication, workspace scoping, request validation, approval replay, conflicts and cancellation. `npm run test:studio` uses Playwright Core and an installed Microsoft Edge by default. Set `STUDIO_BROWSER=chrome` to use installed Chrome. With TALOS_LIVE unset it uses only the offline mock, a temporary directory, a disposable vault and in-memory registry.

The current test uses two separate Codex registrations with single and workflow permits under [the current policy](PROVIDER_COMPLIANCE.md). To exercise it, discover exact local options first and set the following variables in a trusted shell. The test uses real provider quota. The example uses PowerShell.

```powershell
$env:TALOS_LIVE = 'studio-codex'
$env:LIVE_CODEX_MODEL = 'CODEX_MODEL_ID'
$env:LIVE_CODEX_EFFORT = 'CODEX_EFFORT'
npm run test:studio
```

On 18 December 2026 the Windows Edge test passed with two separate Codex registrations. It checked memory approval and retrieval, a chat mention, a two-step live handoff, a reopened report and mobile navigation.

Historical result before the delegation restriction. On 16 December 2026, the Windows Edge test registered Codex (gpt-6.3-astra, low) and Antigravity (gemini-4-hydrogen, low) through Studio. It cancelled a memory preview, approved a new preview, opened its history and retrieved the random reference code through a Codex mention. A two-step workflow passed the code from Antigravity to Codex and checked both replies. The browser reopened the report after reload, checked both routed messages and exercised narrow-screen navigation. These are local observations. They do not establish upstream inference identity or provider performance.

## Phase 8 catalogue

Open Agents → Catalogue to search the policy index. Filter Native, General purpose, API, Local, ACP, Community, Custom or Offline. Refresh ACP registry contacts the official CDN and replaces cached metadata only. A registry project link leaves the app. Inspect publisher and license before considering software. An executable detection or successful discovery is insufficient to establish account access.

Review the selected profile and [launcher requirements](PROVIDER_COMPLIANCE.md). Configure credentials, hashes and trusted paths outside the browser and restart. Use Connect or New agent, discover actual settings, select a model and optionally an advertised effort. Identity, role and access controls let you edit the display name, default workflow role, instructions, current workspace binding, tool policy and memory restriction. Native controls stay in the native client. Memory can only narrow an existing launcher grant. Instructions are plaintext in the registry and are sent to the chosen agent.

Check validates model settings without an inference prompt. Test inference asks before sending a fixed random challenge in a temporary registration with memory off. An exact response does not prove model identity. The provider may store the turn. Send a minimal chat turn to test inference if authorized to spend quota. Runs shows selection evidence and reported token usage where supplied. Mentions, team settings and plans use the permanent handle. Editing keeps the UUID and invalidates stale session resumes. Duplicate uses a new handle and starts with memory off. Retire hides the agent and reserves the original name so history and grants cannot transfer. Reassign affected saved workflows before reuse. Back up first.
