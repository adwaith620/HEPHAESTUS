import { remote } from '../remote.ts'
import { projects } from '../projects.ts'
import { inventory,annotate,candidates,allowRoute } from '../inventory.ts'
import { accounts } from '../profiles.ts'
import { env } from '../config.ts'
import { cached, refreshRegistry } from '../registry.ts'
import { catalogue, runtimeHint } from './catalogue.ts'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, realpathSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { promisify } from 'node:util'
import { z } from 'zod'
import { Fault, identifier, type Adapter } from '../contract.ts'
import { Core } from '../core.ts'
import { resolveNative } from '../native/process.ts'
import { Store } from '../store.ts'
import { runFlow } from '../flow/engine.ts'
import { confidential, redact } from '../privacy.ts'
import { repository, version } from '../version.ts'
import type { Task } from '../lifecycle.ts'
import { plan, summary, workspace } from '../flow/model.ts'
import { assertSeparateWorkspace } from '../brain/files.ts'
import { permitted } from '../brain/commands.ts'
import { project, digest, change, note } from '../brain/model.ts'
import { Vault } from '../brain/vault.ts'

const key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/)
const byId = z.strictObject({ id: z.uuid() })
const team = z.strictObject({
  main: key.nullable(), advisors: z.array(z.strictObject({ worker: key, advisor: key })).max(256),
})
const layout = z.record(key, z.strictObject({ x: z.number().min(-20000).max(20000), y: z.number().min(-20000).max(20000) }))
const savedPlan = z.strictObject({ name: z.string().trim().min(1).max(72), spec: z.unknown(), layout })
const chatRequest = z.strictObject({
  name: key, prompt: z.string().trim().min(1), resume: z.uuid().optional(),
})
const runGit = promisify(execFile)

async function changes() {
  const invoke = async (...args: string[]) => {
    const { stdout } = await runGit(resolveNative('git'), ['--no-pager', '--no-optional-locks', '-c', 'core.fsmonitor=false', ...args], {
      windowsHide: true, timeout: 5000, maxBuffer: 1024 * 1024,
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, GIT_TERMINAL_PROMPT: '0' },
    })
    return redact(stdout)
  }
  try {
    const status = await invoke('status', '--short', '--branch', '--', '.')
    const diff = await invoke('diff', '--no-ext-diff', '--no-textconv', '--', '.')
    const staged = await invoke('diff', '--cached', '--no-ext-diff', '--no-textconv', '--', '.')
    return { status, diff, staged }
  } catch { throw new Fault('GIT_UNAVAILABLE') }
}

function publicTask<T extends Task>({ sessionId, owner: _owner, workspace: _path, ...task }: T) {
  return { ...task, hasSession: !!sessionId }
}

export type ChatEvent = { id: string } | { text: string } | { result: { output: string | null, task: ReturnType<typeof publicTask<Task>> } }

export function createRuntime(store: Store, adapters: Adapter[], localVault?: string) {
  const cwd = realpathSync.native(process.cwd())
  const scope = workspace()
  const settings = store.studio(scope)
  const enabled = settings.list().some(item => item.name === 'local-vault' && item.data === true)
  const savedVault=z.string().optional().parse(settings.get('vault-path'))
  let root = env.TALOS_VAULT || savedVault || (enabled ? localVault : undefined)
  if (root) assertSeparateWorkspace(root)
  let vault = root ? new Vault(root) : undefined
  const core = new Core(store, adapters)
  const jobs = new Map<string, AbortController>()
  const flows = new Set<Promise<unknown>>()
  const shutdown = new AbortController()
  const pending = new Map<string, { expires: number, hash: string, input: unknown }>()
  const brain = () => {
    if (!vault) throw new Fault('VAULT_REQUIRED')
    return vault
  }
  const check = () => {
    if (shutdown.signal.aborted || workspace() !== scope) throw new Fault('UNSAFE_PATH')
    if (root) assertSeparateWorkspace(root)
  }
  function controller() {
    check()
    if (jobs.size >= 4 || flows.size) throw new Fault('SESSION_BUSY')
    return new AbortController()
  }
  function flowFor(data: unknown) {
    const flow = store.flow(byId.parse(data).id)
    if (flow.workspace !== scope) throw new Fault('UNKNOWN_FLOW')
    return flow
  }
  function validateTeam(data: unknown) {
    const prefs = team.parse(data)
    if (prefs.main) store.agent(prefs.main)
    const relations = new Map(prefs.advisors.map(a => [store.agent(a.worker).id, store.agent(a.advisor).id]))
    if (relations.size !== prefs.advisors.length) throw new Fault('INVALID_CONFIG')
    for (const start of relations.keys()) {
      const seen = new Set<string>()
      let current: string | undefined = start
      while (current) {
        if (seen.has(current)) throw new Fault('INVALID_CONFIG')
        seen.add(current)
        current = relations.get(current)
      }
    }
    return prefs
  }
  function registryView(data: NonNullable<ReturnType<typeof cached>>) {
    return {...data, agents: data.agents.map(a => ({...a, installed:runtimeHint(a.id)}))}
  }
  const manager=accounts(store)
  const gateway=remote(store,adapters,brain)
  const actions = {
    shutdown(){throw new Fault('PERMISSION_DENIED')},
    shareableNotes(){
      return brain().catalog().filter(n=>!n.pending&&n.note?.scope===project()).map(({id,revision})=>({id,revision}))
    },
    remoteStatus:gateway.status,enableRemote:gateway.enable,disableRemote:gateway.disable,pair:gateway.register,
    revoke:gateway.revoke,reviewProposal:gateway.review,decideProposal:gateway.decide,
    progress(){
      const p=projects(store)
      return {current:p.current(),timeline:p.timeline(100),registered:p.list().map(v=>({id:v.id,name:v.name,path:v.path}))}
    },
    async track(data:unknown){
      if(!root) throw new Fault('VAULT_REQUIRED')
      const saved = projects(store).configure(data,root)
      await gateway.disable()
      return saved
    },
    reconcile(){return projects(store).recover()},
    setup(data:unknown){
      const input=z.strictObject({complete:z.boolean(),background:z.boolean()}).parse(data)
      settings.save('background',input.background)
      settings.save('onboarding',input.complete)
      return true
    },
    async diagnostics(){return (await import('../maintenance.ts')).doctor()},
    profiles(){return manager.view().map(p=>({...p,items:inventory(store,p.id)}))},
    allowRoute(data:unknown){return allowRoute(store,data)},
    annotate(data:unknown){return annotate(store,data)},
    route(data:unknown){return candidates(store,z.array(z.string()).min(1).max(12).parse(data))},
    profile(data:unknown){return manager.change(data)},
    inspectProfile(data:unknown){
      const {id,model}=byId.extend({model:identifier.optional()}).parse(data)
      return core.inspect(id,shutdown.signal,model)
    },
    catalogue() {
      const data = cached(store)
      return { profiles:catalogue(adapters,store.agents().filter(a => !a.here || a.bound === scope)),
        registry:data && registryView(data) }
    },
    async refreshRegistry() { return registryView(await refreshRegistry(store)) },
    async probe(data: unknown) {
      const { adapter, provider, model, effort } = z.strictObject({
        confirm: z.literal(true), adapter: key, provider: key, model: identifier, effort: identifier.optional(),
      }).parse(data)
      const job = controller()
      const id = randomUUID()
      const scratch = new Store(':memory:')
      jobs.set(id, job)
      try {
        const signal = AbortSignal.any([shutdown.signal, job.signal, AbortSignal.timeout(90000)])
        const isolated = new Core(scratch, adapters)
        await isolated.register({ name: 'Probe', adapter, provider, model, effort, memory: 'off',
          ...(adapter === 'managed' && { tools: 'off' }) }, signal)
        const code = randomUUID().slice(0, 8)
        const { task, output } = await isolated.run('Probe',
          'No tools. Respond only with this code as plain text or a JSON object with a code field. ' + code, signal)
        if (task.state !== 'succeeded') throw new Fault(task.error ?? 'INCOMPLETE_TURN')
        if (adapter !== 'mock' && output?.trim() !== code) {
          let parsed: unknown
          try { parsed = JSON.parse(output ?? '') } catch { throw new Fault('CHECK_FAILED') }
          if (!z.strictObject({ code: z.literal(code) }).safeParse(parsed).success) throw new Fault('CHECK_FAILED')
        }
        return { offline: adapter === 'mock', reported: task.reported }
      } finally {
        jobs.delete(id)
        scratch.close()
      }
    },
    async edit(data:unknown) {
      const request = z.strictObject({id:z.uuid(),revision:z.int().nonnegative(),config:z.unknown()}).parse(data)
      return core.edit(request.id,request.revision,request.config,shutdown.signal)
    },
    retire(data:unknown) {
      const a = z.strictObject({name:key,id:z.uuid(),revision:z.int().nonnegative(),confirm:z.literal(true)}).parse(data)
      core.retire(a.name,a.id,a.revision)
      return true
    },
    state() {
      const items = settings.list()
      const agents = store.agents().filter(a=>!a.here || a.bound === scope)
      const activeNames=new Set(agents.map(a=>a.name))
      const prefs=team.parse(items.find(item => item.name === 'team')?.data ?? { main:null, advisors:[] })
      const allowed = permitted(store)
      const { tasks, flows } = store.timeline(scope)
      return {
        release: version, repository,platform:process.platform,
        onboarded:z.boolean().optional().parse(settings.get('onboarding'))??(agents.length>0),background:settings.get('background')===true,
        accounts: manager.view().map(({id,name,adapter,provider,preferred,permitted})=>({id,name,adapter,provider,preferred,permitted})),
        workspace: basename(cwd), path: cwd, version: process.version,
        adapters: adapters.map(a => a.key), agents, vault: root ?? null, localVault: localVault ?? null,
        categories: note.shape.category.options, project: project(),
        readers: vault ? agents.filter(a => allowed.includes(a.id)).map(a => a.name) : [],
        team: { main: prefs.main && activeNames.has(prefs.main) ? prefs.main : null,
          advisors: prefs.advisors.filter(a=>activeNames.has(a.worker)&&activeNames.has(a.advisor)) },
        plans: items.filter(item => item.name.startsWith('flow:')).map(item => {
          const saved = savedPlan.parse(item.data)
          return { ...saved, spec: plan(saved.spec) }
        }),
        active: [...jobs.keys()], flows, tasks: tasks.map(publicTask),
      }
    },
    team(data: unknown) {
      settings.save('team', validateTeam(data))
      return true
    },
    git: changes,
    events(data: unknown) {
      const { id } = byId.parse(data)
      if (!store.timeline(scope).tasks.some(t => t.id === id)) throw new Fault('UNKNOWN_TASK')
      return store.events(id)
    },
    discover(data: unknown) {
      const { adapter, provider, model } = z.strictObject({ adapter: key, provider: key, model: identifier.optional() }).parse(data)
      return core.discover(adapter, provider, shutdown.signal, model)
    },
    register(data: unknown) {
      return core.register(data, shutdown.signal)
    },
    cancel(data: unknown) {
      const job = jobs.get(byId.parse(data).id)
      if (!job) throw new Fault('UNKNOWN_TASK')
      job.abort()
      return true
    },
    save(data: unknown) {
      const draft = savedPlan.parse(data)
      if (confidential(JSON.stringify(draft))) throw new Fault('PERMISSION_DENIED')
      const spec = plan(draft.spec)
      for (const step of spec.steps) {
        store.agent(step.agent)
        if (step.advisor) store.agent(step.advisor)
      }
      settings.save('flow:' + draft.name, { ...draft, spec })
      return true
    },
    flow(data: unknown) {
      const { owner: _owner, workspace: _path, ...report } = summary(flowFor(data))
      for (const message of report.messages) message.sessionId = null
      for (const step of report.results) for (const turn of step.turns) turn.sessionId = null
      return report
    },
    stop(data: unknown) {
      const flow = flowFor(data)
      return store.cancelFlow(flow.id)
    },
    async run(data: unknown) {
      if (jobs.size || flows.size) throw new Fault('SESSION_BUSY')
      const request = z.strictObject({ spec: z.unknown(), retry: z.uuid().optional() }).parse(data)
      const spec = plan(request.spec)
      const allowed = permitted(store)
      const started = Promise.withResolvers<string>()
      const run = runFlow(store, adapters, spec, {
        signal: shutdown.signal, onStart: id => started.resolve(id),
        ...(spec.sharedMemory && { memory: { allowed, reader: brain().reader(allowed, true) } }),
        ...(request.retry && { retryOf: request.retry }),
      })
      flows.add(run)
      void run.catch(started.reject).finally(() => flows.delete(run))
      return { id: await started.promise }
    },
    enableVault(data: unknown) {
      z.strictObject({ confirm: z.literal(true) }).parse(data)
      if (root || !localVault || jobs.size || flows.size) throw new Fault('INVALID_CONFIG')
      // Only the launcher's fixed location is eligible. Never accept paths from the client.
      assertSeparateWorkspace(dirname(localVault))
      try { mkdirSync(localVault, { mode: 0o700 }) }
      catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e }
      assertSeparateWorkspace(localVault)
      vault = new Vault(localVault)
      root = localVault
      settings.save('local-vault', true)
      return true
    },
    notes() { return brain().catalog() },
    history(data: unknown) { return brain().history(z.strictObject({ id: z.string() }).parse(data).id) },
    preview(data: unknown) {
      const { input, revision } = z.strictObject({ input: change, revision: z.number().int().nonnegative() }).parse(data)
      const preview = brain().preview(input)
      if (preview.revision !== revision + 1) throw new Fault('MEMORY_CONFLICT')
      for (const [id, item] of pending) if (item.expires < performance.now()) pending.delete(id)
      if (pending.size >= 32) throw new Fault('MEMORY_BUSY')
      const token = randomUUID()
      pending.set(token, { input, hash: digest(JSON.stringify(preview)), expires: performance.now() + 120000 })
      return { token, preview }
    },
    async decide(data: unknown) {
      const { token, approve } = z.strictObject({ token: z.uuid(), approve: z.boolean() }).parse(data)
      const item = pending.get(token)
      pending.delete(token)
      if (!item || performance.now() > item.expires) throw new Fault('APPROVAL_REQUIRED')
      if (!approve) return null
      return brain().change(item.input, async current => {
        if (digest(JSON.stringify(current)) !== item.hash) throw new Fault('MEMORY_CONFLICT')
        return true
      })
    },
  }

  async function chat(data: unknown, emit: (event: ChatEvent) => void, disconnect: AbortSignal) {
    const input = chatRequest.parse(data)
    const agent = store.agent(input.name)
    const allowed = permitted(store)
    const runtime = vault && allowed.includes(agent.id) ? new Core(store, adapters, vault.reader(allowed)) : core
    const job = controller()
    let id = ''
    try {
      const result = await runtime.run(agent.name, input.prompt,
        AbortSignal.any([shutdown.signal, job.signal, disconnect]), {
          ...(input.resume && { resumeFrom: input.resume }),
          onQueued: taskId => { id = taskId; jobs.set(id, job); emit({ id }) },
          onDelta: text => emit({ text }),
        })
      emit({ result: { output: result.output, task: publicTask(result.task) } })
    } finally { jobs.delete(id) }
  }
  return {
    check, actions, chat, stop: () => shutdown.abort(),
    async close() { await gateway.disable();await Promise.allSettled([...flows]); vault?.close() },
  }
}

export type Actions = ReturnType<typeof createRuntime>['actions']
export type State = ReturnType<Actions['state']>
export type Report = ReturnType<Actions['flow']>
