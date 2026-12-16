import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Core } from '../src/core.ts'
import { Store } from '../src/store.ts'
import { mock } from '../src/mock.ts'
import { runFlow } from '../src/flow/engine.ts'
import { workspace } from '../src/flow/model.ts'

async function sample(count: number, op: () => unknown) {
  const times: number[] = []
  for (let i = 0; i < count; i++) {
    const start = performance.now()
    await op()
    times.push(performance.now() - start)
  }
  times.sort((a, b) => a - b)
  const at = (p: number) => Number(times[Math.ceil(p * count) - 1]!.toFixed(3))
  return { count, medianMs: at(.5), p95Ms: at(.95), maxMs: at(1) }
}

const dir = mkdtempSync(join(tmpdir(), 'hephaestus-bench-'))
const store = new Store(join(dir, 'bench.sqlite'))
try {
  const core = new Core(store, [mock])
  const agent = await core.register({ name: 'Bench', adapter: 'mock', provider: 'offline', model: 'mock-v1' })
  const run = async () => {
    const result = await core.run(agent.name, 'synthetic task')
    assert.equal(result.task.state, 'succeeded')
  }
  await sample(10, run)
  const dispatch = await sample(250, run)
  const payload = 'x'.repeat(24 * 1024)
  const workflow = await sample(50, async () => {
    const flow = await runFlow(store, [{ ...mock, execute: async () => ({ output: payload, reported: null }) }],
      { steps: [{ id: 'one', agent: agent.name, instruction: 'benchmark' }] })
    assert.equal(flow.state, 'succeeded')
  })
  const scope = workspace()
  function read() {
    const data = store.timeline(scope)
    assert.equal(data.tasks.length, 310)
    assert.equal(data.flows.length, 50)
    return data
  }
  const first = await sample(1, read)
  const poll = await sample(50, () => JSON.stringify(read()))
  console.log(JSON.stringify({ node: process.version, os: process.platform, arch: process.arch, dispatch, workflow, first, poll }))
} finally {
  store.close()
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
}
