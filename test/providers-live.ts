import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Core } from '../src/core.ts'
import { Store } from '../src/store.ts'
import { claude } from '../src/native/claude.ts'
import { hermes } from '../src/native/hermes.ts'
import { genericAcp } from '../src/native/generic.ts'
import { compatible } from '../src/providers/openai-compatible.ts'

const targets = [
  ['claude', claude(), process.env.LIVE_CLAUDE_PROFILE ?? 'freellm', 'CLAUDE'],
  ['hermes', hermes(), 'configured', 'HERMES'],
  ['acp', genericAcp(), process.env.LIVE_ACP_PROFILE ?? 'opencode', 'ACP'],
  ['freellm', compatible(), 'freellm', 'API'],
  ['compatible', compatible(), process.env.LIVE_API_PROFILE, 'API'],
] as const
const selected = targets.filter(([name]) => name === process.env.HEPHAESTUS_LIVE)
if (!selected.length) throw new Error('Select one live target in HEPHAESTUS_LIVE. This consumes quota.')

for (const [name, adapter, provider, prefix] of selected) {
  test(name + ' live discovery, dispatch, exact reply and model report', async t => {
    const model = process.env['LIVE_' + prefix + '_MODEL']
    const effort = process.env['LIVE_' + prefix + '_EFFORT']
    assert.ok(model && provider, 'Set the live model and profile explicitly')
    const cwd = process.cwd()
    const dir = mkdtempSync(join(tmpdir(), 'hephaestus-providers-'))
    const store = new Store(':memory:')
    process.chdir(dir)
    t.after(() => {
      store.close()
      process.chdir(cwd)
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
    })
    const core = new Core(store, [adapter])
    const signal = AbortSignal.timeout(300000)
    const agent = await core.register({ name: 'Live', adapter: adapter.key, provider, model, effort }, signal)
    const nonce = randomBytes(6).toString('hex')
    const prompt = 'Use no tools. Reply with only this code in plain text, without punctuation or formatting: ' + nonce
    let streamed = ''
    const { task, output } = await core.run(agent.name, prompt, signal, {
      onDelta: text => { streamed += text },
    })
    assert.equal(task.state, 'succeeded', task.error ?? task.state)
    assert.ok(task.reported?.model === model, 'Missing or incorrect model report')
    assert.equal(task.verified, null)
    assert.ok(output?.trim() === nonce, 'Unexpected reply')
    assert.ok(streamed.includes(nonce), 'No matching stream')
    if (adapter.key !== 'openai-compatible') assert.ok(task.sessionId)
    if (process.env.LIVE_RESUME === 'yes') {
      const next = await core.run(agent.name, 'Use no tools. Repeat only the previous code.', signal, { resumeFrom: task.id })
      assert.equal(next.task.state, 'succeeded', next.task.error ?? next.task.state)
      assert.ok(next.task.sessionId === task.sessionId && next.task.reported?.model === model)
      assert.ok(next.output?.trim() === nonce, 'Session recall failed')
      t.diagnostic('Native session recall passed')
    }
  })
}
