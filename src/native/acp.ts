import { env } from '../config.ts'
import { fileURLToPath } from 'node:url'
import { version } from '../version.ts'
import { Readable, Writable } from 'node:stream'
import type { NewSessionRequest, SessionConfigOption } from '@agentclientprotocol/sdk'
import { Fault, identifier, sessionId, type Adapter, type Capabilities, type Connected, type Execution, type Selection } from '../contract.ts'
import { withNative, type Launch, type NativeProcess } from './process.ts'

type Options = SessionConfigOption[] | null | undefined

function option(options: Options, category: string) {
  const matches = options?.filter(o => {
    if ((o.category ?? o.id) === category) return true
    return category === 'thought_level' && ['reasoning_effort', 'effort'].includes(o.id)
  }) ?? []
  if (matches.length > 1) throw new Fault('INVALID_CAPABILITIES')
  const field = matches[0]
  if (!field || field.type !== 'select') return
  const values = field.options.flatMap(o => 'group' in o ? o.options.map(v => v.value) : [o.value])
  return { id: field.id, current: field.currentValue, values }
}

function safeMode(mode?: string) {
  return !mode || ['default', 'plan', 'ask', 'manual', 'read-only'].includes(mode)
}

function readSelection(options: Options): Selection {
  const model = option(options, 'model')?.current
  if (!model) throw new Fault('INVALID_CAPABILITIES')
  return { model, effort: option(options, 'thought_level')?.current }
}

const loadClient = () => import('@agentclientprotocol/sdk')

async function session(sdk: Awaited<ReturnType<typeof loadClient>>, proc: NativeProcess, key: string, expected: string | undefined, model?: string, context?: Connected, cwd = process.cwd()) {
  const { ClientApp, ndJsonStream, PROTOCOL_VERSION } = sdk
  let run: Execution | undefined
  let active = false
  let id: string
  let output = ''
  let reported: Selection
  const requirePlan = key === 'opencode' && context?.agent.provider === 'llamacpp'
  const allowedMode = (value?: string) => requirePlan ? value === 'plan' : safeMode(value)
  const app = new ClientApp()
    .onRequest('session/request_permission', () => {
      proc.fail(new Fault('PERMISSION_DENIED'))
      run?.onEvent?.({ type: 'permission_denied', status: 'denied' })
      return { outcome: { outcome: 'cancelled' as const } }
    })
    .onNotification('session/update', ({ params }) => {
      if (!active || params.sessionId !== id || run?.signal.aborted) return
      const update = params.update
      if (update.sessionUpdate === 'agent_message_chunk' && update.content.type === 'text') {
        if (output.length + update.content.text.length > 16 * 1024 * 1024) return proc.fail(new Fault('RESOURCE_LIMIT'))
        output += update.content.text
        try { run?.onDelta?.(update.content.text) }
        catch { proc.fail(new Fault('ADAPTER_FAILED')) }
      } else if (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') {
        try { run?.onEvent?.({ type: update.sessionUpdate, status: update.status ?? undefined }) }
        catch { proc.fail(new Fault('ADAPTER_FAILED')) }
      } else if (update.sessionUpdate === 'current_mode_update') {
        if (!allowedMode(update.currentModeId)) proc.fail(new Fault('PERMISSION_DENIED'))
      } else if (update.sessionUpdate === 'config_option_update') {
        try {
          if (!allowedMode(option(update.configOptions, 'mode')?.current)) proc.fail(new Fault('PERMISSION_DENIED'))
          reported = readSelection(update.configOptions)
          if (reported.model !== model || (run?.configured.effort && reported.effort !== run.configured.effort)) {
            proc.fail(new Fault('SELECTION_MISMATCH'))
          }
        } catch { proc.fail(new Fault('INVALID_CAPABILITIES')) }
      }
    })
  // Node and DOM type the optional BYOB reader differently. ACP consumes the byte stream directly.
  const input = Readable.toWeb(proc.child.stdout) as Parameters<typeof ndJsonStream>[1]
  const stream = ndJsonStream(Writable.toWeb(proc.child.stdin), input)
  const { agent } = app.connect(stream)
  const init = await agent.request('initialize', {
    protocolVersion: PROTOCOL_VERSION, clientCapabilities: {},
    clientInfo: { name: 'talos', version },
  })
  if (init.protocolVersion !== PROTOCOL_VERSION) throw new Fault('PROTOCOL_ERROR')
  if (expected && init.agentInfo?.name !== expected) throw new Fault('INTEGRITY_FAILED')
  const caps = init.agentCapabilities
  const canResume = Boolean(caps?.sessionCapabilities?.resume)
  const sessions = canResume || Boolean(caps?.loadSession)
  const base: NewSessionRequest = { cwd, mcpServers: [] }
  // The peer owns stdio server startup. Never take commands from a registry,
  // model, browser or workspace. No external tools during a team workflow.
  if (key === 'acp' && context?.mode === 'single' && context.agent.tools !== 'off' &&
      env.TALOS_ACP_TEXT_TOOLS === context.agent.name) {
    base.mcpServers.push({name:'talos-text',command:process.execPath,
      args:[fileURLToPath(new URL('./text-mcp.ts',import.meta.url))],env:[]})
  }
  let options: Options
  if (context?.resume) {
    if (!sessions) throw new Fault('SESSION_UNAVAILABLE')
    id = context.resume
    const request = { ...base, sessionId: id }
    const restored = canResume ? await agent.request('session/resume', request)
      : await agent.request('session/load', request)
    options = restored?.configOptions
  } else {
    const created = await agent.request('session/new', base)
    id = sessionId.parse(created.sessionId)
    options = created.configOptions
  }

  async function set(category: string, value: string) {
    const field = option(options, category)
    if (!field?.values.includes(value)) {
      throw new Fault(category === 'model' ? 'UNSUPPORTED_MODEL' : 'UNSUPPORTED_EFFORT')
    }
    if (field.current === value) return
    const response = await agent.request('session/set_config_option', {
      sessionId: id, configId: field.id, value,
    })
    options = response.configOptions
    if (option(options, category)?.current !== value) throw new Fault('SELECTION_MISMATCH')
  }

  // Effort options depend on the active model. Never copy them to other models.
  if (model) await set('model', model)
  const models = option(options, 'model')
  if (!models) throw new Fault('INVALID_CAPABILITIES')
  const efforts = option(options, 'thought_level')?.values.filter(token => identifier.safeParse(token).success) ?? []
  const ids = [...new Set(models.values)].filter(id => identifier.safeParse(id).success)
  if (!ids.length) throw new Fault('INVALID_CAPABILITIES')
  const info: Capabilities = {
    models: ids.map(value => ({ id: value, efforts: value === models.current ? efforts : [] })),
    streaming: true, cancellation: true, sessions,
    acp: { name: identifier.safeParse(init.agentInfo?.name).data, protocol: init.protocolVersion,
      authMethods: (init.authMethods ?? []).map(m => m.id).filter(v => identifier.safeParse(v).success),
      options: (options ?? []).map(o => o.id).filter(v => identifier.safeParse(v).success),
      close: !!caps?.sessionCapabilities?.close, load: !!caps?.loadSession, resume: canResume },
  }
  if (!context) {
    if (caps?.sessionCapabilities?.close) await agent.request('session/close', { sessionId: id })
    return { info }
  }
  run = context.prepare(info)
  const mode = option(options, 'mode')
  // Some clients (including OpenCode) start in a write-capable build mode.
  // Only move to an explicitly advertised plan mode. Never auto-approve.
  const preferred = requirePlan ? 'plan' : key === 'acp' && env.TALOS_ACP_CUSTOM_MODE
  if (preferred) {
    if (!safeMode(preferred) || !mode?.values.includes(preferred)) throw new Fault('PERMISSION_DENIED')
    await set('mode', preferred)
  } else if ((key === 'acp' || key === 'opencode') && mode?.current === 'build' && mode.values.includes('plan')) await set('mode', 'plan')
  if (run.configured.effort) await set('thought_level', run.configured.effort)
  reported = readSelection(options)
  if (reported.model !== model || (run.configured.effort && reported.effort !== run.configured.effort)) {
    throw new Fault('SELECTION_MISMATCH')
  }
  const currentMode = option(options, 'mode')?.current
  if (!allowedMode(currentMode)) {
    throw new Fault('PERMISSION_DENIED')
  }
  proc.ready(() => agent.notify('session/cancel', { sessionId: id }))
  active = true
  const completed = await agent.request('session/prompt', {
    sessionId: id, prompt: [{ type: 'text', text: run.prompt }],
  })
  active = false
  if (completed.stopReason !== 'end_turn') throw new Fault('INCOMPLETE_TURN')
  if (!sessions && caps?.sessionCapabilities?.close) await agent.request('session/close', { sessionId: id })
  return { info, response: { output, ...(sessions && { sessionId: id }), reported } }
}

export function acpAdapter(key: string, command: (provider: string) => Launch): Adapter {
  async function executeConnected(context: Connected) {
    const launch = command(context.agent.provider)
    const sdk = await loadClient()
    return withNative(launch, context.signal, async proc => {
      const { response } = await session(sdk, proc, key, launch.identity, context.agent.model, context, context.cwd)
      if (!response) throw new Fault('INVALID_RESPONSE')
      return response
    }, context.cwd)
  }
  return {
    key,
    executeConnected,
    async discover(provider, signal, model, cwd) {
      const launch = command(provider)
      const sdk = await loadClient()
      return withNative(launch, signal, async proc => (await session(sdk, proc, key, launch.identity, model, undefined, cwd)).info, cwd)
    },
    execute: run => executeConnected({ ...run, prepare: () => run }),
  }
}
