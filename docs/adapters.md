# Writing an adapter

Start with [SDK v1](sdk.md). Add an application-reviewed manifest and pass the contract suite before exposing a new path. The application owns policy and validates it at discovery and dispatch.

Use [Adapter](../src/contract.ts) and the [offline example](../src/mock.ts). This is an in-process TypeScript interface. It is still evolving. Protocol-specific framing, SDKs, authentication and process management belong behind this interface.

1. Choose a unique adapter key. Implement `discover(provider, signal, model?)` with concrete model IDs and exact accepted effort tokens per model. Report cancellation, streaming and session support truthfully. Query the selected model before interpreting an empty effort list. Some harnesses only expose effort for the active model. Reject unsupported providers. Do not invent a menu when discovery fails.
2. Implement `execute({taskId, agent, configured, prompt, signal, resume?, onDelta?})`. Use the validated selection unchanged. Never infer effort from the prompt or silently switch provider. Respect abort and finish cleanup before settling. Return `{ output, reported, sessionId? }` where reported is null or a model ID and optional effort in a selection object. Copying configured into reported is valid only for the deterministic mock that implements its own selection.
3. Map known errors to `Fault` codes, including `QUOTA_EXHAUSTED`. Other exceptions become `ADAPTER_FAILED`. Exception text must stay private. Never interpret model text as configuration, authorization or proof of completion.
4. Supply the reviewed adapter in the composition root, for example `new Core(store, [mock, myAdapter])`. Users select an allowlisted key. Never import an arbitrary module from registration data. The CLI wires the offline mock, [native bridge](native.md) and [additional providers](providers.md).
5. Test with synthetic fixtures. Cover unsupported settings at registration and dispatch, missing and contradictory reports, malformed payloads, cancellation, safe errors, quota exhaustion, permission denial and process cleanup where applicable. Keep network calls out of CI. Use explicit opt-in before any live verification.

Session-based adapters can also implement `executeConnected(context)`. Core prefers it when available. Open the selected native session, pass its freshly discovered capabilities to `context.prepare(info)` once and use the returned execution object for that session. Propagate rejection before sending a prompt. See the [ACP implementation](../src/native/acp.ts). Registration still calls discovery separately.

## Single-task workflow example

```ts
import { Core } from './src/core.ts'
import { mock } from './src/mock.ts'
import { Store } from './src/store.ts'

const store = new Store(':memory:')
try {
  const core = new Core(store, [mock])
  const agent = await core.register({
    name: 'Local', adapter: 'mock', provider: 'offline', model: 'mock-v1',
  })
  const { task } = await core.run(agent.name, 'Check the dispatch path')
  console.log(store.events(task.id))
} finally {
  store.close()
}
```

Stream only current-turn assistant text via onDelta. On resume, require the original native session ID. Decline approval requests until an explicit approval broker exists. See [native execution](native.md). Treat all adapter code as trusted executable code. Isolate untrusted extensions out of process before loading them.
