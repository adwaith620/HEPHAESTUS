import { projects } from '../projects.ts'
import { candidates } from '../inventory.ts'
import { authorizeAgent } from '../policy.ts'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Fault, safeCode, type Adapter } from '../contract.ts'
import { accountContext } from '../config.ts'
import { bindAccount } from '../profiles.ts'
import { Core, type DispatchGate } from '../core.ts'
import type { Store } from '../store.ts'
import type { MemoryReader } from '../brain/search.ts'
import { runStep } from './dialogue.ts'
import { hash, plan, summary, workspace, type Workflow, type Result } from './model.ts'

type Options = {
  signal?: AbortSignal
  gate?: DispatchGate
  retryOf?: string
  memory?: { allowed: string[], reader: MemoryReader }
  onStart?: (id: string) => void
}

export async function runFlow(store: Store, adapters: Adapter[], input: unknown, options: Options = {}) {
  const config = plan(input)
  const ids: string[] = []
  const revisions: Array<number | undefined> = []
  const scope = workspace()
  for (const step of config.steps) {
    if(step.requires&&!candidates(store,step.requires,'workflow').includes(step.agent)) throw new Fault('PERMISSION_DENIED')
    for (const name of [step.agent, step.advisor]) {
      if (!name) continue
      const agent = store.agent(name)
      if (agent.here && agent.bound !== scope) throw new Fault('PERMISSION_DENIED')
      const check = () => authorizeAgent(agent, 'workflow')
      if (agent.account) accountContext.run(bindAccount(store,agent.account,agent.adapter,agent.provider),check)
      else check()
      ids.push(agent.id)
      revisions.push(agent.revision)
    }
  }
  if (config.sharedMemory && (!options.memory || ids.some(id => !options.memory?.allowed.includes(id)))) {
    throw new Fault('PERMISSION_DENIED')
  }
  const tracking=projects(store)
  const project = tracking.active()
  const core = new Core(store, adapters, config.sharedMemory ? options.memory?.reader : undefined, name=>{
    const access=options.gate?.(name)
    const p=tracking.active()
    if (p?.revision !== project?.revision || !!p !== !!project) throw new Fault('PERMISSION_DENIED')
    // A dependency can pass the worker's output to every other participant.
    return {...access,handover:access?.handover!==false && !!p?.enabled && ids.every(id=>p.readers.includes(id))}
  })
  const configHash = hash(JSON.stringify({ config, ids, ...(project && {project: hash(JSON.stringify(project))}), ...(revisions.some(Boolean) && {revisions}) }))
  const prior = options.retryOf ? store.flow(options.retryOf) : undefined
  if (prior && (prior.configHash !== configHash || prior.workspace !== scope ||
    prior.state === 'running' || prior.state === 'succeeded')) throw new Fault('INVALID_FLOW')
  // On disagreement, retry each voter and all steps that depend on those votes.
  const refresh = new Set(prior?.agreement === false ? config.consensus : [])
  for (let i = 0; i < config.steps.length && refresh.size; i++) {
    for (const step of config.steps) if (step.needs.some(dep => refresh.has(dep))) refresh.add(step.id)
  }
  const run: Workflow = {
    version: 1, id: randomUUID(), owner: process.pid, configHash, workspace: scope,
    state: 'running', retryOf: prior?.id ?? null, started: new Date().toISOString(), ended: null,
    messages: [], agreement: null, error: null,
    results: config.steps.map(s => {
      const done = prior?.results.find(r => r.id === s.id && r.state === 'succeeded')
      if (done && prior && !refresh.has(s.id)) return { ...done, reusedFrom: done.reusedFrom ?? prior.id }
      return {
        id: s.id, role: s.role, agent: s.agent, advisor: s.advisor ?? null, needs: s.needs,
        state: 'pending', output: null, turns: [], error: null, check: 'unchecked', digest: null, reusedFrom: null,
      }
    }),
  }
  store.startFlow(run)
  const controller = new AbortController()
  const signal = controller.signal
  const stop = () => controller.abort(new Fault('FLOW_CANCELLED'))
  const deadline = setTimeout(() => controller.abort(new Fault('DEADLINE')), config.timeoutSeconds * 1000)
  const poll = setInterval(() => {
    try { if (store.cancelled(run.id)) stop() }
    catch { controller.abort(new Fault('STORE_ERROR')) }
  }, 250)
  options.signal?.addEventListener('abort', stop, { once: true })
  if (options.signal?.aborted) stop()
  const steps = new Map(config.steps.map(s => [s.id, s]))
  const results = new Map(run.results.map(s => [s.id, s]))

  async function execute(row: Result) {
    let isolated: string | undefined
    try {
      const requires=steps.get(row.id)?.requires
      if(requires&&!candidates(store,requires,'workflow').includes(row.agent))throw new Fault('PERMISSION_DENIED')
      if (config.concurrency > 1) isolated = mkdtempSync(join(tmpdir(), 'talos-step-'))
      await runStep(store, core, run, steps.get(row.id)!, row, isolated ?? process.cwd(), signal)
    } catch (error) {
      row.state = signal.aborted ? 'cancelled' : 'failed'
      row.error = safeCode(signal.aborted ? signal.reason : error, 'ADAPTER_FAILED')
    } finally {
      if (isolated) rmSync(isolated, { recursive: true, force: true, maxRetries: 3 })
    }
  }

  try {
    options.onStart?.(run.id)
    if (store.cancelled(run.id)) stop()
    // Each wave waits for all child cleanup before releasing resources. An
    // advisor replaces its paused worker in the same slot, even at width one.
    while (!signal.aborted) {
      const pending = run.results.filter(s => s.state === 'pending')
      if (!pending.length) break
      const ready: Result[] = []
      const votes = config.consensus?.map(id => results.get(id)!)
      if (votes?.every(v => v.state === 'succeeded')) {
        run.agreement = new Set(votes.map(v => v.digest)).size === 1
      }
      for (const row of pending) {
        const deps = row.needs.map(id => results.get(id)!)
        // No dependent may consume one vote while the other votes are unresolved.
        if (votes && deps.some(d => votes.includes(d))) {
          if (run.agreement === false) {
            row.state = 'blocked'
            row.error = 'NO_CONSENSUS'
            continue
          }
          deps.push(...votes)
        }
        if (deps.some(s => ['failed', 'blocked', 'cancelled'].includes(s.state))) {
          row.state = 'blocked'
          row.error = 'DEPENDENCY_FAILED'
        } else if (deps.every(s => s.state === 'succeeded')) ready.push(row)
      }
      if (!ready.length && pending.every(row => row.state === 'pending')) throw new Fault('INVALID_FLOW')
      const batch = await Promise.allSettled(ready.slice(0, config.concurrency).map(execute))
      if (batch.some(s => s.status === 'rejected')) throw new Fault('STORE_ERROR')
      store.saveFlow(run)
      if (store.cancelled(run.id)) stop()
    }
    if (signal.aborted) throw signal.reason
    const failure = run.results.find(s => s.state === 'failed')
    if (failure) throw new Fault(failure.error ?? 'ADAPTER_FAILED')
    if (config.consensus) {
      run.agreement = new Set(config.consensus.map(id => results.get(id)!.digest)).size === 1
      if (!run.agreement) throw new Fault('NO_CONSENSUS')
    }
    run.state = 'succeeded'
  } catch (error) {
    run.error = safeCode(error, 'STORE_ERROR')
    run.state = run.error === 'FLOW_CANCELLED' ? 'cancelled' : 'failed'
    for (const row of run.results) {
      if (['pending', 'planning', 'consulting', 'running'].includes(row.state)) {
        row.state = 'cancelled'
        row.error = run.error
      }
    }
  } finally {
    options.signal?.removeEventListener('abort', stop)
    clearTimeout(deadline)
    clearInterval(poll)
    run.ended = new Date().toISOString()
    store.saveFlow(run)
  }
  return summary(run)
}
