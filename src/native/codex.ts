import { capability, type Capability } from '../inventory.ts'
import { accountContext } from '../config.ts'
import { digest } from '../brain/model.ts'
import { authorize } from '../policy.ts'
import { version } from '../version.ts'
import { createInterface } from 'node:readline'
import { z } from 'zod'
import { Fault, sessionId, type Adapter, type Capabilities, type Execution } from '../contract.ts'
import { nativeError, resolveNative, withNative, type Launch, type NativeProcess } from './process.ts'

const frame = z.object({
  id: z.union([z.number(), z.string()]).optional(), method: z.string().optional(),
  result: z.unknown().optional(), error: z.unknown().optional(), params: z.record(z.string(), z.unknown()).optional(),
})

// App-server uses JSON-RPC over stdio without the jsonrpc field. Requests are
// sequential on this dedicated connection, notifications can arrive at any time.
async function connect(proc: NativeProcess) {
  const { child, fail } = proc
  let next = 0
  let pending: ReturnType<typeof Promise.withResolvers<unknown>> | undefined
  const send = (data: object) => child.stdin.write(JSON.stringify(data) + '\n')
  const rpc = {
    notify(_method: string, _params: Record<string, unknown>) {},
    async call(method: string, params: object) {
      if (pending) throw new Fault('PROTOCOL_ERROR')
      pending = Promise.withResolvers<unknown>()
      send({ id: ++next, method, params })
      return pending.promise
    },
  }
  createInterface({ input: child.stdout }).on('line', line => {
    try {
      const msg = frame.parse(JSON.parse(line))
      if (msg.method && msg.id !== undefined) {
        // No unattended elevation. Unknown server-side tools are never dispatched.
        if (/requestApproval$/.test(msg.method)) send({ id: msg.id, result: { decision: 'decline' } })
        else send({ id: msg.id, error: { code: -32601, message: 'Unsupported request' } })
        fail(new Fault('PERMISSION_DENIED'))
      } else if (msg.method) {
        rpc.notify(msg.method, msg.params ?? {})
      } else if (pending && msg.id === next) {
        if (msg.error) pending.reject(nativeError(msg.error))
        else pending.resolve(msg.result)
        pending = undefined
      } else throw new Fault('PROTOCOL_ERROR')
    } catch (error) {
      fail(error instanceof Fault ? error : new Fault('PROTOCOL_ERROR'))
    }
  })
  await rpc.call('initialize', { clientInfo: { name: 'talos', title: 'TALOS', version } })
  send({ method: 'initialized', params: {} })
  return rpc
}

const pageSchema = z.object({
  data: z.array(z.object({
    model: z.string(), supportedReasoningEfforts: z.array(z.object({ reasoningEffort: z.string() })),
  })),
  nextCursor: z.string().nullish(),
})

async function list(proc: NativeProcess): Promise<Capabilities> {
  const rpc = await connect(proc)
  const models: Capabilities['models'] = []
  const seen = new Set<string>()
  let cursor: string | undefined
  do {
    const page = pageSchema.parse(await rpc.call('model/list', { cursor }))
    for (const model of page.data) {
      models.push({ id: model.model, efforts: model.supportedReasoningEfforts.map(e => e.reasoningEffort) })
    }
    cursor = page.nextCursor ?? undefined
    if (cursor && seen.has(cursor)) throw new Fault('PROTOCOL_ERROR')
    if (cursor) seen.add(cursor)
  } while (cursor)
  return { models, sessions: true, streaming: true, cancellation: true }
}

const threadSchema = z.object({
  thread: z.object({ id: sessionId }), model: z.string(), reasoningEffort: z.string().nullish(),
  modelProvider: z.string(),
  sandbox: z.object({ type: z.literal('readOnly') }),
})
const turnSchema = z.object({ id: z.string(), status: z.string(), error: z.unknown().optional() })

async function identity(rpc:Awaited<ReturnType<typeof connect>>,auth:string) {
  const result=z.object({account:z.object({type:z.string(),email:z.string().nullish(),planType:z.string().nullish()}).nullable()})
    .safeParse(await rpc.call('account/read',{refreshToken:false}))
  const a=result.data?.account
  if(!a || a.type!==auth) throw new Fault('AUTH_REQUIRED')
  if(!accountContext.getStore()) return {}
  if(!a.email) throw new Fault('AUTH_REQUIRED')
  const identity=digest(a.email.trim().toLowerCase())
  const expected=accountContext.getStore()?.identity
  if(expected && expected!==identity) throw new Fault('AUTH_REQUIRED')
  return {identity,plan:a.planType??undefined}
}

export function accountInfo(signal:AbortSignal,auth:string) {
  return withNative({file:resolveNative('codex'),args:['app-server']},signal,async proc=>{
    const rpc=await connect(proc)
    const user=await identity(rpc,auth)
    const rates=await rpc.call('account/rateLimits/read',{}).catch(()=>null)
    const primary=z.object({rateLimits:z.object({primary:z.object({resetsAt:z.int().nonnegative().nullish()}).nullable()})}).safeParse(rates)
    const items:Capability[]=[]
    const unavailable:string[]=[]
    // Select harmless labels only, never store paths, descriptions or credentials.
    for(const method of ['skills/list','app/list'] as const){
      try {
        const params=method==='skills/list'?{cwds:[process.cwd()],forceReload:true}:{limit:100}
        const result=z.object({data:z.array(z.unknown()),nextCursor:z.string().nullish()}).parse(await rpc.call(method,params))
        const rows=method==='skills/list'?result.data.flatMap(d=>z.object({skills:z.array(z.unknown())}).parse(d).skills):result.data
        for(const row of rows.slice(0,200)){
          const value=z.object({name:z.string(),enabled:z.boolean().optional(),isEnabled:z.boolean().optional(),isAccessible:z.boolean().optional()}).safeParse(row).data
          if(!value)continue
          const item=capability.safeParse({name:value.name,source:method,available:method==='app/list'?
            !!(value.isEnabled&&value.isAccessible):value.enabled===true})
          if(item.success)items.push(item.data)
        }
        if(result.nextCursor||rows.length>200)unavailable.push(method+' partial')
      }catch{unavailable.push(method)}
    }
    return {...user,items,unavailable,reset:primary.data?.rateLimits.primary?.resetsAt??undefined}
  })
}

async function execute(proc: NativeProcess, request: Execution, expectedAuth?: string) {
  const rpc = await connect(proc)
  if (expectedAuth) {
    const user=await identity(rpc,expectedAuth)
    if(accountContext.getStore() && (!user.identity || !accountContext.getStore()?.identity)) throw new Fault('AUTH_REQUIRED')
  }
  const { resume, configured: { model, effort }, prompt, signal } = request
  const started = threadSchema.parse(await rpc.call(resume ? 'thread/resume' : 'thread/start', {
    threadId: resume, cwd: request.cwd ?? process.cwd(), model, sandbox: 'read-only', approvalPolicy: 'on-request',
    config: effort ? { model_reasoning_effort: effort } : {},
  }))
  if (started.modelProvider !== request.agent.provider) throw new Fault('UNSUPPORTED_PROVIDER')
  const threadId = started.thread.id
  if (resume && resume !== threadId) throw new Fault('SESSION_UNAVAILABLE')
  if (started.model !== model || (effort && effort !== started.reasoningEffort)) {
    throw new Fault('SELECTION_MISMATCH')
  }
  const reported = { model: started.model, effort: started.reasoningEffort ?? undefined }
  const done = Promise.withResolvers<string>()
  let turnId: string | undefined
  let streamed = ''
  let final = ''
  // Handle notifications even when a full turn is buffered with the start response.
  const early: Array<[string, Record<string, unknown>]> = []
  rpc.notify = (method, p) => {
    if (p.threadId !== threadId || signal.aborted) return
    if (!turnId) { early.push([method, p]); return }
    if (method === 'turn/completed') {
      const turn = turnSchema.parse(p.turn)
      if (turn.id !== turnId) return
      if (turn.error) throw nativeError(turn.error)
      if (turn.status !== 'completed') throw new Fault('INCOMPLETE_TURN')
      done.resolve(final || streamed)
      return
    }
    if (p.turnId !== turnId) return
    if (method === 'model/rerouted') throw new Fault('SELECTION_MISMATCH')
    if (method === 'item/agentMessage/delta') {
      const delta = z.string().parse(p.delta)
      streamed += delta
      request.onDelta?.(delta)
    }
    if (method === 'item/completed') {
      const item = z.object({ type: z.string(), text: z.string().optional() }).parse(p.item)
      if (item.type === 'agentMessage' && item.text) final = item.text
    }
  }
  signal.throwIfAborted()
  const start = z.object({ turn: turnSchema }).parse(await rpc.call('turn/start', {
    threadId, model, effort, input: [{ type: 'text', text: prompt, text_elements: [] }],
  }))
  turnId = start.turn.id
  proc.ready(() => { void rpc.call('turn/interrupt', { threadId, turnId }).catch(() => {}) })
  for (const [method, params] of early) rpc.notify(method, params)
  if (start.turn.error) throw nativeError(start.turn.error)
  const output = await done.promise
  return { output, reported, sessionId: threadId }
}

export function codex(launch?: Launch): Adapter {
  const command = () => launch ?? { file: resolveNative('codex'), args: ['app-server'] }
  return {
    key: 'codex',
    async discover(provider, signal, _model, cwd) {
      if (provider !== 'openai') throw new Fault('UNSUPPORTED_PROVIDER')
      return withNative(command(), signal, list, cwd)
    },
    execute: request => withNative(command(), request.signal, proc => execute(proc, request,
      launch ? undefined : authorize('codex', request.agent.provider, request.mode).auth), request.cwd),
  }
}
