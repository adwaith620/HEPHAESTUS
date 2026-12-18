import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, type RequestListener } from 'node:http'
import { resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fixtureAdapter } from './fixtures/peer.ts'
import { Core } from '../src/core.ts'
import { Store } from '../src/store.ts'
import { claude } from '../src/native/claude.ts'
import { localCommand } from '../src/native/generic.ts'
import { compatible, endpoint } from '../src/providers/openai-compatible.ts'

function fixture(t: TestContext, scenario = 'ok', http = false, free = false) {
  const store = new Store(':memory:')
  const original = process.env
  process.env = { ...original, HEPHAESTUS_API_DEMO_KEY: 'PRIVATE',
    ANTHROPIC_AUTH_TOKEN: 'sample-token', HEPHAESTUS_CLAUDE_MODELS: '{"demo":["high"]}' }
  delete process.env.ANTHROPIC_BASE_URL
  delete process.env.ANTHROPIC_API_KEY
  t.after(() => { store.close(); process.env = original })
  const peer = { file: process.execPath, args: [resolve('test/fixtures/claude.mjs'), scenario] }
  return new Core(store, [fixtureAdapter(http ? compatible() : claude(peer), free ? 'freellm' : http ? 'demo' : 'configured')])
}

const config = { adapter: 'mock', provider: 'offline', name: 'Chat', model: 'demo', effort: 'high' }

test('Claude forwards explicit settings, streams text only and resumes', async t => {
  const core = fixture(t)
  await assert.rejects(core.register({ ...config, effort: 'low' }), /UNSUPPORTED_EFFORT/)
  delete process.env.HEPHAESTUS_API_FREELLM_URL
  await assert.rejects(claude().discover('freellm', new AbortController().signal), /PROVIDER_UNCONFIGURED/)
  await core.register(config)
  const chunks: string[] = []
  const first = await core.run('Chat', '--task', undefined, { onDelta: text => chunks.push(text) })
  assert.deepEqual(chunks, ['answer'])
  assert.deepEqual(first.task.reported, { model: 'demo' })
  assert.equal(first.task.sessionId, 'session_1')
  const next = await core.run('Chat', 'resume', undefined, { resumeFrom: first.task.id })
  assert.equal(next.output, 'answer')
})

for (const [scenario, code] of [['quota', 'QUOTA_EXHAUSTED'], ['bad', 'INVALID_RESPONSE'],
  ['denied', 'PERMISSION_DENIED'], ['reduced', 'SELECTION_MISMATCH'], ['reroute', 'SELECTION_MISMATCH']] as const) {
  test('Claude handles ' + scenario + ' without returning content', async t => {
    const core = fixture(t, scenario)
    await core.register(config)
    const result = await core.run('Chat', '--task')
    assert.equal(result.task.error, code)
    assert.equal(result.output, null)
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE/)
  })
}

test('Claude aborts a pending turn', { timeout: 10000 }, async t => {
  const core = fixture(t, 'hang')
  await core.register(config)
  const ctl = new AbortController()
  const result = await core.run('Chat', '--task', ctl.signal, { onDelta: () => ctl.abort() })
  assert.equal(result.task.state, 'cancelled')
})

test('ACP requires a named operator profile and a fixed absolute command', t => {
  fixture(t)
  assert.throws(() => localCommand('../../file'), /UNSUPPORTED_PROVIDER/)
  for (const args of [['cmd'], [process.execPath, '--yolo'], [process.execPath, 1]]) {
    process.env.HEPHAESTUS_ACP_TEST = JSON.stringify(args)
    assert.throws(() => localCommand('test'), /INVALID_CONFIG/)
  }
})

test('a credential reflected across stream events is rejected before disclosure', async t => {
  const core = await api(t, (req, res) => {
    if (req.method === 'GET') return res.end(models)
    res.setHeader('content-type','text/event-stream')
    for (const content of ['safe PRI','VATE']) {
      res.write('data: ' + JSON.stringify({model:'demo',choices:[{delta:{content}}]}) + '\n\n')
    }
    res.end('data: [DONE]\n\n')
  })
  await core.register(apiAgent)
  let text = ''
  const result = await core.run('Chat','test',undefined,{onDelta:chunk=>{text+=chunk}})
  assert.equal(result.task.error,'INVALID_RESPONSE')
  assert.equal(text,'safe ')
  assert.equal(result.output,null)
})

test('blocks ambiguous or insecure endpoints', () => {
  for (const url of ['invalid', 'http://example.org', 'file:///tmp', 'https://token@example.org',
    'https://example.org/?key=a', 'https://example.org/#token']) {
    assert.throws(() => endpoint(url), /INVALID_ENDPOINT/)
  }
  assert.equal(endpoint('https://example.org/v1/').url, 'https://example.org/v1')
})

async function api(t: TestContext, handler: RequestListener, free = false) {
  const core = fixture(t, 'ok', true, free)
  const server = createServer(handler)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); server.closeAllConnections() })
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const url = 'http://127.0.0.1:' + address.port + '/v1'
  process.env.HEPHAESTUS_API_DEMO_URL = url
  process.env.HEPHAESTUS_API_DEMO_EFFORTS = '{"demo":["high"]}'
  process.env.HEPHAESTUS_API_FREELLM_URL = url
  delete process.env.HEPHAESTUS_API_FREELLM_KEY
  delete process.env.HEPHAESTUS_API_FREELLM_EFFORTS
  return core
}

const apiAgent = config
const models = JSON.stringify({ data: [{ id: 'demo', execution_status: 'ready' }, { id: 'auto' },
  { id: 'fusion' }, { id: 'claude-opus-4-5' }, { id: 'offline', available: false },
  { id: 'drained', execution_status: 'exhausted' }, { id: 'ineligible', execution_status: 'needsKey' }] })

test('FreeLLM excludes unavailable and routed models and requires a report', async t => {
  const core = await api(t, (req, res) => {
    assert.equal(req.headers.authorization, undefined)
    if (req.method === 'GET') res.end(models)
    else res.end(JSON.stringify({ choices: [{ message: { content: 'text' }, finish_reason: 'stop' }] }))
  }, true)
  const info = await core.discover(apiAgent.adapter, 'offline')
  assert.deepEqual(info.models, [{ id: 'demo', efforts: [] }])
  await assert.rejects(core.register({ ...apiAgent, model: 'drained' }), /QUOTA_EXHAUSTED/)
  await assert.rejects(core.register({ ...apiAgent }), /UNSUPPORTED_EFFORT/)
  await core.register({ ...apiAgent, effort: undefined })
  assert.equal((await core.run('Chat', 'test')).task.error, 'INVALID_RESPONSE')
})

test('FreeLLM holds early text until the selected model is confirmed', async t => {
  let model: string | undefined
  const core = await api(t, (req, res) => {
    if (req.method === 'GET') return res.end(models)
    res.setHeader('content-type', 'text/event-stream')
    res.write('data: {"choices":[{"delta":{"content":"early"}}]}\n\n')
    const final = { model, choices: [{ delta: { content: ' text' }, finish_reason: 'stop' }] }
    res.end('data: ' + JSON.stringify(final) + '\n\ndata: [DONE]\n\n')
  }, true)
  await core.register({ ...apiAgent, effort: undefined })
  for (model of [undefined, 'other', 'demo']) {
    let text = ''
    const result = await core.run('Chat', 'test', undefined, { onDelta: chunk => { text += chunk } })
    assert.equal(text, model === 'demo' ? 'early text' : '')
    assert.equal(result.task.state, model === 'demo' ? 'succeeded' : 'failed')
  }
})

test('API scopes auth, negotiates effort and decodes fragmented UTF-8 SSE', async t => {
  const core = await api(t, async (req, res) => {
    assert.ok(req.headers.authorization === 'Bearer PRIVATE')
    if (req.url === '/v1/models') return res.end(models)
    assert.equal(req.url, '/v1/chat/completions')
    let body = ''
    for await (const chunk of req) body += chunk
    assert.deepEqual(JSON.parse(body), { model: 'demo', stream: true, reasoning_effort: 'high',
      messages: [{ role: 'user', content: 'question' }] })
    res.setHeader('content-type', 'text/event-stream; charset=utf-8')
    const bytes = Buffer.from(': keepalive\r\n\r\ndata: {"model":"demo","choices":[{"delta":{"content":"π"}}]}\r\n\r\n')
    const index = bytes.indexOf('π') + 1
    res.write(bytes.subarray(0, index))
    await new Promise(resolve => setImmediate(resolve))
    res.write(bytes.subarray(index))
    res.end('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n')
  })
  await core.register(apiAgent)
  const chunks: string[] = []
  const result = await core.run('Chat', 'question', undefined, { onDelta: text => chunks.push(text) })
  assert.deepEqual(chunks, ['π'])
  assert.equal(result.output, 'π')
  assert.deepEqual(result.task.reported, { model: 'demo' })
  await assert.rejects(core.run('Chat', 'again', undefined, { resumeFrom: result.task.id }), /SESSION_UNAVAILABLE/)
})

test('API cancels an open response stream', { timeout: 10000 }, async t => {
  const core = await api(t, (req, res) => {
    if (req.method === 'GET') return res.end(models)
    res.setHeader('content-type', 'text/event-stream')
    res.write('data: {"model":"demo","choices":[{"delta":{"content":"partial"}}]}\n\n')
  })
  await core.register(apiAgent)
  const controller = new AbortController()
  const result = await core.run('Chat', 'test', controller.signal, { onDelta: () => controller.abort() })
  assert.equal(result.task.state, 'cancelled')
  assert.equal(result.output, null)
})

test('API refuses redirects, authentication failures and quota errors without disclosing bodies', async t => {
  let status = 0
  const core = await api(t, (req, res) => {
    assert.equal(req.url, '/v1/models')
    res.writeHead(status, { location: '/private' })
    res.end('PRIVATE')
  })
  for (const [value, message] of [[302, 'ENDPOINT_UNAVAILABLE'], [401, 'AUTH_REQUIRED'],
    [403, 'PERMISSION_DENIED'], [429, 'QUOTA_EXHAUSTED'], [500, 'PROVIDER_ERROR']] as const) {
    status = value
    await assert.rejects(core.register(apiAgent), { message })
  }
})

test('API fails on a changed model, truncated response, malformed content or tool calls', async t => {
  let body = ''
  const core = await api(t, (req, res) => res.end(req.method === 'GET' ? models : body))
  await core.register(apiAgent)
  for (const [value, code] of [
    ['{"model":"other","choices":[{"message":{"content":"text"},"finish_reason":"stop"}]}', 'SELECTION_MISMATCH'],
    ['{"model":"demo","reasoning_effort":"low","choices":[]}', 'SELECTION_MISMATCH'],
    ['{"choices":[{"message":{"content":"text"},"finish_reason":"length"}]}', 'INCOMPLETE_TURN'],
    ['{"choices":[{"message":{"tool_calls":[{}]}}]}', 'PERMISSION_DENIED'],
    ['{"error":"PRIVATE"}', 'PROVIDER_ERROR'], ['PRIVATE', 'INVALID_RESPONSE'],
  ] as const) {
    body = value
    const result = await core.run('Chat', 'test')
    assert.equal(result.task.error, code)
    assert.equal(result.output, null)
  }
})
