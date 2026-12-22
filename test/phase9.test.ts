import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/store.ts'
import { Core } from '../src/core.ts'
import { mock } from '../src/mock.ts'
import { Fault } from '../src/contract.ts'
import { accounts, bindAccount, credentialName } from '../src/profiles.ts'
import { env, accountContext } from '../src/config.ts'

const offline = { adapter: 'mock', provider: 'offline', auth: 'none' }
test('legacy keys stay readable and explicit TALOS settings win', (t) => {
  const old = process.env
  process.env = { ...old, HEPHAESTUS_HOME: 'legacy' }
  delete process.env.TALOS_HOME
  t.after(() => {
    process.env = old
  })
  assert.equal(env.TALOS_HOME, 'legacy')
  process.env.TALOS_HOME = 'current'
  assert.equal(env.TALOS_HOME, 'current')
})
test('workspace profiles cannot rebind agents or rotate on quota', async (t) => {
  const store = new Store(':memory:')
  t.after(() => store.close())
  const m = accounts(store)
  const [a, b] = ['First', 'Second'].map((name) => m.change({ ...offline, name, action: 'create' }))
  let calls = 0
  const core = new Core(store, [
    {
      ...mock,
      async execute() {
        calls++
        throw new Fault('QUOTA_EXHAUSTED')
      },
    },
  ])
  const reg = { name: 'Bot', adapter: 'mock', provider: 'offline', model: 'mock-v1', account: a }
  const agent = await core.register(reg)
  await assert.rejects(core.edit(agent.id, 0, { ...reg, account: b }), /PERMISSION_DENIED/)
  assert.throws(() => m.change({ action: 'remove', id: a }), /SESSION_BUSY/)
  assert.equal((await core.run('Bot', 'work')).task.error, 'QUOTA_EXHAUSTED')
  assert.equal(calls, 1)
  assert.equal(m.get(a!).error, 'QUOTA_EXHAUSTED')
  assert.equal(m.get(b!).error, undefined)
  m.change({ action: 'remove', id: b })
  await assert.rejects(core.register({ ...reg, account: b }), /AUTH_REQUIRED/)
})
test('independent API credentials never fall back to ambient secrets or appear in account metadata', async (t) => {
  const store = new Store(':memory:')
  const old = process.env
  process.env = { ...old, TALOS_MANAGED_OPENAI_KEY: 'unrelated', TALOS_PERMITS: 'managed/openai/apiKey/single' }
  t.after(() => {
    store.close()
    process.env = old
  })
  const m = accounts(store)
  await Promise.all(
    ['Red', 'Blue'].map(async (name) => {
      const id = m.change({ action: 'create', name, adapter: 'managed', provider: 'openai', auth: 'apiKey' })
      assert.throws(() => bindAccount(store, id, 'managed', 'openai'), /AUTH_REQUIRED/)
      process.env[credentialName(id)] = name + '-private'
      await accountContext.run(bindAccount(store, id, 'managed', 'openai'), async () => {
        await Promise.resolve()
        assert.equal(env.TALOS_MANAGED_OPENAI_KEY, name + '-private')
      })
    }),
  )
  assert.equal(env.TALOS_MANAGED_OPENAI_KEY, 'unrelated')
  assert.doesNotMatch(JSON.stringify(m.view()), /-private/)
})

import { inventory, annotate, candidates } from '../src/inventory.ts'
test('routing requires a current enabled runtime signal and never promotes manual labels', async (t) => {
  const store = new Store(':memory:')
  t.after(() => store.close())
  const m = accounts(store)
  const account = m.change({ ...offline, name: 'Local', action: 'create' })
  await new Core(store, [mock]).register({
    name: 'Scout',
    adapter: 'mock',
    provider: 'offline',
    model: 'mock-v1',
    account,
  })
  assert.deepEqual(candidates(store, ['runtime/cancellation']), ['Scout'])
  assert.deepEqual(candidates(store, ['runtime/sessions']), [])
  assert.throws(() => annotate(store, { id: account, title: '<script>run</script>' }))
  annotate(store, { id: account, title: 'mail' })
  assert.deepEqual(candidates(store, ['operator/mail']), [])
  assert.ok(inventory(store, account).length >= 4)
  assert.deepEqual(inventory(store, account)[0]!.agents, ['Scout'])
  m.save({ ...m.get(account), checked: new Date(Date.now() - 16 * 60_000).toISOString() })
  assert.deepEqual(candidates(store, ['runtime/cancellation']), [])
  assert.equal(inventory(store, account)[0]?.fresh, false)
  m.change({ id: account, action: 'invalidate' })
  assert.deepEqual(candidates(store, ['runtime/cancellation']), [])
})

import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { projects } from '../src/projects.ts'
import { Vault } from '../src/brain/vault.ts'
test('explicit tracked project checkpoints, quota, scoped handover and private report isolation', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'talos-project-'))
  const store = new Store(':memory:')
  t.after(() => {
    store.close()
    rmSync(root, { recursive: true, force: true })
  })
  const prompts: string[] = []
  const core = new Core(store, [
    {
      ...mock,
      async execute(run) {
        prompts.push(run.prompt)
        if (run.prompt.includes('quota')) throw new Fault('QUOTA_EXHAUSTED')
        return { output: 'private-report', reported: run.configured }
      },
    },
  ])
  const reg = { adapter: 'mock', provider: 'offline', model: 'mock-v1' }
  const a = await core.register({ ...reg, name: 'First' })
  const b = await core.register({ ...reg, name: 'Second' })
  const p = projects(store)
  await core.run(a.name, 'silent')
  assert.equal(p.timeline().length, 0)
  p.configure({ name: 'Test', objective: 'approved-goal', enabled: true, readers: [b.id], reports: true }, root)
  const first = await core.run(a.name, 'draft')
  assert.equal(p.timeline()[0]?.status, 'recorded')
  await core.run(b.name, 'continue')
  assert.match(prompts[2]!, /approved-goal/)
  assert.match(prompts[2]!, /First/)
  assert.doesNotMatch(prompts[2]!, /private-report/)
  assert.doesNotMatch(p.handover(b, []), /First|Second|branch|commit/)
  assert.equal(prompts[1], 'draft')
  await core.run(b.name, 'quota')
  assert.ok(p.timeline().some((e) => e.error === 'QUOTA_EXHAUSTED'))
  assert.equal(p.timeline(1, ['Second'])[0]?.agent, 'Second')
  assert.deepEqual(p.timeline(1, []), [])
  assert.equal(p.timeline(1).length, 1)
  const v = new Vault(root)
  try {
    const id = 'task-' + first.task.id
    assert.equal(v.history(id)[0]?.actor, 'project-tracker')
    assert.throws(() => v.reader([b.id]).read(b, id), /MEMORY_NOT_FOUND/)
    const path = join(root, 'TALOS', id + '.md')
    writeFileSync(path, 'external edit')
    await assert.rejects(v.checkpoint(id, 'new'), /MEMORY_CONFLICT/)
    assert.equal(readFileSync(path, 'utf8'), 'external edit')
    await assert.rejects(v.checkpoint('preferences', 'injection'), /INVALID_MEMORY/)
  } finally {
    v.close()
  }
})

import { createRuntime } from '../src/studio/actions.ts'
import { control, launch } from '../src/desktop.ts'
import { setTimeout as sleep } from 'node:timers/promises'
test('setup persists, local service has authenticated status and orderly stop', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'talos-launch-'))
  const store = new Store(join(home, 'core.sqlite'))
  t.after(() => {
    store.close()
    rmSync(home, { recursive: true, force: true, maxRetries: 3 })
  })
  const first = createRuntime(store, [mock])
  assert.equal(first.actions.state().onboarded, false)
  first.actions.setup({ complete: true, background: true })
  await first.close()
  const second = createRuntime(store, [mock])
  assert.equal(second.actions.state().onboarded, true)
  assert.equal(second.actions.state().background, true)
  await second.close()
  assert.equal((await control(home)).running, false)
  const running = launch(home, store, [mock], false, () => {})
  for (let i = 0; i < 150 && !(await control(home)).running; i++) await sleep(100)
  assert.equal((await control(home, true)).stopping, true)
  await running
  assert.equal((await control(home)).running, false)
})

import { mkdirSync } from 'node:fs'
import { backup, restore, defaultHome } from '../src/maintenance.ts'
import { workspace } from '../src/flow/model.ts'
import { digest, recordedText } from '../src/brain/model.ts'
test('legacy state lookup is repeatable, restored settings cannot target the original vault', async (t) => {
  const parent = mkdtempSync(join(tmpdir(), 'talos-recovery-'))
  t.after(() => rmSync(parent, { recursive: true, force: true, maxRetries: 3 }))
  const home = join(parent, '.adwaith620-hephaestus'),
    root = join(parent, 'vault')
  mkdirSync(home)
  mkdirSync(root)
  const store = new Store(join(home, 'core.sqlite'))
  const vault = new Vault(root)
  const backupPath = join(parent, 'snapshot'),
    copy = join(parent, 'copy')
  try {
    const account = accounts(store).change({ ...offline, name: 'Local', action: 'create' })
    const agent = await new Core(store, [mock]).register({
      name: 'Legacy',
      account,
      adapter: 'mock',
      provider: 'offline',
      model: 'mock-v1',
    })
    assert.deepEqual(candidates(store, ['runtime/cancellation']), ['Legacy'])
    store.studio(workspace()).save('vault-path', root)
    const approved = projects(store).configure(
      { name: 'Example', objective: 'Keep', enabled: true, readers: [agent.id] },
      root,
    )
    const queued = store.enqueue(agent, undefined, undefined, approved)
    store.change(queued.id, { state: 'interrupted', error: 'OWNER_EXITED' })
    assert.equal(store.studio('tracking:' + workspace()).list().length, 1)
    await vault.change(
      { action: 'put', id: 'sample', note: { body: 'Keep this', category: 'preference', scope: 'private' } },
      async () => true,
    )
    const row = vault.history('sample')[0]!
    const legacy = recordedText(row)!.replace('talos: 1', 'hephaestus: 1')
    assert.equal(recordedText({ ...row, hash: digest(legacy) }), legacy)
  } finally {
    store.close()
    vault.close()
  }
  assert.equal(defaultHome(parent), home)
  assert.equal(defaultHome(parent), home)
  await backup(home, backupPath)
  await restore(backupPath, copy)
  const restored = new Store(join(copy, 'core.sqlite'))
  try {
    const tracking = projects(restored)
    const profile = accounts(restored).list()[0]!
    assert.equal(profile.checked, undefined)
    assert.equal(profile.info, undefined)
    assert.equal(restored.agent('Legacy').account, profile.id)
    assert.deepEqual(candidates(restored, ['runtime/cancellation']), [])
    await new Core(restored, [mock]).inspect(profile.id)
    assert.deepEqual(candidates(restored, ['runtime/cancellation']), ['Legacy'])
    assert.equal(tracking.current()?.enabled, false)
    assert.deepEqual(restored.studio('tracking:' + workspace()).list(), [])
    assert.equal(tracking.current()?.readers[0], restored.agent('Legacy').id)
    assert.equal(restored.studio(workspace()).get('vault-path'), undefined)
    assert.equal(restored.studio(workspace()).get('restored-vault-path'), root)
    tracking.configure({ name: 'Reattached', objective: 'Keep', enabled: true }, join(copy, 'StudioVault'))
    await new Core(restored, [mock]).run('Legacy', 'work')
    assert.equal(tracking.timeline()[0]?.status, 'recorded')
  } finally {
    restored.close()
  }
  const source = new Vault(root)
  try {
    assert.equal(source.catalog().length, 1)
  } finally {
    source.close()
  }
})

test('recover only tracked terminal work, including parallel steps with isolated directories', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'talos-journal-'))
  const vault = join(root, 'vault'),
    step = join(root, 'step')
  mkdirSync(vault)
  mkdirSync(step)
  const path = join(root, 'core.sqlite')
  const store = new Store(path)
  t.after(() => {
    store.close()
    rmSync(root, { recursive: true, force: true })
  })
  const agent = await new Core(store, [mock]).register({
    name: 'Scout',
    adapter: 'mock',
    provider: 'offline',
    model: 'mock-v1',
  })
  const p = projects(store)
  const interrupt = (id: string) => store.change(id, { state: 'interrupted', error: 'OWNER_EXITED' })
  interrupt(store.enqueue(agent).id)
  const settings = { name: 'Demo', objective: 'First brief', enabled: true }
  const tracked = p.configure(settings, vault)
  // The worker exits with a running task before Core can finalize it.
  const child = `
    import {Store} from './src/store.ts'
    import {projects} from './src/projects.ts'
    const store=new Store(process.argv[1])
    const task=store.enqueue(store.agent('Scout'),undefined,
      {workflowId:crypto.randomUUID(),step:'parallel',cwd:process.argv[2]},projects(store).current())
    store.change(task.id,{state:'running',configured:task.requested})
    console.log(task.id)
    store.close()
  `
  const task = store.task(
    execFileSync(process.execPath, ['--input-type=module', '-e', child, path, step], {
      encoding: 'utf8',
      windowsHide: true,
    }).trim(),
  )
  assert.notEqual(task.workspace, tracked.id)
  await p.recover()
  assert.equal(p.timeline().length, 0)
  assert.deepEqual(
    store.recover().map((item) => item.id),
    [task.id],
  )
  p.configure({ ...settings, objective: 'New brief' }, vault)
  await p.recover()
  await p.recover()
  assert.deepEqual(
    p.timeline().map((e) => e.id),
    [task.id],
  )
  const v = new Vault(vault)
  try {
    assert.equal(v.history('task-' + task.id).length, 1)
    assert.match(readFileSync(join(vault, 'TALOS', 'task-' + task.id + '.md'), 'utf8'), /First brief/)
  } finally {
    v.close()
  }
  const abandoned = store.enqueue(agent, undefined, undefined, tracked)
  p.configure({ ...settings, enabled: false }, vault)
  interrupt(abandoned.id)
  p.configure(settings, vault)
  await p.recover()
  assert.equal(p.timeline().length, 1)
})

import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
test('portable launchers can be created once in a new directory without installing anything', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'talos-launch-'))
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }))
  const target = join(root, "Operator's shortcuts")
  const create = () =>
    execFileSync(process.execPath, ['tools/shortcut.mjs', target], { windowsHide: true, stdio: 'pipe' })
  create()
  assert.throws(create)
  if (process.platform === 'win32') {
    for (const name of ['TALOS Studio.lnk', 'TALOS Tray.lnk', 'TALOS.ico'])
      assert.ok(statSync(join(target, name)).size > 32)
  } else {
    const mac = process.platform === 'darwin'
    const file = join(target, mac ? 'TALOS.command' : 'TALOS.desktop')
    assert.ok(statSync(file).mode & 0o100)
    assert.match(readFileSync(file, 'utf8'), /cli\.ts['"] desktop/)
    if (mac) execFileSync('/bin/sh', ['-n', file])
  }
})

test('a late discovery response cannot undo a local invalidation', async (t) => {
  const store = new Store(':memory:')
  t.after(() => store.close())
  const m = accounts(store)
  const id = m.change({ ...offline, action: 'create', name: 'Local' })
  const started = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const core = new Core(store, [
    {
      ...mock,
      async discover(...args: Parameters<typeof mock.discover>) {
        started.resolve()
        await release.promise
        return mock.discover(...args)
      },
    },
  ])
  const pending = core.inspect(id)
  await started.promise
  m.change({ action: 'invalidate', id })
  release.resolve()
  await assert.rejects(pending, /INVALID_CONFIG/)
  assert.equal(m.get(id).info, undefined)
  assert.equal(m.get(id).checked, undefined)
  assert.deepEqual(inventory(store, id), [])
  await core.inspect(id)
  assert.ok(m.get(id).info)
})

test('a change in the project grant during discovery cancels dispatch of the previous brief', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'talos-grant-'))
  const store = new Store(':memory:')
  t.after(() => {
    store.close()
    rmSync(root, { recursive: true, force: true })
  })
  const p = projects(store)
  const settings = { name: 'Test', objective: 'Previously shared', enabled: true }
  let calls = 0
  const core = new Core(store, [
    {
      ...mock,
      async discover(...args: Parameters<typeof mock.discover>) {
        if (p.current()) p.configure({ ...settings, enabled: false }, root)
        return mock.discover(...args)
      },
      async execute(run: Parameters<typeof mock.execute>[0]) {
        calls++
        return mock.execute(run)
      },
    },
  ])
  const bot = await core.register({ name: 'Bot', adapter: 'mock', provider: 'offline', model: 'mock-v1' })
  p.configure({ ...settings, readers: [bot.id] }, root)
  assert.equal((await core.run('Bot', 'Start')).task.error, 'PERMISSION_DENIED')
  assert.equal(calls, 0)
  assert.deepEqual(p.timeline(), [])
})
