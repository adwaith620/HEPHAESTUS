import { env } from '../src/config.ts'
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
import { nativeProfile } from '../src/native/catalogue.ts'
import { genericAcp } from '../src/native/generic.ts'
import { claude } from '../src/native/claude.ts'
import { managed } from '../src/providers/managed.ts'
import { authorize } from '../src/policy.ts'
import { registration } from '../src/contract.ts'
import { runFlow } from '../src/flow/engine.ts'
import { hash } from '../src/flow/model.ts'

if (env.TALOS_LIVE !== 'workflow') throw new Error('This test requires explicit worker settings and consumes live quota.')

test('live advisor delegation, mid-task consultation, session continuity and independent review', async t => {
  const cwd = process.cwd()
  const work = mkdtempSync(join(tmpdir(), 'talos-work-'))
  const state = mkdtempSync(join(tmpdir(), 'talos-state-'))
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
  const adapters = [codex(), nativeProfile('kiro'), nativeProfile('copilot'), nativeProfile('opencode'),
    genericAcp(), claude(), managed()]
  const core = new Core(store, adapters)
  const model = process.env.LIVE_CODEX_MODEL
  const effort = process.env.LIVE_CODEX_EFFORT
  assert.ok(model && effort, 'Set LIVE_CODEX_MODEL and LIVE_CODEX_EFFORT')
  const worker = registration.parse({name:'Maker', adapter:process.env.LIVE_WORKER_ADAPTER,
    provider:process.env.LIVE_WORKER_PROVIDER, model:process.env.LIVE_WORKER_MODEL, effort:process.env.LIVE_WORKER_EFFORT})
  for (const config of [worker, ...['Guide','Inspect'].map(name=>({name,adapter:'codex',provider:'openai',model,effort}))]) {
    authorize(config.adapter,config.provider,'workflow',config.model)
    await core.register(config)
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
        instruction: 'Build the quartz identifier. The suffix is missing. Your FIRST response must be the JSON consult action. Ask for the suffix and copy the full quartz prefix from the reference note into findings. Do not report until the advisor sends advice. In the SECOND response return the JSON report action with output equal to the full prefix, one hyphen, then the supplied suffix.',
        advisorBrief: 'Begin your strategy with the first two characters of the quartz prefix as a check. Tell the worker to consult immediately for the missing suffix, using the full prefix from memory in findings. Never give the full prefix or the suffix in the strategy. When the worker consults, give this suffix exactly: ' + right,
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
    assert.equal(task.reported?.model, task.requested.model)
    if (task.requested.effort) assert.equal(task.reported?.effort, task.requested.effort)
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
