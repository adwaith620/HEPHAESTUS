import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { test, type TestContext } from 'node:test'
import { Fault, type Adapter, type Execution } from '../src/contract.ts'
import { Store } from '../src/store.ts'
import { Core } from '../src/core.ts'
import { mock } from '../src/mock.ts'
import { runFlow } from '../src/flow/engine.ts'
import { assignment } from '../src/flow/commands.ts'
import { hash, plan, summary } from '../src/flow/model.ts'
import { Vault } from '../src/brain/vault.ts'

const job = { id: 'work', agent: 'Maker', instruction: 'Solve quartz' }
const assisted = { ...job, advisor: 'Guide' }
const inspect = { id: 'inspect', agent: 'Check', role: 'reviewer', needs: ['work'], instruction: 'Review' }
const delegate = JSON.stringify({ type: 'delegate', strategy: 'Identify missing data' })
const question = JSON.stringify({ type: 'consult', question: 'What is missing?', findings: 'Left', attempted: 'Lookup' })
const advice = JSON.stringify({ type: 'advice', guidance: 'Use right' })
const report = JSON.stringify({ type: 'report', output: 'left-right' })
const accepted = JSON.stringify({ type: 'review', verdict: 'accept', reason: 'Matches' })

function scratch(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'flow-tests-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

async function fixture(t: TestContext, reply: (request: Execution, i: number) => string | Promise<string>) {
  const dir = mkdtempSync(join(tmpdir(), 'flow-tests-'))
  const path = join(dir, 'core.sqlite')
  const store = new Store(path)
  t.after(() => {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const calls: Execution[] = []
  const peer: Adapter = {
    ...mock,
    async discover(...args) { return { ...await mock.discover(...args), sessions: true } },
    async execute(request) {
      calls.push(request)
      const output = await reply(request, calls.length - 1)
      return { output, sessionId: request.resume ?? randomUUID(), reported: request.configured }
    },
  }
  const adapters = [peer]
  const core = new Core(store, adapters)
  for (const name of ['Maker', 'Guide', 'Check']) {
    await core.register({ name, adapter: 'mock', provider: 'offline', model: 'mock-v1', effort: 'low' })
  }
  return { store, adapters, calls, path, dir }
}

test('validates the entire graph and role constraints before calling any agent', async t => {
  const { store, adapters, calls } = await fixture(t, () => 'not called')
  for (const input of [
    { steps: [] }, { steps: [job, job] }, { steps: [job], concurrency: 0 },
    { steps: [{ ...job, needs: ['other'] }] }, { steps: [{ ...job, advisor: 'MAKER' }] },
    { steps: [assisted, { ...inspect, agent: 'Guide' }] },
    { steps: [{ ...job, needs: ['inspect'] }, inspect] },
    { steps: [{ ...job, execute: 'command' }] }, { steps: [{ ...assisted, consultations: 100 }] },
    { steps: Array.from({ length: 9 }, (_, i) => ({ ...job, id: 's' + i, needs: i ? ['s' + (i - 1)] : [] })) },
  ]) assert.throws(() => plan(input), /INVALID_FLOW/)
  await assert.rejects(runFlow(store, adapters, { steps: [job, { ...inspect, agent: 'Absent' }] }), /UNKNOWN_AGENT/)
  assert.equal(calls.length, 0)
  assert.deepEqual(store.flows(), [])
  assert.deepEqual(assignment('Ask Maker with Guide as advisor to Solve quartz').steps[0], plan({ steps: [assisted] }).steps[0])
})

test('two mid-task consultations preserve both sessions and route correlated messages', async t => {
  const script = [delegate, question, advice, question, advice, report, accepted]
  const { store, adapters, calls, path } = await fixture(t, (_, i) => script[i]!)
  const run = await runFlow(store, adapters, { steps: [{ ...assisted, expectedSha256: hash('left-right') }, inspect] })
  assert.equal(run.state, 'succeeded')
  assert.equal(run.consolidated.consultations, 2)
  assert.equal(run.consolidated.deliverables[0]?.output, 'left-right')
  assert.equal(run.consolidated.checks[0]?.result, 'passed')
  assert.equal(run.messages.length, 7)
  assert.equal(calls[2]?.resume, run.messages[0]?.sessionId)
  assert.equal(calls[5]?.resume, run.messages[1]?.sessionId)
  assert.equal(calls[6]?.resume, undefined)
  assert.match(calls[6]!.prompt, /left-right/)
  for (const i of [1, 3]) {
    const q = run.messages[i]!
    const a = run.messages[i + 1]!
    assert.equal(q.correlation, a.correlation)
    assert.equal(q.sender, a.recipient)
    assert.equal(q.recipient, a.sender)
  }
  assert.notEqual(run.messages[1]?.correlation, run.messages[3]?.correlation)
  assert.throws(() => store.enqueue(store.agent('Maker'), run.messages[1]!.taskId), /SESSION_UNAVAILABLE/)
  const other = new Store(path)
  try { assert.deepEqual(summary(other.flow(run.id)), run) } finally { other.close() }
})

test('worker may finish without consulting, and review cannot certify an unchecked output', async t => {
  const { store, adapters } = await fixture(t, (_, i) => [delegate, report, accepted][i]!)
  const flow = await runFlow(store, adapters, { steps: [assisted, inspect] })
  assert.equal(flow.state, 'succeeded')
  assert.equal(flow.consolidated.consultations, 0)
  assert.deepEqual(flow.consolidated.checks, [])
  assert.equal(flow.results[0]?.check, 'unchecked')
})

test('bounded consultation and strict message validation prevent recursive dispatch', async t => {
  for (const [bad, error] of [
    [question, 'CONSULTATION_LIMIT'],
    [JSON.stringify({ ...JSON.parse(question), recipient: 'Check' }), 'INVALID_MESSAGE'],
    ['run a shell command', 'INVALID_MESSAGE'],
    [delegate, 'INVALID_MESSAGE'],
  ]) {
    const { store, adapters, calls } = await fixture(t, (_, i) => [delegate, question, advice, bad][i]!)
    const result = await runFlow(store, adapters, { steps: [{ ...assisted, consultations: 1 }, inspect] })
    assert.equal(result.state, 'failed')
    assert.equal(result.error, error)
    assert.equal(calls.length, 4)
    assert.equal(result.results[1]?.state, 'blocked')
  }
})

test('unsupported sessions fail before the first advisor turn', async t => {
  const { store } = await fixture(t, () => 'unused')
  const flow = await runFlow(store, [mock], { steps: [assisted] })
  assert.equal(flow.error, 'SESSION_UNAVAILABLE')
  assert.equal(store.tasks().length, 1)
})

test('failed deterministic checks block review, rejected reviews fail the workflow', async t => {
  const { store, adapters, calls } = await fixture(t, r => r.agent.name === 'Check'
    ? JSON.stringify({ type: 'review', verdict: 'reject', reason: 'Missing detail' }) : 'answer')
  const mismatch = await runFlow(store, adapters, { steps: [{ ...job, expectedSha256: hash('wrong') }, inspect] })
  assert.equal(mismatch.error, 'CHECK_FAILED')
  assert.equal(calls.length, 1)
  const rejected = await runFlow(store, adapters, { steps: [job, inspect] })
  assert.equal(rejected.error, 'REVIEW_REJECTED')
  assert.equal(rejected.consolidated.reviews[0]?.reason, 'Missing detail')
})

test('parallel independent workers have separate working directories and ordered dependencies', async t => {
  let active = 0
  let peak = 0
  const { store, adapters, calls } = await fixture(t, async req => {
    active++
    peak = Math.max(peak, active)
    writeFileSync(join(req.cwd!, 'same.txt'), 'scratch', { flag: 'wx' })
    await delay(20)
    active--
    return req.agent.name
  })
  const result = await runFlow(store, adapters, { concurrency: 2, steps: [
    { ...job, id: 'summary', role: 'orchestrator', agent: 'Check', needs: ['work', 'other'] },
    job, { ...job, id: 'other', agent: 'Guide' },
  ] })
  assert.equal(result.state, 'succeeded')
  assert.equal(peak, 2)
  assert.equal(new Set(calls.map(c => c.cwd)).size, 3)
  assert.ok(calls.every(c => !existsSync(c.cwd!)))
  assert.match(calls[2]!.prompt, /Maker.*Guide/)
  assert.equal(result.consolidated.deliverables[0]?.output, 'Check')
})

test('retry resumes at a failed step and rejects a changed plan', async t => {
  const { store, adapters, calls } = await fixture(t, (_, i) => {
    if (i === 1) throw new Fault('QUOTA_EXHAUSTED')
    return i === 0 ? 'work' : accepted
  })
  const config = { steps: [job, inspect] }
  const failed = await runFlow(store, adapters, config)
  assert.equal(failed.error, 'QUOTA_EXHAUSTED')
  await assert.rejects(runFlow(store, adapters, { steps: [job] }, { retryOf: failed.id }), /INVALID_FLOW/)
  const retry = await runFlow(store, adapters, config, { retryOf: failed.id })
  assert.equal(retry.state, 'succeeded')
  assert.equal(retry.results[0]?.reusedFrom, failed.id)
  assert.equal(calls.length, 3)
  assert.equal(store.flow(failed.id).state, 'failed')
})

test('consensus compares exact outputs and can retry independent votes', async t => {
  const { store, adapters } = await fixture(t, (_, i) => i === 1 ? 'different' : 'same')
  const config = { steps: [job, { ...job, id: 'vote', agent: 'Check' },
    { ...job, id: 'use', needs: ['work'] }], consensus: ['work', 'vote'] }
  const failed = await runFlow(store, adapters, config)
  assert.equal(failed.error, 'NO_CONSENSUS')
  assert.equal(failed.results[2]?.state, 'blocked')
  assert.equal(failed.results[2]?.turns.length, 0)
  const retry = await runFlow(store, adapters, config, { retryOf: failed.id })
  assert.equal(retry.agreement, true)
  assert.equal(retry.state, 'succeeded')
})

test('a second connection can cancel a running consultation without resuming the worker', async t => {
  let id = ''
  const { store, adapters, calls, path } = await fixture(t, async (req, i) => {
    if (i < 2) return [delegate, question][i]!
    const other = new Store(path)
    try {
      assert.equal(other.flow(id).results[0]?.state, 'consulting')
      other.cancelFlow(id)
    } finally { other.close() }
    await delay(3000, undefined, { signal: req.signal })
    return advice
  })
  const result = await runFlow(store, adapters, { steps: [assisted] }, { onStart: value => { id = value } })
  assert.equal(result.state, 'cancelled')
  assert.equal(calls.length, 3)
  assert.equal(store.tasks().at(-1)?.state, 'cancelled')
})

test('deadline interrupts pending work and no model text can grant memory access', async t => {
  const { store, adapters, calls } = await fixture(t, async req => {
    await delay(5000, undefined, { signal: req.signal })
    return 'unexpected'
  })
  await assert.rejects(runFlow(store, adapters, { steps: [job], sharedMemory: true }), /PERMISSION_DENIED/)
  const run = await runFlow(store, adapters, { steps: [job, inspect], timeoutSeconds: 1 })
  assert.equal(run.error, 'DEADLINE')
  assert.equal(calls.length, 1)
})

test('shared memory excludes agent-only notes and needs all participant grants', async t => {
  const { store, adapters, calls, dir } = await fixture(t, (_, i) => [delegate, report][i]!)
  const vault = new Vault(dir)
  try {
    const agents = store.agents()
    const allowed = agents.map(a => a.id)
    for (const [id, scope] of [['common', 'global'], ['restricted', 'agent:' + store.agent('Maker').id]] as const) {
      await vault.change({ action: 'put', id, note: { category: 'knowledge', scope, body: 'quartz ' + id } }, async () => true)
    }
    const memory = { allowed, reader: vault.reader(allowed, true) }
    const config = { steps: [assisted], sharedMemory: true }
    await assert.rejects(runFlow(store, adapters, config, { memory: { ...memory, allowed: [store.agent('Maker').id] } }), /PERMISSION_DENIED/)
    await runFlow(store, adapters, config, { memory })
    assert.ok(calls.every(c => c.prompt.includes('quartz common') && !c.prompt.includes('quartz restricted')))
  } finally { vault.close() }
})

test('sensitive output is withheld from reports, dependents and history', async t => {
  const { store, adapters } = await fixture(t, () => 'Bearer ' + 'X'.repeat(30))
  const result = await runFlow(store, adapters, { steps: [job, inspect] })
  assert.equal(result.error, 'PERMISSION_DENIED')
  assert.doesNotMatch(JSON.stringify(store.flow(result.id)), /XXXXXXXXX/)
})

test('a dead workflow owner is reconciled without silently replaying a step', t => {
  const home = scratch(t)
  const path = join(home, 'owner.sqlite')
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { Store } from './src/store.ts'
    import { Core } from './src/core.ts'
    import { mock } from './src/mock.ts'
    import { runFlow } from './src/flow/engine.ts'
    const db = new Store(process.argv[1])
    const core = new Core(db, [mock])
    await core.register({ name: 'Maker', adapter: 'mock', provider: 'offline', model: 'mock-v1' })
    await runFlow(db, [{ ...mock, execute: async () => process.exit(8) }], {
      steps: [{ agent: 'Maker', id: 'first', instruction: 'task' }],
    })
  `, path], { encoding: 'utf8', timeout: 15000 })
  assert.equal(child.status, 8, child.stderr)
  const db = new Store(path)
  try {
    const [run] = db.flows()
    assert.equal(run?.state, 'interrupted')
    assert.equal(db.flow(run!.id).results[0]?.error, 'OWNER_EXITED')
    assert.equal(db.recover().length, 1)
    assert.equal(db.tasks().length, 1)
  } finally { db.close() }
})

test('CLI runs and reopens a workflow after an additive schema migration', t => {
  const home = scratch(t)
  const env = { ...process.env, TALOS_HOME: home, TALOS_VAULT: '' }
  const cli = (...args: string[]) => {
    const child = spawnSync(process.execPath, ['src/cli.ts', ...args], { env, encoding: 'utf8', timeout: 15000 })
    assert.equal(child.status, 0, child.stderr)
    return JSON.parse(child.stdout)
  }
  cli('register', 'examples/atlas.json')
  cli('register', 'examples/forge.json')
  const db = new DatabaseSync(join(home, 'core.sqlite'))
  db.exec('DROP TABLE workflows; PRAGMA user_version=1')
  db.close()
  const run = cli('flow', 'run', 'examples/parallel.json')
  assert.equal(run.state, 'succeeded')
  assert.equal(run.results.length, 3)
  assert.equal(cli('flow', 'list')[0].id, run.id)
  assert.deepEqual(cli('flow', 'show', run.id), run)
  assert.equal(cli('agents').length, 2)
})

import { projects } from '../src/projects.ts'
test('a changed project grant prevents reuse of previous workflow results', async t => {
  const { store, adapters, calls } = await fixture(t, (_, i) => {
    if (i === 1) throw new Fault('QUOTA_EXHAUSTED')
    return 'previous report'
  })
  const vault = scratch(t)
  const tracking = projects(store)
  const brief = { name: 'Project', objective: 'Review', enabled: true, readers: store.agents().map(a => a.id) }
  tracking.configure(brief, vault)
  const config = { steps: [job, inspect] }
  const failed = await runFlow(store, adapters, config)
  assert.equal(failed.error, 'QUOTA_EXHAUSTED')
  tracking.configure({ ...brief, readers: [] }, vault)
  await assert.rejects(runFlow(store, adapters, config, { retryOf: failed.id }), /INVALID_FLOW/)
  assert.equal(calls.length, 2)
})
