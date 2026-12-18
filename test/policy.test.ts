import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { authorize, decision, manifest, routes } from '../src/policy.ts'
import { Core } from '../src/core.ts'
import { Store } from '../src/store.ts'
import { mock } from '../src/mock.ts'
import { runFlow } from '../src/flow/engine.ts'

test('policy validates version, expiration, mode, authentication and suspended paths', () => {
  const rule = routes.find((r) => r.adapter === 'antigravity')!
  assert.equal(decision(rule, 'native', 'single', rule.reviewed), 'VERIFIED_CONDITIONAL')
  assert.equal(decision(rule, 'native', 'workflow', rule.reviewed), 'PENDING_REVIEW')
  assert.equal(decision(rule, 'token', 'single', rule.reviewed), 'PENDING_REVIEW')
  assert.equal(decision(rule, 'native', 'single', rule.expires!), 'POLICY_CHANGED')
  assert.equal(
    decision({ ...rule, classification: 'POLICY_CHANGED' }, 'native', 'single', rule.reviewed),
    'POLICY_CHANGED',
  )
  assert.throws(() => manifest.parse({ ...rule, version: 2 }))
  assert.throws(() => authorize('acp', 'proxy'), /PROHIBITED/)
  assert.equal(authorize('mock', 'offline').classification, 'VERIFIED_PERMITTED')
})

test('operator declarations narrow a route and cannot authorize unreviewed paths', (t) => {
  const old = process.env
  process.env = { ...old, HEPHAESTUS_PERMITS: 'codex/openai/chatgpt/single,acp/opencode/native/single' }
  t.after(() => {
    process.env = old
  })
  assert.equal(authorize('codex', 'openai').auth, 'chatgpt')
  assert.throws(() => authorize('codex', 'openai', 'workflow'), /PERMIT_REQUIRED/)
  assert.throws(() => authorize('acp', 'opencode'), /PENDING_REVIEW/)
  assert.throws(() => authorize('unknown', 'custom'), /PENDING_REVIEW/)
  process.env.HEPHAESTUS_PERMITS += ',codex/openai/apiKey/single'
  assert.throws(() => authorize('codex', 'openai'), /PERMIT_REQUIRED/)
})

test('pending paths cannot launch, read memory or run via restored agents and flows', async (t) => {
  const store = new Store(':memory:')
  t.after(() => store.close())
  let calls = 0
  const peer = {
    ...mock,
    key: 'openai-compatible',
    async discover() {
      calls++
      throw Error()
    },
  }
  const core = new Core(store, [peer], {
    search() {
      calls++
      return []
    },
    read() {
      throw Error()
    },
  })
  const agent = store.register({
    name: 'Prior',
    adapter: peer.key,
    provider: 'freellm',
    id: randomUUID(),
    model: 'demo',
  })
  await assert.rejects(core.discover(peer.key, 'freellm'), /PENDING_REVIEW/)
  assert.equal((await core.run(agent.name, 'task')).task.error, 'PENDING_REVIEW')
  await assert.rejects(
    runFlow(store, [peer], { steps: [{ id: 'one', agent: 'Prior', instruction: 'task' }] }),
    /PENDING_REVIEW/,
  )
  assert.equal(calls, 0)
})

test('stateless profiles reject origin changes, local credentials and cloud routing', (t) => {
  const old = process.env
  process.env = {
    ...old,
    HEPHAESTUS_PERMITS: 'openai-compatible/ollama/local/single,openai-compatible/openai/apiKey/single',
    HEPHAESTUS_API_OLLAMA_URL: 'http://127.0.0.1:11434/v1/',
    HEPHAESTUS_API_OPENAI_URL: 'https://api.openai.com.example/v1',
  }
  delete process.env.HEPHAESTUS_API_OLLAMA_KEY
  t.after(() => {
    process.env = old
  })
  assert.equal(authorize('openai-compatible', 'ollama').auth, 'local')
  assert.throws(() => authorize('openai-compatible', 'openai'), /INVALID_ENDPOINT/)
  assert.throws(() => authorize('openai-compatible', 'ollama', 'single', 'test:cloud'), /PENDING_REVIEW/)
  process.env.HEPHAESTUS_API_OLLAMA_KEY = 'value'
  assert.throws(() => authorize('openai-compatible', 'ollama'), /AUTH_REQUIRED/)
})

test('a changed Codex billing method cannot inherit a registration or start a workflow', async (t) => {
  const old = process.env
  process.env = { ...old, HEPHAESTUS_PERMITS: 'codex/openai/chatgpt/single,codex/openai/apiKey/workflow' }
  const store = new Store(':memory:')
  t.after(() => {
    store.close()
    process.env = old
  })
  const peer = { ...mock, key: 'codex', discover: () => mock.discover('offline', new AbortController().signal) }
  const core = new Core(store, [peer])
  const agent = await core.register({ name: 'Original', adapter: 'codex', provider: 'openai', model: 'mock-v1' })
  assert.equal(agent.auth, 'chatgpt')
  await assert.rejects(
    runFlow(store, [peer], { steps: [{ id: 'a', agent: agent.name, instruction: 'task' }] }),
    /AUTH_REQUIRED/,
  )
  process.env.HEPHAESTUS_PERMITS = 'codex/openai/apiKey/single'
  assert.equal((await core.run(agent.name, 'task')).task.error, 'AUTH_REQUIRED')
  await assert.rejects(new Core(store, [mock]).discover('mock', 'freellm'), /UNSUPPORTED_PROVIDER/)
})
