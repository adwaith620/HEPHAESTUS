import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { acpAdapter } from '../src/native/acp.ts'
import { managed, profile } from '../src/providers/managed.ts'
import { Core } from '../src/core.ts'
import { Store } from '../src/store.ts'
import { runFlow } from '../src/flow/engine.ts'
import { mock } from '../src/mock.ts'
import { catalogue } from '../src/studio/catalogue.ts'

const config = { name: 'Local', adapter: 'managed', provider: 'custom', model: 'sample' }
test('private profiles require an exact authority and never expose the launch key to Studio', (t) => {
  const old = process.env
  t.after(() => {
    process.env = old
  })
  const host = 'inference.example.org'
  const profileJSON = (url: string) => JSON.stringify({ url, models: { sample: [] } })
  process.env = {
    ...old,
    HEPHAESTUS_MANAGED_PRIVATE_HOST: host,
    HEPHAESTUS_PERMITS: 'managed/private/bearer/single',
    HEPHAESTUS_MANAGED_PRIVATE: profileJSON('https://' + host + '/v1'),
  }
  delete process.env.HEPHAESTUS_MANAGED_PRIVATE_KEY
  const card = () => catalogue([managed()], []).find((r) => r.provider === 'private')!
  assert.equal(card().active, false)
  assert.equal(card().reason, 'AUTH_REQUIRED')
  process.env.HEPHAESTUS_MANAGED_PRIVATE_KEY = 'fixture-credential'
  assert.equal(card().active, true)
  assert.doesNotMatch(JSON.stringify(card()), /fixture-credential/)
  for (const url of [
    'http://' + host + '/v1',
    'https://' + host + '@other.example.org/v1',
    'https://' + host + '.other.org/v1',
    'https://' + host + '/v1?redirect=1',
  ]) {
    process.env.HEPHAESTUS_MANAGED_PRIVATE = profileJSON(url)
    assert.equal(card().reason, 'INVALID_ENDPOINT')
  }
})
const answer = (content: string) => ({
  model: 'sample',
  choices: [{ message: { content }, finish_reason: 'stop' }],
  usage: { prompt_tokens: 4, completion_tokens: 2 },
})
async function setup(t: TestContext, replies: unknown[], settings = {}) {
  const old = process.env
  const store = new Store(':memory:')
  const bodies: string[] = []
  const server = createServer(async (req, res) => {
    assert.equal(req.headers.authorization, undefined)
    if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: 'sample' }, { id: 'other' }] }))
    assert.equal(req.url, '/v1/chat/completions')
    let data = ''
    for await (const chunk of req) data += chunk
    bodies.push(data)
    const reply = replies.shift()
    if (typeof reply === 'string') {
      res.setHeader('content-type', 'text/event-stream')
      res.end(reply)
    } else res.end(JSON.stringify(reply))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    process.env = old
    store.close()
    server.close()
    server.closeAllConnections()
  })
  const addr = server.address()
  assert.ok(addr && typeof addr !== 'string')
  process.env = {
    ...old,
    HEPHAESTUS_PERMITS: 'managed/custom/local/single,managed/custom/local/workflow',
    HEPHAESTUS_MANAGED_CUSTOM: JSON.stringify({
      url: 'http://127.0.0.1:' + addr.port + '/v1',
      models: { sample: [], missing: [] },
      discovery: 'models',
      ...settings,
    }),
  }
  delete process.env.HEPHAESTUS_MANAGED_CUSTOM_KEY
  const adapters = [managed(), mock]
  const core = new Core(store, adapters)
  await core.register(config)
  return { adapters, core, store, bodies }
}

test('configured capabilities intersect discovery, bound sessions, usage and strict tools', async (t) => {
  const tool = {
    model: 'sample',
    usage: { prompt_tokens: 4, completion_tokens: 2 },
    choices: [
      {
        message: {
          tool_calls: [
            { id: 'one', type: 'function', function: { name: 'word_count', arguments: '{"text":"two words"}' } },
          ],
        },
        finish_reason: 'tool_calls',
      },
    ],
  }
  const { core, bodies } = await setup(
    t,
    [tool, answer('{"count":2}'), answer('{"again":2}'), answer('invalid')],
    { tools: ['word_count'], json: true },
  )
  await assert.rejects(core.register({ ...config, name: 'Two', model: 'missing' }), /UNSUPPORTED_MODEL/)
  const first = await core.run('Local', 'count')
  assert.equal(first.task.state, 'succeeded', first.task.error ?? 'unexpected failure')
  assert.deepEqual(first.task.usage, { input: 8, output: 4 })
  assert.match(bodies[1]!, /"role":"tool"/)
  const next = await core.run('Local', 'again', undefined, { resumeFrom: first.task.id })
  assert.equal(next.task.sessionId, first.task.sessionId)
  assert.match(bodies[2]!, /count/)
  assert.equal((await core.run('Local', 'test')).task.error, 'INVALID_RESPONSE')
})

test('managed Advisor and Worker consult and resume through a local protocol peer', async (t) => {
  const { core, store, adapters, bodies } = await setup(t, [
    answer('{"type":"delegate","strategy":"check"}'),
    answer('{"type":"consult","question":"what","findings":"one","attempted":"read"}'),
    answer('{"type":"advice","guidance":"two"}'),
    answer('{"type":"report","output":"done"}'),
  ])
  await core.register({ ...config, name: 'Guide' })
  const report = await runFlow(store, adapters, {
    steps: [{ id: 'a', agent: 'Local', advisor: 'Guide', instruction: 'task' }],
  })
  assert.equal(report.state, 'succeeded')
  assert.equal(report.messages.length, 4)
  assert.match(bodies[3]!, /attempted/)
  assert.equal(report.results[0]?.turns[0]?.adapter, 'managed')
})

test('managed advisor and a scripted Kiro ACP worker share only authorized context and resume independently', async (t) => {
  const { store, adapters, bodies } = await setup(t, [
    answer('{"type":"delegate","strategy":"check hue"}'),
    answer('{"type":"advice","guidance":"use cobalt"}'),
  ])
  const dir = mkdtempSync(resolve(tmpdir(), 'heph-mixed-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  process.env.HEPHAESTUS_PERMITS += ',kiro/aws/native/single,kiro/aws/native/workflow'
  const worker = acpAdapter('kiro', () => ({
    identity: 'peer',
    file: process.execPath,
    args: [resolve('test/fixtures/harness.mjs'), 'consult', resolve(dir, 'methods')],
  }))
  const team = [...adapters, worker]
  const core = new Core(store, team)
  const a = await core.register({ name: 'Maker', adapter: 'kiro', provider: 'aws', model: 'demo', effort: 'low' })
  const b = store.agent('Local')
  const plan = {
    sharedMemory: true,
    steps: [{ id: 'a', agent: a.name, advisor: b.name, instruction: 'quartz task' }],
  }
  let reads = 0
  const reader = {
    search() {
      reads++
      return [{ id: 'quartz', category: 'project' as const, body: 'quartz reference', revision: 1 }]
    },
    read(): never {
      throw Error('Unexpected full note read')
    },
  }
  await assert.rejects(runFlow(store, team, plan, { memory: { reader, allowed: [a.id] } }), /PERMISSION_DENIED/)
  assert.equal(reads, 0)
  const flow = await runFlow(store, team, plan, { memory: { reader, allowed: [a.id, b.id] } })
  assert.equal(flow.state, 'succeeded')
  assert.equal(flow.results[0]?.output, 'cobalt')
  assert.deepEqual(
    flow.messages.map((m) => m.payload.type),
    ['delegate', 'consult', 'advice', 'report'],
  )
  assert.equal(reads, 2)
  assert.equal(flow.messages[0]?.sessionId, flow.messages[2]?.sessionId)
  assert.equal(flow.messages[1]?.sessionId, flow.messages[3]?.sessionId)
  assert.notEqual(flow.messages[0]?.sessionId, flow.messages[1]?.sessionId)
  assert.equal(bodies[1]?.match(/quartz reference/g)?.length, 1)
})

test('managed stream confirms selection and refuses tool escalation', async (t) => {
  const { core } = await setup(
    t,
    [
      'data: ' + JSON.stringify(answer('yes')) + '\n\ndata: [DONE]\n\n',
      'data: ' + JSON.stringify({ ...answer('no'), model: 'wrong' }) + '\n\n',
    ],
    { streaming: true },
  )
  let text = ''
  for (const state of ['succeeded', 'failed']) {
    assert.equal(
      (
        await core.run('Local', 'test', undefined, {
          onDelta: (chunk) => {
            text += chunk
          },
        })
      ).task.state,
      state,
    )
  }
  assert.equal(text, 'yes')
})

test('local profiles reject credentials, arbitrary hosts, remote paths and tool escalations', async (t) => {
  const { core } = await setup(t, [
    {
      model: 'sample',
      choices: [
        {
          message: {
            tool_calls: [{ id: 'bad', type: 'function', function: { name: 'memory_search', arguments: '{}' } }],
          },
          finish_reason: 'tool_calls',
        },
      ],
    },
  ])
  assert.equal((await core.run('Local', 'test')).task.error, 'PERMISSION_DENIED')
  process.env.HEPHAESTUS_MANAGED_CUSTOM_KEY = 'sample'
  assert.throws(() => profile('custom'), /INVALID_CONFIG/)
  delete process.env.HEPHAESTUS_MANAGED_CUSTOM_KEY
  for (const url of [
    'http://127.0.0.1:80/v1',
    'http://169.254.169.254/v1',
    'https://localhost/v1',
    'http://127.0.0.1:22222/admin',
  ]) {
    process.env.HEPHAESTUS_MANAGED_CUSTOM = JSON.stringify({ url, models: { sample: [] } })
    assert.throws(() => profile('custom'), /INVALID_ENDPOINT/)
  }
})
