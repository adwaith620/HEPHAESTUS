import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { parseRegistry, bounded } from '../src/registry.ts'
import { localCommand } from '../src/native/generic.ts'
import { localOpenCodeEnvironment } from '../src/native/catalogue.ts'
import { authorize } from '../src/policy.ts'

test('OpenCode local preset binds one explicit loopback model, denies tools and rejects other routes', (t) => {
  const saved = process.env
  const dir = mkdtempSync(join(tmpdir(), 'heph-local-'))
  t.after(() => {
    process.env = saved
    rmSync(dir, { recursive: true, force: true })
  })
  const url = 'http://127.0.0.1:52841/v1'
  const launch = { url, models: { small: [] } }
  process.env = {
    ...saved,
    HEPHAESTUS_OPENCODE_LOCAL_HOME: dir,
    HEPHAESTUS_PERMITS: 'opencode/llamacpp/local/single',
    HEPHAESTUS_MANAGED_LLAMACPP: JSON.stringify(launch),
  }
  delete process.env.HEPHAESTUS_MANAGED_LLAMACPP_KEY
  const env = localOpenCodeEnvironment()
  const cfg = JSON.parse(env.OPENCODE_CONFIG_CONTENT)
  assert.deepEqual(cfg.enabled_providers, ['llamacpp'])
  assert.equal(cfg.provider.llamacpp.options.baseURL, url)
  assert.equal(cfg.model, 'llamacpp/small')
  assert.equal(cfg.small_model, cfg.model)
  assert.equal(cfg.permission['*'], 'deny')
  assert.equal(cfg.default_agent, 'plan')
  assert.equal(env.OPENCODE_DISABLE_PROJECT_CONFIG, 'true')
  assert.equal(env.HOME, dir)
  assert.equal(authorize('opencode', 'llamacpp', 'single', cfg.model).auth, 'local')
  for (const id of ['ollama/small', 'openai/small', 'llamacpp/cloud', 'llamacpp/auto', 'llamacpp/a/b']) {
    assert.throws(() => authorize('opencode', 'llamacpp', 'single', id), /PENDING_REVIEW/)
  }
  for (const models of [{ small: ['high'] }, { small: [], large: [] }]) {
    process.env.HEPHAESTUS_MANAGED_LLAMACPP = JSON.stringify({ url, models })
    assert.throws(() => localOpenCodeEnvironment(), /INVALID_CONFIG/)
  }
  process.env.HEPHAESTUS_MANAGED_LLAMACPP = JSON.stringify({ ...launch, url: 'https://inference.example.org/v1' })
  assert.throws(() => localOpenCodeEnvironment(), /INVALID_ENDPOINT/)
  process.env.HEPHAESTUS_OPENCODE_LOCAL_HOME = '.'
  assert.throws(() => localOpenCodeEnvironment(), /UNSAFE_PATH/)
})

test('registry rejects incompatible versions and drops executable data and unsafe links', async () => {
  const agent = {
    id: 'peer',
    name: 'Peer',
    version: '1',
    repository: 'javascript:example',
    distribution: { binary: { 'win32-x86_64': { cmd: 'do-not-run' } } },
  }
  assert.throws(() => parseRegistry({ version: '2.0.0', agents: [agent] }))
  const data = parseRegistry({ version: '1.0.0', agents: [agent, agent, { ...agent, id: '../escape' }] })
  assert.equal(data.agents.length, 1)
  assert.deepEqual(data.agents[0]?.systems, ['win32-x86_64'])
  assert.doesNotMatch(JSON.stringify(data), /do-not-run|javascript/)
  await assert.rejects(bounded(new Response('abcdef').body, 3), /RESOURCE_LIMIT/)
})

test('custom peer requires a reviewed binary, exact arguments and matching digest', (t) => {
  const old = process.env
  const dir = mkdtempSync(join(tmpdir(), 'peer-'))
  const file = join(dir, process.platform === 'win32' ? 'heph-peer.exe' : 'heph-peer')
  t.after(() => {
    process.env = old
    rmSync(dir, { recursive: true, force: true })
  })
  writeFileSync(file, 'sample')
  process.env = {
    ...old,
    HEPHAESTUS_ACP_CUSTOM_ID: 'heph-peer',
    HEPHAESTUS_ACP_CUSTOM: JSON.stringify([file, 'acp']),
    HEPHAESTUS_ACP_CUSTOM_SHA256: createHash('sha256').update('sample').digest('hex'),
  }
  assert.equal(localCommand('custom').identity, 'heph-peer')
  writeFileSync(file, 'changed')
  assert.throws(() => localCommand('custom'), /INTEGRITY_FAILED/)
  process.env.HEPHAESTUS_ACP_CUSTOM = JSON.stringify([file, '--yolo'])
  assert.throws(() => localCommand('custom'), /INVALID_CONFIG/)
})
