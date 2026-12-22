import { env } from '../src/config.ts'
import { authorize } from '../src/policy.ts'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Core } from '../src/core.ts'
import { Store } from '../src/store.ts'
import { Fault, safeCode, type Response, type Selection } from '../src/contract.ts'
import { codex } from '../src/native/codex.ts'
import { antigravity } from '../src/native/antigravity.ts'

const target = env.TALOS_LIVE
const pairs = Number(process.env.LIVE_PAIRS ?? 2)
if (!['codex', 'antigravity', 'both'].includes(target ?? '') || !Number.isInteger(pairs) || pairs < 1 || pairs > 10) {
  throw Error('Select TALOS_LIVE and 1–10 LIVE_PAIRS. Each pair consumes two native turns.')
}
const previous = process.cwd()
const dir = mkdtempSync(join(tmpdir(), 'talos-pair-'))
const state = mkdtempSync(join(tmpdir(), 'talos-state-'))
const store = new Store(join(state, 'core.sqlite'))
try {
  process.chdir(dir)
  for (const [adapter, provider] of [[codex(), 'openai'], [antigravity(), 'google']] as const) {
    if (target !== 'both' && target !== adapter.key) continue
    const prefix = 'LIVE_' + adapter.key.toUpperCase()
    const model = env[prefix + '_MODEL']
    const effort = env[prefix + '_EFFORT']
    if (!model || !effort) throw Error('Provide explicit model and effort for ' + adapter.key)
    const core = new Core(store, [adapter])
    const agent = await core.register({ name: adapter.key, adapter: adapter.key, provider, model, effort })
    const samples: Array<{ pair: number, path: string, first: number, complete: number }> = []
    const first = randomInt(2)
    for (let pair = 1; pair <= pairs; pair++) {
      const code = randomBytes(6).toString('hex')
      const prompt = 'Use no tools. Reply with only this plain-text code: ' + code
      const order = ['direct', 'core']
      if ((pair + first) % 2) order.reverse()
      for (const path of order) {
        const signal = AbortSignal.timeout(180000)
        let startText = 0
        let text = ''
        const start = performance.now()
        const onDelta = (chunk: string) => {
          if (chunk && !startText) startText = performance.now()
          text += chunk
        }
        authorize(adapter.key, provider, 'single', model)
        const result: Response | Awaited<ReturnType<Core['run']>> = path === 'direct'
          ? await adapter.execute({ taskId: randomUUID(), agent, configured: { model, effort }, signal, prompt, onDelta })
          : await core.run(agent.name, prompt, signal, { onDelta })
        const end = performance.now()
        if ('task' in result && result.task.error) throw new Fault(result.task.error)
        const report: Selection | null = 'task' in result ? result.task.reported : result.reported
        if (report?.model !== model || report.effort !== effort) throw new Fault('SELECTION_MISMATCH')
        if (!text.includes(code) || result.output?.trim() !== code) throw new Fault('CHECK_FAILED')
        samples.push({ pair, path, first: Math.round(startText - start), complete: Math.round(end - start) })
      }
    }
    console.log(JSON.stringify({ adapter: adapter.key, unit: 'ms', samples }))
  }
} catch (error) {
  console.error(safeCode(error, 'ADAPTER_FAILED'))
  process.exitCode = 1
} finally {
  store.close()
  process.chdir(previous)
  for (const path of [state, dir]) rmSync(path, { recursive: true, force: true, maxRetries: 3 })
}
