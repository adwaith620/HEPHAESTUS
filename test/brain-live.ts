import { env } from '../src/config.ts'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Core } from '../src/core.ts'
import { Store } from '../src/store.ts'
import { Vault } from '../src/brain/vault.ts'
import { project } from '../src/brain/model.ts'
import { codex } from '../src/native/codex.ts'
import { antigravity } from '../src/native/antigravity.ts'

const target = env.TALOS_LIVE
if (!['codex', 'antigravity', 'both'].includes(target ?? '')) {
  throw new Error('Select TALOS_LIVE=codex, antigravity or both. This consumes provider quota.')
}

test('shared project memory across native harnesses and revisions', async t => {
  const cwd = process.cwd()
  const workspace = mkdtempSync(join(tmpdir(), 'talos-run-'))
  const root = mkdtempSync(join(tmpdir(), 'talos-vault-'))
  const store = new Store(':memory:')
  let vault = new Vault(root)
  process.chdir(workspace)
  t.after(() => {
    process.chdir(cwd)
    store.close()
    vault.close()
    rmSync(root, { recursive: true, force: true })
    rmSync(workspace, { recursive: true, force: true })
  })
  const adapters = [codex(), antigravity()].filter(a => target === 'both' || a.key === target)
  const registry = new Core(store, adapters)
  const signal = AbortSignal.timeout(300000)
  for (const adapter of adapters) {
    const prefix = 'LIVE_' + adapter.key.toUpperCase()
    const model = process.env[prefix + '_MODEL']
    const effort = process.env[prefix + '_EFFORT']
    assert.ok(model && effort, 'Set ' + prefix + '_MODEL and ' + prefix + '_EFFORT')
    await registry.register({ name: adapter.key, adapter: adapter.key, model, effort,
      provider: adapter.key === 'codex' ? 'openai' : 'google' }, signal)
  }
  const agents = store.agents()
  const readers = agents.map(agent => agent.id)
  // This test authorizes synthetic fixtures only within its newly created directory.
  const approve = async () => true
  const id = 'quartz-beacon'
  const request = (code: string, scope = project()) => ({
    action: 'put', id, note: { scope, category: 'knowledge', body: 'Quartz beacon serial = ' + code },
  })
  const prompt = 'Use no tools. From the supplied reference notes, return only the quartz beacon serial as plain text.'
  const codes = [randomBytes(8).toString('hex'), randomBytes(8).toString('hex')]
  await vault.change({ ...request('DECOY', 'private'), id: 'secret' }, approve)
  for (const [index, code] of codes.entries()) {
    await vault.change(request(code), approve)
    await assert.rejects(vault.change(request('unauthorized'), async () => false), /APPROVAL_REQUIRED/)
    vault.close()
    vault = new Vault(root)
    const reader = vault.reader(readers)
    const core = new Core(store, adapters, reader)
    for (const agent of agents) {
      assert.deepEqual(reader.search(agent, prompt).map(n => n.id), [id])
      assert.ok(!prompt.includes(code))
      let streamed = ''
      const result = await core.run(agent.name, prompt, signal, { onDelta: text => { streamed += text } })
      assert.equal(result.task.state, 'succeeded', result.task.error ?? result.task.state)
      assert.deepEqual(result.task.reported, { model: agent.model, effort: agent.effort })
      assert.ok(result.output?.trim() === code && streamed.includes(code), 'Unexpected memory response')
      assert.equal(vault.history(id).length, index + 1)
      t.diagnostic(agent.name + ' matched approved revision ' + (index + 1))
    }
  }
  await vault.change({ action: 'rollback', id, target: 1 }, approve)
  for (const agent of agents) {
    const restored = vault.reader(readers).read(agent, id)
    assert.equal(restored.revision, 3)
    assert.ok(restored.body.endsWith(codes[0]!))
  }
})
