import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { appendFileSync, existsSync, linkSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../src/store.ts'
import { Core } from '../src/core.ts'
import { Vault } from '../src/brain/vault.ts'
import { digest, markdown } from '../src/brain/model.ts'
import { mock } from '../src/mock.ts'
import { backup, defaultHome, restore } from '../src/maintenance.ts'
import { confidential, redact } from '../src/privacy.ts'
import { runFlow } from '../src/flow/engine.ts'
import { workspace } from '../src/flow/model.ts'
import { createRuntime } from '../src/studio/actions.ts'

const example = { name: 'Test', adapter: 'mock', model: 'mock-v1', provider: 'offline' }
const note = { category: 'decision', scope: 'private', body: 'Review content' }

function fixture(t: TestContext) {
  const parent = mkdtempSync(join(tmpdir(), 'heph-release-'))
  t.after(() => rmSync(parent, { recursive: true, force: true, maxRetries: 3 }))
  const home = join(parent, 'first home')
  const vault = join(home, 'StudioVault')
  mkdirSync(vault, { recursive: true })
  const file = join(home, 'core.sqlite')
  return { home, vault, file, dest: join(parent, 'backup'), next: join(parent, 'new home') }
}

test('new state is scoped, legacy state stays accessible and competing homes require a choice', t => {
  const { home } = fixture(t)
  const scoped = join(home, '.adwaith620-hephaestus')
  const legacy = join(home, '.hephaestus')
  assert.equal(defaultHome(home), scoped)
  mkdirSync(legacy)
  writeFileSync(join(legacy, 'other.txt'), 'unrelated')
  assert.equal(defaultHome(home), scoped)
  const file = join(legacy, 'core.sqlite')
  new Store(file).close()
  const original = readFileSync(file)
  assert.equal(defaultHome(home), legacy)
  mkdirSync(scoped)
  assert.throws(() => defaultHome(home), /AMBIGUOUS_HOME/)
  assert.deepEqual(readFileSync(file), original)
})

test('matching version numbers cannot authorize opening or copying a foreign core', async t => {
  const { home, dest } = fixture(t)
  const legacy = join(home, '.hephaestus')
  mkdirSync(legacy)
  const file = join(legacy, 'core.sqlite')
  for (const version of [1, 2]) {
    const db = new DatabaseSync(file)
    db.exec('CREATE TABLE IF NOT EXISTS agents (id TEXT PRIMARY KEY) STRICT; PRAGMA user_version=' + version)
    db.close()
    const original = readFileSync(file)
    assert.throws(() => defaultHome(home), /INCOMPATIBLE_STORE/)
    assert.throws(() => new Store(file), /INCOMPATIBLE_STORE/)
    await assert.rejects(backup(legacy, dest + version), /INCOMPATIBLE_STORE/)
    assert.deepEqual(readFileSync(file), original)
  }
})

test('a foreign version-one ledger is rejected before note operations or snapshot', async t => {
  const { home, vault, file, dest } = fixture(t)
  new Store(file).close()
  new Vault(vault).close()
  const ledger = join(vault, 'Hephaestus', '.history', 'revisions.sqlite')
  const db = new DatabaseSync(ledger)
  db.exec('ALTER TABLE revisions RENAME COLUMN entry TO unrelated')
  db.close()
  const original = readFileSync(ledger)
  assert.throws(() => new Vault(vault), /INCOMPATIBLE_STORE/)
  await assert.rejects(backup(home, dest), /INCOMPATIBLE_STORE/)
  assert.deepEqual(readFileSync(ledger), original)
})

test('backup and restore recover exact history, reports, settings and approved Markdown', async t => {
  const { home, file, vault, dest, next } = fixture(t)
  const store = new Store(file)
  const agent = await new Core(store, [mock]).register(example)
  const report = await runFlow(store, [mock], { steps: [{ id: 'draft', agent: agent.name, instruction: 'test' }] })
  store.studio(workspace()).save('team', { main: agent.name, advisors: [] })
  store.close()
  const brain = new Vault(vault)
  for (const id of ['one','two']) await brain.change({ action: 'put', id, note }, async () => true)
  await brain.change({ action: 'forget', id: 'two' }, async () => true)
  brain.close()
  writeFileSync(join(vault, 'other.md'), 'unmanaged')
  assert.equal((await backup(home, dest)).notes, 1)
  assert.equal((await restore(dest, next)).notes, 1)
  await assert.rejects(restore(dest, home), /UNSAFE_PATH/)
  const copy = new Store(join(next, 'core.sqlite'))
  try {
    assert.deepEqual(copy.agent(agent.name), agent)
    assert.deepEqual(copy.flow(report.id).messages, report.messages)
    assert.equal(copy.events(copy.tasks()[0]!.id).length, 3)
    assert.equal(copy.studio(workspace()).list().length, 1)
  } finally { copy.close() }
  const path = join(next, 'StudioVault')
  assert.equal(existsSync(join(path, 'other.md')), false)
  assert.equal(existsSync(join(path, 'Hephaestus', 'two.md')), false)
  assert.equal(readFileSync(join(path, 'Hephaestus', 'one.md'), 'utf8'), readFileSync(join(vault, 'Hephaestus', 'one.md'), 'utf8'))
  const restored = new Vault(path)
  try { assert.equal(restored.history('two').length, 2) } finally { restored.close() }
})

test('v1 snapshot migrates on first open without changing the original or losing events', async t => {
  const { home, file, vault, dest, next } = fixture(t)
  rmSync(vault, { recursive: true })
  const db = new Store(file)
  const core = new Core(db, [mock])
  await core.register(example)
  const result = await core.run('Test', 'check')
  const events = db.events(result.task.id)
  const persisted = db.task(result.task.id)
  db.close()
  const old = new DatabaseSync(file)
  old.exec('DROP TABLE workflows; PRAGMA user_version=1')
  old.close()
  const before = readFileSync(file)
  await backup(home, dest)
  await restore(dest, next)
  const upgraded = new Store(join(next, 'core.sqlite'))
  try {
    assert.deepEqual(upgraded.flows(), [])
    assert.deepEqual(upgraded.events(result.task.id), events)
    assert.deepEqual(upgraded.task(result.task.id), persisted)
  } finally { upgraded.close() }
  assert.deepEqual(readFileSync(file), before)
})

test('backup verifies older revisions and accepts an explicitly adopted edit', async t => {
  const { home, file, vault, dest, next } = fixture(t)
  new Store(file).close()
  const brain = new Vault(vault)
  try {
    await brain.change({ action: 'put', id: 'one', note }, async () => true)
    appendFileSync(join(vault, 'Hephaestus', 'one.md'), 'edited')
    await brain.change({ action: 'adopt', id: 'one' }, async () => true)
    await brain.change({ action: 'rollback', id: 'one', target: 1 }, async () => true)
  } finally { brain.close() }
  assert.equal((await backup(home, dest)).notes, 1)
  const db = new DatabaseSync(join(vault, 'Hephaestus', '.history', 'revisions.sqlite'))
  try { db.exec("UPDATE revisions SET entry='{}' WHERE version=1") } finally { db.close() }
  await assert.rejects(backup(home, next), /BACKUP_INVALID/)
  assert.equal(existsSync(join(next, 'manifest.json')), false)
})

test('backup refuses unreviewed edits and restore refuses a changed database', async t => {
  const { home, file, vault, dest, next } = fixture(t)
  new Store(file).close()
  const brain = new Vault(vault)
  await brain.change({ action: 'put', id: 'example', note }, async () => true)
  brain.close()
  await backup(home, dest)
  appendFileSync(join(dest, 'core.sqlite'), 'changed')
  await assert.rejects(restore(dest, next), /BACKUP_INVALID/)
  assert.equal(existsSync(next), false)
  appendFileSync(join(vault, 'Hephaestus', 'example.md'), 'external edit')
  await assert.rejects(backup(home, next), /MEMORY_CONFLICT/)
  assert.equal(existsSync(join(next, 'manifest.json')), false)
})

test('state rejects hard-linked databases and sidecars', t => {
  const { home, file } = fixture(t)
  const other = join(home, 'other')
  writeFileSync(other, 'untouched')
  linkSync(other, file + '-wal')
  assert.throws(() => new Store(file), /UNSAFE_PATH/)
  linkSync(other, file)
  assert.throws(() => new Store(file), /UNSAFE_PATH/)
  assert.equal(readFileSync(other, 'utf8'), 'untouched')
})

test('history cache invalidates for external and local commits and never leaks across workspaces', async t => {
  const { file } = fixture(t)
  const first = new Store(file)
  const other = new Store(file)
  try {
    const core = new Core(first, [mock])
    await core.register(example)
    const scope = workspace()
    assert.equal(first.timeline(scope).tasks.length, 0)
    await new Core(other, [mock]).run('Test', 'external')
    assert.equal(first.timeline(scope).tasks.length, 1)
    await core.run('Test', 'internal')
    first.timeline(scope).tasks.length = 0
    assert.equal(first.timeline(scope).tasks.length, 2)
    assert.equal(first.timeline('another').tasks.length, 0)
  } finally { first.close(); other.close() }
})

test('native session identifiers stay server-side during Studio chat and reports', async t => {
  const { file } = fixture(t)
  const store = new Store(file)
  const adapter = { ...mock, async execute() { return { sessionId: 'native-private', output: 'ok', reported: null } } }
  const runtime = createRuntime(store, [adapter])
  try {
    await runtime.actions.register(example)
    const packets: unknown[] = []
    await runtime.chat({ name: 'Test', prompt: 'test' }, p => packets.push(p), new AbortController().signal)
    const flow = await runFlow(store, [adapter], { steps: [{ id: 'one', agent: 'Test', instruction: 'test' }] })
    const state = runtime.actions.state()
    assert.ok(state.tasks[0]?.hasSession)
    assert.doesNotMatch(JSON.stringify([packets, state, runtime.actions.flow({ id: flow.id })]), /native-private/)
  } finally { await runtime.close(); store.close() }
})

test('sensitive patterns are withheld across memory and reports', async t => {
  const label = 'PRIVATE KEY-----'
  assert.equal(redact('-----BEGIN ' + label + '\ncontent\n-----END ' + label), '[redacted]')
  const { vault } = fixture(t)
  const brain = new Vault(vault)
  try {
    for (const prefix of ['github_pat_', 'npm_', 'password=', 'Basic ', 'api_key=']) {
      const body = prefix + 'x'.repeat(30)
      assert.ok(confidential(body))
      assert.doesNotMatch(redact(body), /xxxxxxxx/)
      await assert.rejects(brain.change({ action: 'put', id: 'one', note: { ...note, body } }, async () => true), /INVALID_MEMORY/)
    }
  } finally { brain.close() }
})

test('older notes caught by new credential rules remain correctable but unavailable to agents', async t => {
  const { vault } = fixture(t)
  const store = new Store(':memory:')
  t.after(() => store.close())
  const agent = await new Core(store, [mock]).register(example)
  const brain = new Vault(vault)
  const db = new DatabaseSync(join(vault, 'Hephaestus', '.history', 'revisions.sqlite'))
  try {
    const legacy = { category: 'decision', scope: 'global', body: 'npm_' + 'x'.repeat(24) } as const
    const file = markdown('one', 1, legacy)!
    writeFileSync(join(vault, 'Hephaestus', 'one.md'), file)
    db.prepare('INSERT INTO revisions VALUES (?,?,?,0)').run('one', 1, JSON.stringify({
      id: 'one', revision: 1, note: legacy, at: new Date().toISOString(), action: 'put', target: null,
      previous: null, actor: 'local-user', authorization: digest('test'), hash: digest(file),
    }))
    assert.equal(brain.history('one').length, 1)
    assert.throws(() => brain.reader([agent.id]).read(agent, 'one'), /MEMORY_NOT_FOUND/)
    await brain.change({ action: 'put', id: 'one', note }, async () => true)
    assert.throws(() => brain.preview({ action: 'rollback', id: 'one', target: 1 }), /INVALID_MEMORY/)
  } finally { db.close(); brain.close() }
})
