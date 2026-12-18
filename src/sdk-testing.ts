import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Core } from './core.ts'
import { Store } from './store.ts'
import { bindAdapter, describe, registration, type Adapter } from './sdk.ts'

// Only call with a deterministic test transport. A paired harness test may
// consume two turns and must never be scheduled against provider accounts in CI.
export async function checkAdapter(adapter: Adapter, input: unknown, prompt: string, expected: string) {
  const config = registration.parse(input)
  const { policies } = bindAdapter(adapter)
  const rule = policies.find((p) => p.provider === config.provider)
  assert.ok(rule)
  assert.equal(config.adapter, adapter.key)
  const store = new Store(':memory:')
  try {
    const core = new Core(store, [adapter])
    const signal = AbortSignal.timeout(15000)
    const info = await core.discover(adapter.key, config.provider, signal, config.model)
    const identity = await core.register(config, signal)
    const bad = 'unsupported-' + randomUUID()
    await assert.rejects(core.register({ ...config, model: bad }, signal), /UNSUPPORTED_MODEL/)
    await assert.rejects(core.register({ ...config, effort: bad }, signal), /UNSUPPORTED_EFFORT/)
    let stream = ''
    const result = await core.run(identity.name, prompt, signal, {
      onDelta: (text) => {
        stream += text
      },
    })
    assert.equal(result.task.state, 'succeeded')
    assert.ok(result.output === expected, 'Unexpected adapter output')
    if (info.streaming) assert.ok(stream === expected, 'Unexpected stream')
    assert.equal(result.task.verified, null)
    assert.equal(result.task.configured?.model, identity.model)
    if (info.sessions) {
      assert.ok(result.task.sessionId)
      const resumed = await core.run(identity.name, prompt, signal, { resumeFrom: result.task.id })
      assert.equal(resumed.task.state, 'succeeded')
      assert.ok(resumed.task.sessionId === result.task.sessionId)
    }
    const stopped = await core.run(identity.name, prompt, AbortSignal.abort())
    assert.equal(stopped.task.state, 'cancelled')
    return describe(rule, info)
  } finally {
    store.close()
  }
}
