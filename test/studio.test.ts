import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { mock } from '../src/mock.ts'
import { Store } from '../src/store.ts'
import { serveStudio } from '../src/studio/server.ts'
import { createRuntime } from '../src/studio/actions.ts'
import { Fault, type Adapter } from '../src/contract.ts'

const config = { name: 'Example', adapter: 'mock', provider: 'offline', model: 'mock-v1', effort: 'low' }
const sample = { steps: [{ id: 'work', agent: config.name, instruction: 'demo' }] }

function setup(t: TestContext, peer: Adapter = mock) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-data-'))
  const previous = process.env.HEPHAESTUS_VAULT
  process.env.HEPHAESTUS_VAULT = dir
  const store = new Store(join(dir, 'test.sqlite'))
  const runtime = createRuntime(store, [peer])
  t.after(async () => {
    runtime.stop()
    await runtime.close()
    store.close()
    if (previous) process.env.HEPHAESTUS_VAULT = previous
    else delete process.env.HEPHAESTUS_VAULT
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  return { ...runtime, dir, store }
}

test('loopback Studio denies cross-origin, bearerless, rebound-host and unexpected requests', async t => {
  const { store } = setup(t)
  const studio = await serveStudio(store, [mock])
  try {
    const url = new URL(studio.link)
    assert.equal(url.hostname, '127.0.0.1')
    const headers = { 'Content-Type': 'application/json', Origin: url.origin, Authorization: 'Bearer ' + url.hash.slice(1) }
    const post = (endpoint: string, value = '{}', extra: Record<string,string> = {}) =>
      fetch(url.origin + '/api/' + endpoint, { method: 'POST', headers: { ...headers, ...extra }, body: value })
    const page = await fetch(url.origin)
    assert.match(page.headers.get('content-security-policy')!, /frame-ancestors 'none'/)
    assert.equal(page.headers.get('cache-control'), 'no-store')
    assert.ok(!(await page.text()).includes(url.hash.slice(1)))
    assert.equal((await post('state')).status, 200)
    for (const extra of [{ Origin: 'https://example.org' }, { Authorization: '' }, { 'Content-Type': 'text/plain' }]) {
      const result = await post('register', JSON.stringify(config), extra)
      assert.equal(result.status, 403)
      assert.equal(result.headers.get('access-control-allow-origin'), null)
    }
    const status = await new Promise<number | undefined>((resolve, reject) => {
      const req = request(url.origin + '/api/state', { method: 'POST', headers: { ...headers, Host: 'example.org' } },
        res => { res.resume(); resolve(res.statusCode) })
      req.on('error', reject)
      req.end('{}')
    })
    assert.equal(status, 403)
    assert.equal((await post('constructor')).status, 404)
    assert.equal((await fetch(url.origin + '/src/cli.ts')).status, 404)
    assert.equal((await post('register', JSON.stringify({ ...config, file: 'PRIVATE' }))).status, 400)
    assert.equal(store.agents().length, 0)
    assert.equal((await post('register', JSON.stringify(config))).status, 200)
    const chat = await post('chat', JSON.stringify({ name: config.name, prompt: 'PRIVATE' }))
    const result = await chat.text()
    assert.match(result, /Mock receipt/)
    assert.doesNotMatch(result + await (await post('state')).text(), /PRIVATE/)
    assert.equal((await post('chat', JSON.stringify({ name: config.name, prompt: 'x', approve: true }))).status, 400)
  } finally { await studio.close() }
})

test('workspace history, team and workflow drafts remain scoped and validated', async t => {
  const { actions, store } = setup(t)
  await actions.register(config)
  await actions.register({ ...config, name: 'Other' })
  const advisors = [{ worker: 'Other', advisor: 'Example' }]
  actions.team({ main: 'Example', advisors })
  assert.throws(() => actions.team({ main: null, advisors: [...advisors, { worker: 'Example', advisor: 'Other' }] }), /INVALID_CONFIG/)
  actions.save({ spec: sample, layout: {}, name: 'First' })
  assert.throws(() => actions.save({ spec: sample, layout: {}, name: 'Bearer ' + 'x'.repeat(20) }), /PERMISSION_DENIED/)
  assert.throws(() => actions.save({ spec: { steps: [] }, layout: {}, name: 'First' }), /INVALID_FLOW/)
  assert.equal(actions.state().plans[0]!.spec.steps[0]!.id, 'work')
  assert.deepEqual(actions.state().team.advisors, advisors)
  assert.deepEqual(store.studio('other-workspace').list(), [])
  const { id } = await actions.run({ spec: sample })
  assert.equal(actions.flow({ id }).id, id)
  assert.equal(actions.state().tasks.length, 1)
  assert.deepEqual(store.timeline('another-workspace'), { tasks: [], flows: [] })
  assert.throws(() => actions.events({ id: randomUUID() }), /UNKNOWN_TASK/)
})

test('a review authorizes one exact memory change, with stale and replay protection', async t => {
  const { actions, dir } = setup(t)
  const id = 'sample'
  const request = { revision: 0, input: { action: 'put', id, note: { category: 'knowledge', scope: 'private', body: 'text' } } }
  const rejected = actions.preview(request)
  assert.equal(existsSync(join(dir, 'Hephaestus', 'sample.md')), false)
  await actions.decide({ token: rejected.token, approve: false })
  await assert.rejects(actions.decide({ token: rejected.token, approve: true }), /APPROVAL_REQUIRED/)
  assert.equal(actions.notes().length, 0)
  const { token } = actions.preview(request)
  await assert.rejects(actions.decide({ token, approve: true, body: 'other' }))
  const stale = actions.preview(request)
  await actions.decide({ token, approve: true })
  await assert.rejects(actions.decide({ token, approve: true }), /APPROVAL_REQUIRED/)
  await assert.rejects(actions.decide({ token: stale.token, approve: true }), /MEMORY_CONFLICT/)
  assert.throws(() => actions.preview(request), /MEMORY_CONFLICT/)
  assert.throws(() => actions.preview({ revision: 0, input: { ...request.input, id: '../escape' } }), /UNSAFE_PATH/)
  for (const [action, revision] of [['forget', 1], ['rollback', 2]] as const) {
    const review = actions.preview({ revision, input: { action, id, ...(action === 'rollback' && { target: 1 }) } })
    await actions.decide({ token: review.token, approve: true })
  }
  assert.equal(actions.history({ id }).length, 3)
  assert.equal(actions.notes()[0]!.note?.body, 'text')
})

test('Studio can stop its own chat and releases the session on shutdown', async t => {
  const { actions, chat, stop, store } = setup(t, { ...mock, async execute(run) {
    run.onDelta?.('provisional')
    await new Promise<void>(resolve => run.signal.addEventListener('abort', () => resolve(), { once: true }))
    throw new Fault('INCOMPLETE_TURN')
  } })
  await actions.register(config)
  for (const shutdown of [false,true]) {
    const started = Promise.withResolvers<void>()
    const result = chat({ name: config.name, prompt: 'example' }, packet => {
      if ('text' in packet) started.resolve()
    }, new AbortController().signal)
    await started.promise
    const id = actions.state().active[0]!
    if (shutdown) stop()
    else actions.cancel({ id })
    await result
    assert.equal(store.task(id).state, 'cancelled')
    assert.equal(actions.state().active.length, 0)
  }
})
