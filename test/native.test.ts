import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fixtureAdapter } from './fixtures/peer.ts'
import { Core } from '../src/core.ts'
import { Store } from '../src/store.ts'
import { codex } from '../src/native/codex.ts'
import { antigravity } from '../src/native/antigravity.ts'
import { acpAdapter } from '../src/native/acp.ts'
import { hermes } from '../src/native/hermes.ts'
import { resolveNative } from '../src/native/process.ts'

function setup(t: TestContext, type: 'codex' | 'antigravity' | 'hermes' | 'acp' | 'kiro' | 'copilot' | 'opencode', scenario: string, openCodeProvider = 'ollama') {
  const dir = mkdtempSync(join(tmpdir(), 'hephaestus-peer-'))
  const log = join(dir, 'methods')
  const store = new Store(':memory:')
  process.env.HEPHAESTUS_TEST_PRIVATE = 'PRIVATE'
  t.after(() => {
    delete process.env.HEPHAESTUS_TEST_PRIVATE
    store.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const launch = { identity: 'peer', file: process.execPath, args: [resolve('test/fixtures/harness.mjs'), scenario, log] }
  if (type === 'acp') {
    process.env.HEPHAESTUS_ACP_TEST_PEER = JSON.stringify([launch.file, ...launch.args])
    t.after(() => { delete process.env.HEPHAESTUS_ACP_TEST_PEER })
  }
  const adapter = { codex: codex(launch), antigravity: antigravity(launch), hermes: hermes(launch), acp: acpAdapter('acp', () => launch),
    kiro: acpAdapter('kiro', () => launch), copilot: acpAdapter('copilot', () => launch),
    opencode: acpAdapter('opencode', () => launch) }[type]
  const core = new Core(store, [fixtureAdapter(adapter, { codex: 'openai', antigravity: 'google', hermes: 'configured', acp: 'test_peer', kiro:'aws',copilot:'github',opencode:openCodeProvider }[type])])
  const config = { adapter: 'mock', name: 'Test', provider: 'offline',
    model: 'demo', effort: 'low' }
  return { core, store, config, log: () => readFileSync(log, 'utf8') }
}

for (const type of ['codex', 'antigravity', 'hermes', 'acp', 'kiro', 'copilot', 'opencode'] as const) {
  test(type + ' negotiates, filters unrelated updates and resumes a native session', async t => {
    const { core, store, config, log } = setup(t, type, 'good')
    const first = await core.register(config)
    const second = await core.register({ ...config, name: 'Other' })
    const run = await core.run(first.name, 'task')
    assert.equal(run.task.state, 'succeeded', run.task.error ?? '')
    assert.equal(run.task.sessionId, 'sample')
    assert.deepEqual(run.task.reported, { model: 'demo', effort: 'low' })
    assert.equal(run.task.verified, null)
    assert.throws(() => store.enqueue(second, run.task.id), /SESSION_UNAVAILABLE/)
    const lock = store.enqueue(first, run.task.id)
    assert.throws(() => store.enqueue(first, run.task.id), /SESSION_BUSY/)
    store.change(lock.id, { state: 'cancelled' })
    const deltas: string[] = []
    const next = await core.run(first.name, 'next', undefined, {
      resumeFrom: run.task.id, onDelta: text => deltas.push(text),
    })
    assert.equal(next.output, 'hello')
    assert.deepEqual(deltas, ['hello'])
    assert.equal(next.task.resumedFrom, run.task.id)
    assert.match(log(), type === 'codex' ? /thread\/resume/ : /session\/load/)
    // Two registrations, one fresh turn and one resume. No second ACP negotiation per turn.
    if (type !== 'codex') assert.equal(log().split('\n').filter(line => line === 'initialize').length, 4)
  })

  test(type + ' sends protocol cancellation and cleans up the peer', { timeout: 15000 }, async t => {
    const { core, config, log } = setup(t, type, 'cancel')
    await core.register(config)
    const controller = new AbortController()
    const run = await core.run(config.name, 'wait', AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      { onDelta: () => controller.abort() })
    assert.ok(controller.signal.aborted)
    assert.equal(run.task.state, 'cancelled')
    assert.match(log(), type === 'codex' ? /turn\/interrupt/ : /session\/cancel/)
  })

  for (const [scenario, error] of [
    ['mismatch', 'SELECTION_MISMATCH'], ['denied', 'PERMISSION_DENIED'], ['failed', 'INCOMPLETE_TURN'],
  ] as const) {
    test(type + ' refuses ' + scenario, { timeout: 15000 }, async t => {
      const { core, config, log } = setup(t, type, scenario)
      await core.register(config)
      const run = await core.run(config.name, 'task', AbortSignal.timeout(10000))
      assert.equal(run.task.state, 'failed')
      assert.equal(run.task.error, error)
      if (scenario === 'mismatch') assert.doesNotMatch(log(), /session\/prompt|turn\/start/)
    })
  }
}

test('isolated OpenCode requires an advertised plan and refuses a switch to default', async t => {
  for (const scenario of ['good', 'plan', 'leave-plan']) {
    const { core, config, log } = setup(t, 'opencode', scenario, 'llamacpp')
    await core.register(config)
    const run = await core.run(config.name, 'task')
    if (scenario === 'plan') assert.equal(run.output, 'hello')
    else assert.equal(run.task.error, 'PERMISSION_DENIED')
    if (scenario === 'good') assert.doesNotMatch(log(), /session\/prompt/)
  }
})

test('generic ACP switches build to advertised plan and rejects mid-turn escalation', async t => {
  for (const scenario of ['plan', 'escalate']) {
    const { core, config } = setup(t, 'acp', scenario)
    await core.register(config)
    const run = await core.run(config.name, 'task')
    if (scenario === 'plan') assert.equal(run.output, 'hello')
    else assert.equal(run.task.error, 'PERMISSION_DENIED')
  }
})

test('custom ACP closes discovery sessions and attaches only the selected stateless MCP server', async t => {
  const old = process.env
  process.env = {...old, HEPHAESTUS_ACP_TEXT_TOOLS:'Test',HEPHAESTUS_ACP_CUSTOM_MODE:'plan'}
  t.after(()=>{process.env=old})
  const { core, config, log } = setup(t,'acp','plan')
  await core.register(config)
  assert.match(log(), /session\/close/)
  assert.doesNotMatch(log(), /text-mcp/)
  assert.equal((await core.run(config.name,'task')).task.state,'succeeded')
  assert.match(log(), /text-mcp/)
  process.env.HEPHAESTUS_ACP_CUSTOM_MODE='build'
  assert.equal((await core.run(config.name,'task')).task.error,'PERMISSION_DENIED')
})

test('ACP rejects incorrect peer identity and incompatible protocol before a session', async t => {
  for (const [scenario, code] of [['impostor', 'INTEGRITY_FAILED'], ['protocol', 'PROTOCOL_ERROR']] as const) {
    const { core, config, log } = setup(t, 'kiro', scenario)
    await assert.rejects(core.register(config), { message: code })
    assert.doesNotMatch(log(), /session\/new/)
  }
})

test('ACP tool event metadata omits arguments and titles',async t=>{
  const {core,config}=setup(t,'acp','tool')
  await core.register(config)
  const events:unknown[]=[]
  const result=await core.run(config.name,'task',undefined,{onEvent:event=>events.push(event)})
  assert.equal(result.task.state,'succeeded')
  assert.deepEqual(events,[{type:'tool_call',status:'pending'}])
})

test('Codex rejects a mid-turn reroute', async t => {
  const { core, config } = setup(t, 'codex', 'reroute')
  await core.register(config)
  assert.equal((await core.run(config.name, 'task')).task.error, 'SELECTION_MISMATCH')
})

test('startup failures expose only stable codes', async t => {
  for (const [scenario, code] of [
    ['quota', 'QUOTA_EXHAUSTED'], ['exit', 'NATIVE_EXITED'], ['bad-json', 'PROTOCOL_ERROR'],
  ] as const) {
    const { core, config } = setup(t, 'codex', scenario)
    await assert.rejects(core.register(config), { message: code })
  }
})

test('relative executable overrides cannot select a repository executable', () => {
  const original = process.env.HEPHAESTUS_CODEX
  try {
    process.env.HEPHAESTUS_CODEX = './codex'
    assert.throws(() => resolveNative('codex'), /NATIVE_MISSING/)
  } finally {
    if (original === undefined) delete process.env.HEPHAESTUS_CODEX
    else process.env.HEPHAESTUS_CODEX = original
  }
})
