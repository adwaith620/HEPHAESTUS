import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test, type TestContext } from 'node:test'
import { promisify } from 'node:util'
import { Store } from '../src/store.ts'

function sandbox(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), 'talos-test-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const env = { ...process.env, TALOS_HOME: home }
  const db = join(home, 'core.sqlite')
  const call = (...args: string[]) => spawnSync(process.execPath, ['src/cli.ts', ...args], {
    env, encoding: 'utf8', input: 'SENSITIVE_MARKER', timeout: 15000,
  })
  const cli = (...args: string[]) => {
    const result = call(...args)
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout)
  }
  return { db, env, home, call, cli }
}

test('doctor identifies the project and refuses an unrelated database without altering it', t => {
  const { db, cli, call } = sandbox(t)
  const info = cli('doctor')
  assert.equal(info.repository, 'adwaith620/HEPHAESTUS')
  assert.equal(info.schema, null)
  const connection = new DatabaseSync(db)
  connection.exec('CREATE TABLE personal (data TEXT); PRAGMA user_version=2')
  connection.close()
  const before = readFileSync(db)
  for (const command of ['doctor', 'agents']) {
    const result = call(command)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /"error":"INCOMPATIBLE_STORE"/)
  }
  assert.deepEqual(readFileSync(db), before)
})

test('local example survives restarts, reads stdin and leaves no prompt in SQLite', t => {
  const { cli, db } = sandbox(t)
  assert.equal(cli('capabilities', 'mock', 'offline').sessions, false)
  const a = cli('register', 'examples/atlas.json')
  const b = cli('register', 'examples/forge.json')
  assert.deepEqual(cli('agents'), [a, b])
  const { task, output } = cli('run', 'Forge', '-')
  assert.match(output, /No model invoked/)
  assert.equal(task.agentId, b.id)
  assert.deepEqual(task.requested, { model: 'mock-v1' })
  assert.deepEqual(cli('task', task.id), task)
  assert.deepEqual(cli('tasks'), [task])
  assert.equal(cli('events', task.id).length, 3)
  assert.equal(readFileSync(db).includes('SENSITIVE_MARKER'), false)
})

test('CLI returns safe errors and refuses extra arguments', t => {
  const { call, home } = sandbox(t)
  const file = join(home, 'invalid.json')
  writeFileSync(file, 'SENSITIVE_MARKER')
  const invalid = call('register', file)
  assert.equal(invalid.status, 1)
  assert.match(invalid.stderr, /CONFIG_UNREADABLE/)
  assert.doesNotMatch(invalid.stderr, /SENSITIVE_MARKER/)
  assert.equal(call('agents', 'extra').status, 2)
  assert.match(call('events', 'missing').stderr, /UNKNOWN_TASK/)
})

test('concurrent CLI writers preserve unique names, distinct tasks and complete logs', async t => {
  const { cli, env, db } = sandbox(t)
  const invoke = (...args: string[]) => promisify(execFile)(process.execPath,
    ['src/cli.ts', ...args], { env, timeout: 15000 })
  const race = await Promise.allSettled([invoke('register', 'examples/atlas.json'),
    invoke('register', 'examples/atlas.json')])
  assert.equal(race.filter(r => r.status === 'fulfilled').length, 1)
  const rejected = race.find(r => r.status === 'rejected')
  assert.match(String(rejected?.reason), /DUPLICATE_NAME/)
  await Promise.all(Array.from({ length: 4 }, () => invoke('run', 'Atlas', 'test')))
  assert.equal(cli('tasks').length, 4)
  const store = new Store(db)
  try {
    const events = store.tasks().flatMap(task => store.events(task.id))
    assert.equal(new Set(events.map(e => e.seq)).size, 12)
    assert.ok(store.tasks().every(task => task.state === 'succeeded'))
  } finally { store.close() }
})

test('recover an exited owner exactly once, without re-execution', t => {
  const { cli, env } = sandbox(t)
  cli('register', 'examples/atlas.json')
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { Store } from './src/store.ts'
    import { join } from 'node:path'
    const store = new Store(join(process.env.TALOS_HOME, 'core.sqlite'))
    const task = store.enqueue(store.agent('Atlas'))
    store.change(task.id, { state: 'running', configured: task.requested })
    process.exit(9)
  `], { env, encoding: 'utf8', timeout: 15000 })
  assert.equal(child.status, 9, child.stderr)
  const [task] = cli('recover')
  assert.equal(task.state, 'interrupted')
  assert.equal(task.error, 'OWNER_EXITED')
  assert.deepEqual(cli('recover'), [])
  assert.equal(cli('events', task.id).length, 3)
})

test('event write failure rolls back the corresponding state update', t => {
  const { cli, db } = sandbox(t)
  const agent = cli('register', 'examples/atlas.json')
  const connection = new DatabaseSync(db)
  connection.exec("CREATE TRIGGER fail BEFORE INSERT ON events WHEN NEW.state='running' BEGIN SELECT RAISE(ABORT, 'stop'); END")
  connection.close()
  const store = new Store(db)
  try {
    const task = store.enqueue(agent)
    assert.throws(() => store.change(task.id, { state: 'running', configured: task.requested }), /stop/)
    assert.equal(store.task(task.id).state, 'queued')
    assert.equal(store.events(task.id).length, 1)
  } finally { store.close() }
})

test('refuse a future schema without overwriting it', t => {
  const { db } = sandbox(t)
  const connection = new DatabaseSync(db)
  connection.exec('PRAGMA user_version=999')
  connection.close()
  assert.throws(() => new Store(db), /INCOMPATIBLE_STORE/)
  const read = new DatabaseSync(db, { readOnly: true })
  assert.equal(read.prepare('PRAGMA user_version').get()?.user_version, 999)
  read.close()
})

test('background Studio starts, answers status and closes without exposing the private link in status', async t => {
  const { env, cli, call, home } = sandbox(t)
  Object.assign(env, { TALOS_VAULT: '', TALOS_PERMITS: '', TALOS_READERS: '' })
  assert.equal(cli('status').running, false)
  const vault = mkdtempSync(join(tmpdir(), 'talos-cli-vault-'))
  t.after(() => rmSync(vault, { recursive: true, force: true }))
  assert.equal(call('setup',vault).status, 0)
  assert.equal(cli('doctor').vaultConfigured, true)
  const started = call('start', '--background')
  assert.equal(started.status, 0, started.stderr)
  try {
    const status = cli('status')
    assert.equal(status.running, true)
    assert.deepEqual(Object.keys(status).sort(), ['pid', 'running', 'stopping'])
  } finally {
    assert.equal(cli('stop').stopping, true)
  }
  const { existsSync } = await import('node:fs')
  const { setTimeout: wait } = await import('node:timers/promises')
  for (let i = 0; i < 100 && existsSync(join(home, 'studio-control.json')); i++) await wait(50)
  assert.equal(existsSync(join(home, 'studio-control.json')), false)
  assert.equal(cli('status').running, false)
})
