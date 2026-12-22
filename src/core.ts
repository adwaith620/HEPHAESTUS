import { projects } from './projects.ts'
import { accountContext } from './config.ts'
import { accounts, bindAccount, inspectAccount } from './profiles.ts'
import { bindAdapter, type Manifest } from './sdk.ts'
import { authorize, authorizeAgent, localOpenCodeModel } from './policy.ts'
import { workspace } from './flow/model.ts'
import { confidential } from './privacy.ts'
import { randomUUID } from 'node:crypto'
import {
  capabilities, Fault, negotiate, parseRegistration, response, safeCode,
  type Adapter, type Capabilities, type Execution, type Selection,
} from './contract.ts'
import { withContext, type MemoryReader } from './brain/search.ts'
import type { Store } from './store.ts'

export type DispatchGate = (name: string) => { handover: boolean, paired?: readonly string[] }

export class Core {
  readonly #gate: DispatchGate | undefined
  readonly #policies = new Map<string,Manifest[]>()
  readonly #store: Store
  readonly #memory: MemoryReader | undefined
  readonly #adapters = new Map<string, Adapter>()

  constructor(store: Store, adapters: Adapter[], memory?: MemoryReader, gate?: DispatchGate) {
    this.#gate = gate
    this.#memory = memory
    this.#store = store
    for (const adapter of adapters) {
      if (this.#adapters.has(adapter.key)) throw new Fault('INVALID_CONFIG')
      this.#policies.set(adapter.key,bindAdapter(adapter).policies)
      this.#adapters.set(adapter.key, adapter)
    }
  }

  #adapter(key: string) {
    const adapter = this.#adapters.get(key)
    if (!adapter) throw new Fault('UNKNOWN_ADAPTER')
    return adapter
  }

  manifests(key: string) {
    this.#adapter(key)
    return structuredClone(this.#policies.get(key)!)
  }

  async discover(key: string, provider: string, signal = new AbortController().signal, model?: string, cwd?: string) {
    const adapter = this.#adapter(key)
    authorize(key, provider, 'single', model)
    try {
      const result = capabilities.safeParse(await adapter.discover(provider, signal, model, cwd))
      if (!result.success) throw new Fault('INVALID_CAPABILITIES')
      if (key === 'opencode') result.data.models = result.data.models.filter(m => localOpenCodeModel(provider,m.id))
      return result.data
    } catch (error) {
      throw new Fault(safeCode(error, 'ADAPTER_FAILED'))
    }
  }

  async inspect(id:string,signal=new AbortController().signal,model?:string) {
    const p=accounts(this.#store).get(id)
    return inspectAccount(this.#store,id,()=>this.discover(p.adapter,p.provider,signal,model),signal)
  }

  async validate(input: unknown, signal = new AbortController().signal) {
    const config = parseRegistration(input)
    if (confidential(JSON.stringify(config))) throw new Fault('PERMISSION_DENIED')
    if (config.tools === 'off' && !['managed','mock'].includes(config.adapter)) throw new Fault('INVALID_CONFIG')
    if(config.account && accountContext.getStore()?.id!==config.account){
      bindAccount(this.#store,config.account,config.adapter,config.provider)
      await this.inspect(config.account,signal,config.model)
      return accountContext.run(bindAccount(this.#store,config.account,config.adapter,config.provider),()=>this.validateBound(config,signal))
    }
    return this.validateBound(config,signal)
  }

  private async validateBound(config:ReturnType<typeof parseRegistration>,signal:AbortSignal) {
    negotiate(config.account ? accounts(this.#store).get(config.account).info! : await this.discover(config.adapter, config.provider, signal, config.model), config)
    signal.throwIfAborted()
    const { auth } = authorize(config.adapter,config.provider,'single',config.model)
    return { ...config, ...(config.adapter === 'codex' && { auth }), ...((config.here || config.account) && { here:true, bound: workspace() }) }
  }

  async register(input: unknown, signal = new AbortController().signal) {
    return this.#store.register({ ...await this.validate(input,signal), id: randomUUID() })
  }

  async edit(id:string, revision:number, input:unknown, signal = new AbortController().signal) {
    const config = parseRegistration(input)
    const current = this.#store.agent(config.name)
    if (current.id !== id || current.account !== config.account || current.adapter !== config.adapter || current.provider !== config.provider ||
        (current.bound && current.bound !== workspace())) throw new Fault('PERMISSION_DENIED')
    return this.#store.revise({ ...await this.validate(input,signal), id },revision)
  }

  retire(name:string,id:string,revision:number) {
    const current = this.#store.agent(name)
    if (current.id !== id || (current.bound && current.bound !== workspace())) throw new Fault('PERMISSION_DENIED')
    this.#store.revise({...current,retired:true},revision)
  }

  async run(name: string, prompt: string, signal = new AbortController().signal,
    options: { onEvent?: NonNullable<Execution['onEvent']>, resumeFrom?: string, onDelta?: (text: string) => void, onQueued?: (id: string) => void,
      flow?: { workflowId: string, step: string, cwd: string, requireSession: boolean, query: string }
    } = {}) {
    if (typeof prompt !== 'string' || !prompt.trim()) throw new Fault('INVALID_PROMPT')
    const agent = Object.freeze(this.#store.agent(name))
    if (agent.here && agent.bound !== workspace()) throw new Fault('PERMISSION_DENIED')
    const project=projects(this.#store)
    const initial=project.active()
    const access=this.#gate?.(name)
    const context=options.resumeFrom||access?.handover===false?'':project.handover(agent,access?.paired)
    const run=()=>this.dispatch(agent,context+prompt,signal,options,initial?.enabled ? initial : undefined)
    const result=await (agent.account
      ? accountContext.run(bindAccount(this.#store,agent.account,agent.adapter,agent.provider),run) : run())
    try{
      if(initial?.enabled) await project.checkpoint(result.task,result.output)
    }
    catch{console.error('Project checkpoint pending. Inspect project status before resuming.')}
    return result
  }

  private async dispatch(agent:import('./contract.ts').Agent,prompt:string,signal:AbortSignal,options:NonNullable<Parameters<Core['run']>[3]>,tracking?:import('./projects.ts').Project) {
    const { id, requested, sessionId: resume } = this.#store.enqueue(agent, options.resumeFrom, options.flow, tracking)
    const cancel = () => ({ task: this.#store.change(id, { state: 'cancelled' }), output: null })
    let reported: Selection | null = null
    let sessionId: string | undefined
    let usage: import('./contract.ts').Response['usage']
    let output: string
    try {
      options.onQueued?.(id)
      if (signal.aborted) return cancel()
      const adapter = this.#adapter(agent.adapter)
      const mode = options.flow ? 'workflow' as const : 'single' as const
      const trackedProject = tracking && projects(this.#store)
      const check = () => {
        this.#gate?.(agent.name)
        if (tracking) {
          const current = trackedProject?.active()
          if (!current || current.revision !== tracking.revision) throw new Fault('PERMISSION_DENIED')
        }
        authorizeAgent(agent, mode)
      }
      check()
      const context = {
        mode,
        agent, signal,
        ...(options.flow && { cwd: options.flow.cwd }),
        ...(resume && { resume }),
      }
      let prepared = false
      const prepare = (info: Capabilities): Execution => {
        signal.throwIfAborted()
        check()
        if (prepared) throw new Fault('INVALID_TRANSITION')
        const parsed = capabilities.safeParse(info)
        if (!parsed.success) throw new Fault('INVALID_CAPABILITIES')
        if ((resume || options.flow?.requireSession) && !parsed.data.sessions) throw new Fault('SESSION_UNAVAILABLE')
        const configured = Object.freeze(negotiate(parsed.data, requested))
        const notes = agent.memory === 'off' || (resume && options.flow) ? [] : this.#memory?.search(agent, options.flow?.query ?? prompt) ?? []
        this.#store.change(id, { state: 'running', configured })
        prepared = true
        return { ...context, taskId: id, configured, prompt: withContext(agent.instructions ? agent.instructions + '\n\n' + prompt : prompt, notes),
          ...(agent.memory !== 'off' && this.#memory && !options.flow && { searchMemory: (query: string) => this.#memory!.search(agent, query) }),
          ...(options.onEvent && { onEvent: options.onEvent }),
          ...(options.onDelta && { onDelta: options.onDelta }) }
      }
      const result = response.safeParse(adapter.executeConnected
        ? await adapter.executeConnected({ ...context, prepare })
        : await adapter.execute(prepare(await adapter.discover(agent.provider, signal, agent.model, options.flow?.cwd))))
      if (signal.aborted) return cancel()
      if (!prepared || !result.success) throw new Fault('INVALID_RESPONSE')
      reported = result.data.reported
      if (reported && (reported.model !== requested.model ||
        (requested.effort !== undefined && reported.effort !== undefined &&
          reported.effort !== requested.effort))) {
        throw new Fault('SELECTION_MISMATCH')
      }
      sessionId = result.data.sessionId
      if ((resume && sessionId !== resume) || (options.flow?.requireSession && !sessionId)) throw new Fault('SESSION_UNAVAILABLE')
      usage = result.data.usage
      output = result.data.output
    } catch (error) {
      if (signal.aborted) return cancel()
      const code = safeCode(error, 'ADAPTER_FAILED')
      if(agent.account && ['QUOTA_EXHAUSTED','AUTH_REQUIRED'].includes(code)){
        const manager=accounts(this.#store)
        const id = agent.account
        manager.db.atomic(() => {
          manager.db.remove('refresh:' + id)
          manager.db.remove('routing:' + id)
          manager.db.remove('inventory:' + id)
          manager.save({...manager.get(id),error:code,info:undefined})
        })
      }
      return {
        task: this.#store.change(id, { state: 'failed', error: code, reported }),
        output: null,
      }
    }
    return { task: this.#store.change(id, { state: 'succeeded', reported, ...(usage && { usage }), ...(sessionId && { sessionId }) }), output }
  }
}
