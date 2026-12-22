import { env } from '../src/config.ts'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Core } from '../src/core.ts'
import { Store } from '../src/store.ts'
import { codex } from '../src/native/codex.ts'
import { antigravity } from '../src/native/antigravity.ts'

// Explicit opt-in only. Never included in the offline test glob.
const target = env.TALOS_LIVE
if (!['codex', 'antigravity', 'both'].includes(target ?? '')) {
  throw new Error('Select TALOS_LIVE=codex, antigravity or both. This consumes provider quota.')
}

for (const [adapter, provider] of [[codex(), 'openai'], [antigravity(), 'google']] as const) {
  if (target !== 'both' && target !== adapter.key) continue
  test(adapter.key + ' live streaming, exact selection and native session recall', async t => {
    const prefix = 'LIVE_' + adapter.key.toUpperCase()
    const model = process.env[prefix + '_MODEL']
    const effort = process.env[prefix + '_EFFORT']
    assert.ok(model && effort, 'Set ' + prefix + '_MODEL and ' + prefix + '_EFFORT')
    const cwd = process.cwd()
    const dir = mkdtempSync(join(tmpdir(), 'talos-live-'))
    const state = mkdtempSync(join(tmpdir(), 'talos-state-'))
    const database = join(state, 'live.sqlite')
    let store = new Store(database)
    process.chdir(dir)
    t.after(() => {
      store.close()
      process.chdir(cwd)
      rmSync(state, { recursive: true, force: true })
      rmSync(dir, { recursive: true, force: true })
    })
    let core = new Core(store, [adapter])
    const signal = AbortSignal.timeout(180000)
    const agent = await core.register({ name: 'Live', adapter: adapter.key, provider, model, effort }, signal)
    const nonce = randomBytes(8).toString('hex')
    const firstPrompt = 'Use no tools. For this conversation only, the code is ' + nonce +
      '. Reply with only that code in plain text.'
    const secondPrompt = 'Use no tools. Repeat only the code from my previous message in plain text.'
    let previous: string | undefined
    let session: string | undefined
    for (const prompt of [firstPrompt, secondPrompt]) {
      store.close()
      store = new Store(database)
      core = new Core(store, [adapter])
      let streamed = ''
      const { task, output } = await core.run(agent.name, prompt, signal, {
        ...(previous && { resumeFrom: previous }), onDelta: text => { streamed += text },
      })
      assert.equal(task.state, 'succeeded', task.error ?? task.state)
      assert.ok(task.sessionId)
      if (previous) assert.equal(task.sessionId, session)
      assert.deepEqual(task.reported, { model, effort })
      assert.equal(task.verified, null)
      assert.ok(output?.trim() === nonce, 'Unexpected reply')
      assert.ok(streamed.includes(nonce), 'No matching streamed text')
      t.diagnostic(adapter.key + ' ' + model + ' ' + effort + (previous ? ' resumed' : ' fresh') + ' verified response')
      previous = task.id
      session = task.sessionId
    }
  })
}
