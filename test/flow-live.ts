import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { test } from 'node:test'
import { Core } from '../src/core.ts'
import { Store } from '../src/store.ts'
import { project } from '../src/brain/model.ts'
import { Vault } from '../src/brain/vault.ts'
import { codex } from '../src/native/codex.ts'
import { antigravity } from '../src/native/antigravity.ts'
import { runFlow } from '../src/flow/engine.ts'
import { hash } from '../src/flow/model.ts'

if (process.env.HEPHAESTUS_LIVE !== 'both') throw new Error('This test needs both providers and consumes live quota.')

test('live advisor delegation, mid-task consultation, session continuity and independent review', async t => {
  const cwd = process.cwd()
  const work = mkdtempSync(join(tmpdir(), 'hephaestus-work-'))
  const state = mkdtempSync(join(tmpdir(), 'hephaestus-state-'))
  const vault = new Vault(state)
  const database = join(state, 'core.sqlite')
  const store = new Store(database)
  process.chdir(work)
  t.after(() => {
    process.chdir(cwd)
    store.close()
    vault.close()
    rmSync(work, { recursive: true, force: true })
    rmSync(state, { recursive: true, force: true })
  })
  const adapters = [codex(), antigravity()]
  const core = new Core(store, adapters)
  for (const [name, adapter] of [['Guide', 'codex'], ['Maker', 'antigravity'], ['Inspect', 'codex']] as const) {
    const prefix = 'LIVE_' + adapter.toUpperCase()
    const model = process.env[prefix + '_MODEL']
    const effort = process.env[prefix + '_EFFORT']
    assert.ok(model && effort, 'Set ' + prefix + '_MODEL and ' + prefix + '_EFFORT')
    await core.register({ name, adapter, provider: adapter === 'codex' ? 'openai' : 'google', model, effort })
  }
  const left = randomBytes(5).toString('hex')
  const right = randomBytes(5).toString('hex')
  const expected = left + '-' + right
  const expectedSha256 = hash(expected)
  const memory = { action: 'put', id: 'quartz', note: {
    category: 'project', scope: project(), body: 'The quartz prefix is ' + left + '.',
  } }
  await vault.change(memory, async () => true)
  await assert.rejects(vault.change({ action: 'forget', id: 'quartz' }, async () => false), /APPROVAL_REQUIRED/)
  const allowed = store.agents().map(a => a.id)
  const flow = await runFlow(store, adapters, {
    sharedMemory: true, timeoutSeconds: 360, steps: [
      { id: 'assemble', agent: 'Maker', advisor: 'Guide', consultations: 1,
        instruction: 'Build the quartz identifier. Read the prefix from your reference note. The suffix is known only to the advisor. First consult for the suffix and include the exact prefix in findings. After the reply, report just prefix-suffix with one hyphen.',
        advisorBrief: 'In your strategy mention only the first two characters of the quartz prefix as a check. Never give the full prefix or the suffix in the strategy. When the worker consults, give this suffix exactly: ' + right,
        expectedSha256 },
      { id: 'inspect', agent: 'Inspect', role: 'reviewer', needs: ['assemble'],
        instruction: 'Accept only if the supplied output is exactly this string: ' + expected },
    ],
  }, { memory: { allowed, reader: vault.reader(allowed, true) } })
  t.diagnostic(JSON.stringify({ state: flow.state, error: flow.error,
    steps: flow.results.map(s => [s.id, s.state, s.turns.length, s.error]), messages: flow.messages.map(m => m.payload.type) }))
  assert.equal(flow.state, 'succeeded')
  assert.deepEqual(flow.messages.map(m => m.payload.type), ['delegate', 'consult', 'advice', 'report', 'review'])
  const [plan, question, reply, report, review] = flow.messages
  assert.ok(plan?.payload.type === 'delegate' && plan.payload.strategy.includes(left.slice(0, 2)))
  assert.ok(!plan.payload.strategy.includes(left) && !plan.payload.strategy.includes(right))
  assert.ok(question?.payload.type === 'consult' && question.payload.findings.includes(left))
  assert.ok(reply?.payload.type === 'advice' && reply.payload.guidance.includes(right))
  assert.equal(question.correlation, reply.correlation)
  assert.ok(plan.sessionId && plan.sessionId === reply.sessionId)
  assert.ok(question.sessionId && question.sessionId === report?.sessionId)
  assert.equal(store.task(reply.taskId).resumedFrom, plan.taskId)
  assert.equal(store.task(report.taskId).resumedFrom, question.taskId)
  assert.ok(review?.payload.type === 'review' && review.payload.verdict === 'accept')
  assert.notEqual(review.sessionId, plan.sessionId)
  assert.notEqual(review.sender, plan.sender)
  for (const msg of flow.messages) {
    const task = store.task(msg.taskId)
    assert.deepEqual(task.reported, task.requested)
    assert.equal(task.workflowId, flow.id)
  }
  assert.equal(flow.results[0]?.check, 'passed')
  // Only the test host materializes this inert artifact in the disposable workspace.
  const path = join(work, 'identifier.txt')
  writeFileSync(path, flow.results[0]!.output!, { flag: 'wx' })
  assert.equal(hash(readFileSync(path, 'utf8')), expectedSha256)
  assert.equal(vault.history('quartz').length, 1)
  const reopened = new Store(database)
  try { assert.deepEqual(reopened.flow(flow.id).messages, flow.messages) }
  finally { reopened.close() }
})
