// Explicitly supply an independently verified, extracted and installed RC source tree.
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Store } from '../src/store.ts'
import { Core } from '../src/core.ts'
import { mock } from '../src/mock.ts'
import { projects } from '../src/projects.ts'
import { accounts } from '../src/profiles.ts'
import { candidates } from '../src/inventory.ts'
import { Vault } from '../src/brain/vault.ts'
import { backup, restore } from '../src/maintenance.ts'
import { workspace } from '../src/flow/model.ts'
import { version } from '../src/version.ts'

const rc = process.argv[2]
if (!rc || !isAbsolute(rc)) throw Error('Provide an absolute path to a trusted TALOS 0.9.0-rc.1 checkout')
const pkg = JSON.parse(readFileSync(join(rc, 'package.json'), 'utf8'))
assert.equal(pkg.name, '@adwaith620/talos')
assert.equal(pkg.version, '0.9.0-rc.1')
process.env.TALOS_VAULT = ''
process.env.TALOS_PERMITS = ''
const load = (name) => import(pathToFileURL(join(rc, 'src', name + '.ts')))
const previous = await load('store'),
  old = await load('core'),
  before = await load('brain/vault')
const { mock: adapter } = await load('mock')
const root = mkdtempSync(join(tmpdir(), 'talos-rc-upgrade-'))
try {
  const home = join(root, 'original'),
    vault = join(root, 'external'),
    file = join(home, 'core.sqlite')
  mkdirSync(home)
  mkdirSync(vault)
  const store = new previous.Store(file)
  const brain = new before.Vault(vault)
  let agent, flow, tasks, history, timeline, profile, events
  try {
    const core = new old.Core(store, [adapter])
    profile = (await load('profiles'))
      .accounts(store)
      .change({ action: 'create', adapter: 'mock', provider: 'offline', auth: 'none', name: 'Local' })
    agent = await core.register({
      name: 'Atlas',
      adapter: 'mock',
      model: 'mock-v1',
      provider: 'offline',
      account: profile,
    })
    const settings = store.studio(workspace())
    settings.save('team', { main: agent.name, advisors: [] })
    settings.save('vault-path', vault)
    const p = (await load('projects')).projects(store)
    p.configure(
      { name: 'Upgrade', objective: 'Preserve project evidence', readers: [agent.id], enabled: true },
      vault,
    )
    flow = await (
      await load('flow/engine')
    ).runFlow(store, [adapter], { steps: [{ id: 'draft', agent: agent.name, instruction: 'example' }] })
    assert.equal(flow.state, 'succeeded')
    tasks = store.tasks()
    events = store.events(tasks[0].id)
    timeline = p.timeline()
    assert.equal(timeline[0].status, 'recorded')
    for (const body of ['First', 'Updated'])
      await brain.change(
        { action: 'put', id: 'sample', note: { category: 'decision', scope: 'private', body } },
        async () => true,
      )
    history = brain.history('sample')
  } finally {
    brain.close()
    store.close()
  }
  const paths = [
    file,
    join(vault, 'TALOS', '.history', 'revisions.sqlite'),
    join(vault, 'TALOS', 'sample.md'),
    join(vault, 'TALOS', timeline[0].note + '.md'),
  ]
  const original = paths.map((p) => readFileSync(p))
  for (const [sourceVersion, save] of [
    [pkg.version, (await load('maintenance')).backup],
    [version, backup],
  ]) {
    const snap = join(root, 'snapshot-' + sourceVersion),
      target = join(root, 'restore-' + sourceVersion)
    assert.equal((await save(home, snap)).notes, 2)
    assert.equal(JSON.parse(readFileSync(join(snap, 'manifest.json'), 'utf8')).version, sourceVersion)
    assert.equal((await restore(snap, target)).notes, 2)
    const copy = new Store(join(target, 'core.sqlite'))
    const local = join(target, 'StudioVault')
    const restored = new Vault(local)
    try {
      assert.deepEqual(copy.agent(agent.name), agent)
      assert.deepEqual(copy.tasks(), tasks)
      assert.deepEqual(copy.events(tasks[0].id), events)
      assert.deepEqual(copy.flow(flow.id).messages, flow.messages)
      assert.equal(copy.studio(workspace()).get('team').main, agent.name)
      assert.equal(copy.studio(workspace()).get('vault-path'), undefined)
      assert.equal(accounts(copy).get(profile).checked, undefined)
      assert.deepEqual(candidates(copy, ['runtime/cancellation']), [])
      const p = projects(copy)
      assert.equal(p.current().enabled, false)
      assert.deepEqual(p.timeline(), timeline)
      assert.deepEqual(restored.history('sample'), history)
      assert.deepEqual(readFileSync(join(local, 'TALOS', 'sample.md')), original[2])
      assert.deepEqual(readFileSync(join(local, 'TALOS', timeline[0].note + '.md')), original[3])
      const core = new Core(copy, [mock])
      await core.inspect(profile)
      assert.deepEqual(candidates(copy, ['runtime/cancellation']), ['Atlas'])
      p.configure({ name: 'Upgrade', objective: 'Continue', enabled: true, readers: [agent.id] }, local)
      assert.equal((await core.run(agent.name, 'continue')).task.state, 'succeeded')
      assert.equal(p.timeline().length, 2)
      assert.equal(restored.catalog().length, 3)
      assert.deepEqual(
        paths.map((p) => readFileSync(p)),
        original,
      )
      console.log(
        sourceVersion + ' snapshot restored. History, profile, project, workflow and original bytes verified.',
      )
    } finally {
      copy.close()
      restored.close()
    }
  }
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 3 })
}
