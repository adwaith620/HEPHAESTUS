import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { test, type TestContext } from 'node:test'
import { Vault } from '../src/brain/vault.ts'

async function fixture(t: TestContext) {
  const base = mkdtempSync(join(tmpdir(), 'hephaestus-tools-'))
  const root = join(base, 'vault')
  mkdirSync(root)
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const env = { ...process.env, HEPHAESTUS_HOME: join(base, 'state'), HEPHAESTUS_VAULT: root,
    HEPHAESTUS_READERS: 'Atlas' }
  const call = (...args: string[]) => spawnSync(process.execPath, ['src/cli.ts', ...args], {
    env, encoding: 'utf8', input: 'approve\nyes\n', timeout: 15000,
  })
  for (const file of ['atlas', 'forge']) assert.equal(call('register', 'examples/' + file + '.json').status, 0)
  const vault = new Vault(root)
  try {
    for (const scope of ['global', 'private']) {
      await vault.change({ action: 'put', id: scope, note: {
        scope, category: 'knowledge', body: 'quartz ' + scope,
      } }, async () => true)
    }
  } finally { vault.close() }
  return { env, base, call }
}

test('CLI rejects piped approvals, applies opt-in grants, injects only matched notes', async t => {
  const { call, base } = await fixture(t)
  const file = join(base, 'body.md')
  writeFileSync(file, 'Save me')
  for (const args of [['put', 'new', 'knowledge', 'global', file], ['forget', 'global'], ['rollback', 'global', '1']]) {
    assert.match(call('brain', ...args).stderr, /APPROVAL_REQUIRED/)
  }
  assert.match(call('brain', 'search', 'Forge', 'quartz').stderr, /PERMISSION_DENIED/)
  assert.match(call('brain', 'read', 'Atlas', 'private').stderr, /MEMORY_NOT_FOUND/)
  const search = call('brain', 'search', 'Atlas', 'quartz')
  assert.equal(JSON.parse(search.stdout).length, 1)
  const output = (agent: string, prompt: string) => JSON.parse(call('run', agent, prompt).stdout).output
  assert.match(output('Forge', 'quartz'), /for 6 UTF-8/)
  assert.doesNotMatch(output('Atlas', 'quartz'), /for 6 UTF-8/)
  assert.match(output('Atlas', 'absent'), /for 6 UTF-8/)
})

test('CLI refuses to start a harness inside the configured vault', async t => {
  const { env } = await fixture(t)
  const result = spawnSync(process.execPath, ['src/cli.ts', 'run', 'Forge', 'example'], {
    env: { ...env, HEPHAESTUS_VAULT: process.cwd() }, encoding: 'utf8',
  })
  assert.match(result.stderr, /UNSAFE_PATH/)
})

test('stdio MCP binds one reader, exposes no writer and rejects scope escalation', { timeout: 20000 }, async t => {
  const { env, call } = await fixture(t)
  const child = spawn(process.execPath, ['src/cli.ts', 'brain', 'mcp', 'Atlas'], { env, windowsHide: true })
  const closed = new Promise(resolve => child.once('close', resolve))
  const responses = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const send = (method: string, params: object, id?: number) =>
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  let id = 0
  async function rpc(method: string, params: object) {
    send(method, params, ++id)
    const line = await responses.next()
    assert.ok(!line.done)
    const reply = JSON.parse(line.value)
    assert.equal(reply.id, id)
    return reply
  }
  try {
    const init = await rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {},
      clientInfo: { name: 'offline-tests', version: '1' } })
    assert.ok(init.result.capabilities.tools)
    send('notifications/initialized', {})
    const listed = await rpc('tools/list', {})
    assert.deepEqual(listed.result.tools.map((tool: { name: string }) => tool.name).sort(),
      ['memory_read', 'memory_search'])
    const tool = (name: string, args: object) => rpc('tools/call', { name, arguments: args })
    const result = await tool('memory_search', { query: 'quartz' })
    assert.match(result.result.content[0].text, /quartz global/)
    assert.doesNotMatch(result.result.content[0].text, /quartz private/)
    for (const response of [
      await tool('memory_read', { id: 'private' }),
      await tool('memory_write', { id: 'global', approved: true }),
      await tool('memory_read', { id: '../private' }),
    ]) assert.ok(response.error || response.result.isError)
    assert.equal(JSON.parse(call('brain', 'history', 'global').stdout).length, 1)
  } finally {
    child.stdin.end()
    const timer = setTimeout(() => child.kill(), 3000)
    const status = await closed
    clearTimeout(timer)
    assert.equal(status, 0)
  }
})
