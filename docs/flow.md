# Multi-agent workflows

Phase 9 supports optional step requirements such as `"requires":["runtime/sessions"]`. See [capability inventory](TALOS.md#9c--capability-inventory). The operator-selected agent must be eligible at preflight and step start. For tracked projects, handover is separate from regular note retrieval and requires every participant to have a project grant.

Flow coordinates named agents using a validated dependency graph. TALOS owns scheduling, routing, timeouts and completion rules. An agent in the orchestrator role can synthesize results within the graph. No model can add a participant, change the graph or grant itself tools.

## Run an offline example

Follow the [quick start](../README.md#run-locally) to register the mock agents Atlas and Forge. Run the following commands.

```sh
node src/cli.ts flow run examples/parallel.json
node src/cli.ts flow list
node src/cli.ts flow show WORKFLOW_ID
```

The [parallel example](../examples/parallel.json) runs a planner and an auditor in separate temporary directories. A third step receives both outputs. With the mock, outputs are byte-count receipts. This checks scheduling and persistence only. Mock agents do not advertise persistent sessions, so an advisor assignment requires other adapters.

## Run an Advisor–Worker task

Follow the [native setup](native.md) to register **Guide** with Codex, **Maker** with an eligible session-capable worker and **Inspect** as a separate reviewer. Pick supported models and effort levels from your own account. Names are examples. Edit [advisor.json](../examples/advisor.json) to swap roles or use different registered names. Review the plan and account costs before running.

```sh
node src/cli.ts flow run examples/advisor.json
node src/cli.ts flow ask "Ask Maker with Guide as advisor to design a reading list schema"
```

These are two separate runs. The first includes independent review. The second uses the grammar `Ask WORKER with ADVISOR as advisor to TASK` for one assisted step. Each starts a new workflow. Use a file to configure limits, checks, shared memory, dependencies or review.

The CLI prints the workflow ID to stderr when starting and returns the full report on stdout. While it runs, another terminal using the same state directory can inspect or cancel it.

```sh
node src/cli.ts flow show WORKFLOW_ID
node src/cli.ts flow cancel WORKFLOW_ID
node src/cli.ts flow retry WORKFLOW_ID examples/advisor.json
```

Ctrl+C also signals cancellation. A cancellation request is observed between turns and polled while native tasks run. Check the final status before retrying. A retry is an explicit new run bound to the same normalized configuration, agent UUIDs and canonical workspace. Successful steps are reused with provenance. Incomplete, rejected and blocked steps start fresh sessions. A disagreement reruns the voters and their downstream steps. A retry may incur charges again. Review side effects first. Runs never restart automatically.

## Mid-task consultation

```text
Advisor session A       Engine                         Worker session W
   delegate   --------> validate and route  --------> work on task
   advise     <-------- consult request     <-------- pause with findings
   advice     --------> correlated reply    --------> resume W
                                                      report
                            |
                       independent review in a fresh session
```

1. The designated advisor returns a delegation strategy. Its optional advisorBrief is sent only to that session. The strategy itself is visible to the worker.
2. The worker can finish directly or yield a structured consultation with a question, findings and attempted approach. The engine validates the exact payload and routes it to the configured advisor. No recipient field is accepted from a model.
3. The advisor resumes its original native session and returns guidance. The engine binds the response to the question with a correlation UUID. The worker resumes its own original session with the reply. The arrangement can repeat up to the step limit.
4. A report ends the step. A reviewer receives the supplied criteria and dependency outputs in a fresh session. The reviewer must have a different registered identity from the direct authors and advisors. An independent identity may use the same provider. A rejection fails the step.

The consultation interface is a JSON action at a **native turn boundary**. The logical task remains active through the pause. TALOS reopens the native session for each continuation. There is no mid-token interruption or installation of a model-side plugin. A waiting worker releases its native process before the advisor runs, so a concurrency limit of one works.

| Action | Required fields besides type | Authority |
| --- | --- | --- |
| delegate | strategy | Assigned advisor only, initial turn |
| consult | question, findings, attempted | Worker to its designated advisor |
| advice | guidance | Same advisor session after a consultation |
| report | output | Worker returns the result |
| review | verdict (accept or reject), reason | Dedicated review step |

Control actions must be single JSON objects. Extra routing fields, Markdown fences, malformed messages and unexpected actions fail closed. Plain steps without advisors return text wrapped as a report. A JSON-looking plain report is data. Only declared dependency outputs flow to later tasks. No prompt can create a new step.

## Plan reference

| Field | Behavior |
| --- | --- |
| steps | 1–32 uniquely named nodes, depth at most 8. Each requires id, agent and instruction. |
| role | worker by default. Also main, orchestrator, developer, researcher, planner, reviewer, auditor, tester, specialist and advisor. The dedicated advisor field enables consultation. |
| needs | Up to 16 distinct step IDs. Cycles and missing dependencies fail validation before dispatch. Use one dependency for a pipeline or multiple for a join. |
| advisor, advisorBrief | Optional registered advisor and task-specific instructions. The worker and advisor must be distinct and support native session resume. Never put secrets in a brief. |
| consultations | 1–8 per assisted step, default 2. At most two initial turns plus two per consultation. Unused consultations cost no turns. |
| expectedSha256 | Optional lowercase hex SHA-256 of exact UTF-8 output. Computed locally. The expected digest is excluded from model prompts. |
| concurrency | 1–4 slots per workflow, default 1. Ready steps run in bounded batches. A parallel plan gives each step a separate empty temporary directory, removed after the step. It does not copy the project. The default sequential mode uses the invocation directory. |
| timeoutSeconds | Workflow wall-clock limit, default 1800, allowed 1–86400. Native model output and reasoning settings are unchanged. |
| consensus | Optional list of 2–16 distinct independent root steps with different agents and no advisors. Requires exact output digest agreement before their results can be consumed. Agreement does not prove correctness. |
| sharedMemory | Off by default. When true, explicitly grant every participant access in TALOS_READERS and set TALOS_VAULT. Only matching global and current-project notes can enter the team context. |

For an orchestrator–worker pipeline, put a planner first, name it in each worker's needs, then join their reports in an orchestrator step. For generator–critic, attach a reviewer to the generator. For independent consensus, choose a set of root step IDs as voters. Role changes are per plan and require no restart.

## Evidence and boundaries

Reports contain each step's state, individual turn outputs, message envelopes, native session IDs, task references, digests, errors and a consolidated view. Use `node src/cli.ts task TASK_ID` for model metadata and `events TASK_ID` for task transitions. Message order reflects actual routing. The step dependencies identify data recipients. A successful turn can still produce an invalid action or fail verification. Check the overall state before using a deliverable. An unchecked answer or favorable review has no independent verification.

Schema version 2 adds a workflows table to the current local store in one transaction. Back up the database before upgrading. Older versions reject version 2. Flow checkpoints on stage changes and completed turns. If the owning process exits unexpectedly, inspecting the run reconciles it as interrupted when the OS confirms the owner is gone. Use `recover` for unfinished individual tasks. Earlier turns can remain in native history. A workflow task cannot be resumed through the standalone resume command.

Workflow reports persist plaintext agent outputs, which may echo prompts, reference notes and sensitive data. Common credential patterns are rejected, but this is not exhaustive. Review every recipient, provider, local harness, plan file and workspace first. The workflow asks agents to avoid tools and filesystem edits. Native sandboxes and OS permissions remain essential. Temporary directories separate working paths and do not confine an unrestricted process. See [security](../SECURITY.md).

## Test evidence

`npm run verify` exercises protocol fixtures offline. Check [policy](PROVIDER_COMPLIANCE.md) and declare both single and workflow modes for every participant. Antigravity is restricted to individual sessions. For a five-turn live test, set TALOS_LIVE to workflow, LIVE_CODEX_MODEL and LIVE_CODEX_EFFORT for the advisor and reviewer, plus LIVE_WORKER_ADAPTER, LIVE_WORKER_PROVIDER, LIVE_WORKER_MODEL and optionally LIVE_WORKER_EFFORT. Choose a worker with sessions and exact selection reports. For OpenCode with llama.cpp select opencode and llamacpp and a qualified model ID. See [the local setup](ecosystem.md#running-opencode-with-llamacpp). For local inference use managed and llamacpp, ollama or lmstudio. For private servers select managed and custom or private. See [setup](ecosystem.md). These tests may cost money. Run `npm run test:flow:live`. The test creates disposable state, a temporary project and an approved synthetic note. It does not use a personal vault.

Historical result before the current restrictions. On Windows on 14 December 2026, five native turns passed using Codex 0.177.4 (gpt-6.3-astra, low) and Antigravity CLI 1.5.30 (gemini-4-hydrogen, low). The worker obtained a random prefix from project memory and requested a second random value available initially only to the advisor. Both original sessions resumed. The worker returned the composite identifier, a separate Codex reviewer accepted it, and the host checked the SHA-256 digest, wrote an inert temporary text artifact and verified its bytes. The test also checked session linkage, stored message order, requested versus reported settings, denied memory deletion and report persistence after reopening SQLite. These checks establish the observed workflow behavior. They do not independently attest to provider inference or autonomous code editing.
