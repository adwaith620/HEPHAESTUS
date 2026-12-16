import { randomUUID } from 'node:crypto'
import {
  capabilities, Fault, negotiate, parseRegistration, response, safeCode,
  type Adapter, type Capabilities, type Execution, type Selection,
} from './contract.ts'
import { withContext, type MemoryReader } from './brain/search.ts'
import type { Store } from './store.ts'

export class Core {
  readonly #store: Store
  readonly #memory: MemoryReader | undefined
  readonly #adapters = new Map<string, Adapter>()

  constructor(store: Store, adapters: Adapter[], memory?: MemoryReader) {
    this.#memory = memory
    this.#store = store
    for (const adapter of adapters) {
      if (this.#adapters.has(adapter.key)) throw new Fault('INVALID_CONFIG')
      this.#adapters.set(adapter.key, adapter)
    }
  }

  #adapter(key: string) {
    const adapter = this.#adapters.get(key)
    if (!adapter) throw new Fault('UNKNOWN_ADAPTER')
    return adapter
  }

  async discover(key: string, provider: string, signal = new AbortController().signal, model?: string, cwd?: string) {
    const adapter = this.#adapter(key)
    try {
      const result = capabilities.safeParse(await adapter.discover(provider, signal, model, cwd))
      if (!result.success) throw new Fault('INVALID_CAPABILITIES')
      return result.data
    } catch (error) {
      throw new Fault(safeCode(error, 'ADAPTER_FAILED'))
    }
  }

  async register(input: unknown, signal = new AbortController().signal) {
    const config = parseRegistration(input)
    negotiate(await this.discover(config.adapter, config.provider, signal, config.model), config)
    signal.throwIfAborted()
    return this.#store.register({ ...config, id: randomUUID() })
  }

  async run(name: string, prompt: string, signal = new AbortController().signal,
    options: { resumeFrom?: string, onDelta?: (text: string) => void, onQueued?: (id: string) => void,
      flow?: { workflowId: string, step: string, cwd: string, requireSession: boolean, query: string }
    } = {}) {
    if (typeof prompt !== 'string' || !prompt.trim()) throw new Fault('INVALID_PROMPT')
    const agent = Object.freeze(this.#store.agent(name))
    const { id, requested, sessionId: resume } = this.#store.enqueue(agent, options.resumeFrom, options.flow)
    const cancel = () => ({ task: this.#store.change(id, { state: 'cancelled' }), output: null })
    let reported: Selection | null = null
    let sessionId: string | undefined
    let output: string
    try {
      options.onQueued?.(id)
      if (signal.aborted) return cancel()
      const adapter = this.#adapter(agent.adapter)
      const context = {
        agent, signal,
        ...(options.flow && { cwd: options.flow.cwd }),
        ...(resume && { resume }),
      }
      let prepared = false
      const prepare = (info: Capabilities): Execution => {
        signal.throwIfAborted()
        if (prepared) throw new Fault('INVALID_TRANSITION')
        const parsed = capabilities.safeParse(info)
        if (!parsed.success) throw new Fault('INVALID_CAPABILITIES')
        if ((resume || options.flow?.requireSession) && !parsed.data.sessions) throw new Fault('SESSION_UNAVAILABLE')
        const configured = Object.freeze(negotiate(parsed.data, requested))
        const notes = resume && options.flow ? [] : this.#memory?.search(agent, options.flow?.query ?? prompt) ?? []
        this.#store.change(id, { state: 'running', configured })
        prepared = true
        return { ...context, taskId: id, configured, prompt: withContext(prompt, notes),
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
      output = result.data.output
    } catch (error) {
      if (signal.aborted) return cancel()
      const code = safeCode(error, 'ADAPTER_FAILED')
      return {
        task: this.#store.change(id, { state: 'failed', error: code, reported }),
        output: null,
      }
    }
    return { task: this.#store.change(id, { state: 'succeeded', reported, ...(sessionId && { sessionId }) }), output }
  }
}
