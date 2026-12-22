import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bindAdapter, communityAdapter, describe, extension, mock, type Adapter } from '../src/sdk.ts'
import { checkAdapter } from '../src/sdk-testing.ts'
import { routes } from '../src/policy.ts'

const sample = { name: 'Sample', adapter: 'mock', provider: 'offline', model: 'mock-v1' }
test('all registered routes have versioned descriptors distinct from measured capability', () => {
  for (const rule of routes) {
    const data = describe(rule)
    assert.equal(data.version, 1)
    assert.equal(data.features.streaming, 'unknown')
    assert.equal(data.features.independentVerification, 'unsupported')
  }
  assert.throws(() => bindAdapter({ ...mock, key: 'unreviewed' }), /INVALID_CONFIG/)
})

test('standard contract supports minimal and streaming session implementations', async () => {
  const basic = await checkAdapter(mock, sample, 'demo', 'Mock receipt for 4 UTF-8 bytes. No model invoked.')
  assert.equal(basic.features.sessions, 'unsupported')
  const example: Adapter = {
    ...mock,
    async discover(...args) {
      return { ...(await mock.discover(...args)), sessions: true, streaming: true }
    },
    async execute(run) {
      run.signal.throwIfAborted()
      run.onDelta?.('example')
      return { output: 'example', sessionId: run.resume ?? 'test', reported: run.configured }
    },
  }
  const extended = await checkAdapter(example, sample, 'test', 'example')
  assert.equal(extended.features.resume, 'reported')
})

test('external packages cannot self-approve, select credentials or silently upgrade', () => {
  const input = {
    sdk: 1,
    id: 'heph-fixture',
    transport: 'acp-stdio',
    version: '1.0.0',
    auth: 'none',
    permissions: ['prompt'],
    platforms: ['win32', 'darwin', 'linux'],
    sha256: 'a'.repeat(64),
  }
  assert.ok(extension.safeParse(input).success)
  assert.ok(extension.safeParse({...input,id:'talos-fixture'}).success)
  for (const override of [
    { sdk: 2 },
    { permissions: ['network'] },
    { auth: 'oauth' },
    { classification: 'VERIFIED_PERMITTED' },
    { args: ['--yolo'] },
    { id: 'codex' },
    { sha256: '' },
    { entrypoint: 'package' },
  ]) {
    assert.throws(() => communityAdapter({ ...input, ...override }), /INVALID_CONFIG/)
  }
  assert.throws(() => communityAdapter(input), /INTEGRITY_FAILED/)
})
