import { env } from '../config.ts'
import { protectReply } from '../privacy.ts'
import { bounded } from '../registry.ts'
import { routedModel } from './endpoints.ts'
import { z } from 'zod'
import { Fault, identifier, type Adapter, type Capabilities, type Execution } from '../contract.ts'

type Endpoint = { url: string, key?: string, efforts?: Map<string, string[]> }

export function endpoint(raw: string | undefined, key?: string): Endpoint {
  if (!raw) throw new Fault('PROVIDER_UNCONFIGURED')
  let url: URL
  try { url = new URL(raw) } catch { throw new Fault('INVALID_ENDPOINT') }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.username || url.password || url.search || url.hash ||
      !(url.protocol === 'https:' || (local && url.protocol === 'http:'))) throw new Fault('INVALID_ENDPOINT')
  return { url: url.href.replace(/\/+$/, ''), ...(key && { key }) }
}

function profileName(provider: string) {
  if (!/^[a-z][a-z0-9_]{0,47}$/.test(provider)) throw new Fault('UNSUPPORTED_PROVIDER')
  return 'TALOS_API_' + provider.toUpperCase()
}

export function effortMap(raw?: string) {
  if (!raw) return new Map<string, string[]>()
  try {
    return new Map(Object.entries(z.record(identifier, z.array(identifier)).parse(JSON.parse(raw))))
  } catch { throw new Fault('INVALID_CONFIG') }
}

function profile(provider: string): Endpoint {
  const prefix = profileName(provider)
  return {
    ...endpoint(env[prefix + '_URL'], env[prefix + '_KEY']),
    efforts: effortMap(env[prefix + '_EFFORTS']),
  }
}

export async function request(config: Endpoint, path: string, signal: AbortSignal, payload?: object) {
  if (config.key && (config.key.length > 4096 || /\s/.test(config.key))) throw new Fault('INVALID_CONFIG')
  if (payload && Buffer.byteLength(JSON.stringify(payload)) > 32 * 1024 * 1024) throw new Fault('RESOURCE_LIMIT')
  let result: Response
  try {
    result = await fetch(config.url + path, {
      method: payload ? 'POST' : 'GET', redirect: 'error', signal,
      headers: {
        ...(config.key && { authorization: 'Bearer ' + config.key }),
        ...(payload && { 'content-type': 'application/json' }),
      },
      ...(payload && { body: JSON.stringify(payload) }),
    })
  } catch { throw new Fault(signal.aborted ? 'DEADLINE' : 'ENDPOINT_UNAVAILABLE') }
  if (result.ok) return result
  await result.body?.cancel().catch(() => {})
  if (result.status === 401) throw new Fault('AUTH_REQUIRED')
  if (result.status === 403) throw new Fault('PERMISSION_DENIED')
  if (result.status === 429) throw new Fault('QUOTA_EXHAUSTED')
  throw new Fault('PROVIDER_ERROR')
}

const catalog = z.object({ data: z.array(z.object({
  id: z.string(), available: z.boolean().optional(), execution_status: z.string().optional(),
})) })

// FreeLLMAPI advertises routing selectors alongside model IDs. A Claude-family
// selector in that catalog does not establish an Anthropic inference backend.
export function pinned(id: string) {
  return !/^(?:auto(?:[:/]|$)|fusion(?:[:/]|$)|claude-|gemini-flash(?:-lite)?$)/i.test(id)
}

export async function listModels(config: Endpoint, signal: AbortSignal, free: boolean, selected?: string) {
  const res = await request(config, '/models', AbortSignal.any([signal, AbortSignal.timeout(20000)]))
  const parsed = catalog.safeParse(await bounded(res.body, 4 * 1024 * 1024).then(raw => {
    try { return JSON.parse(raw) } catch { return null }
  }))
  if (!parsed.success) throw new Fault('INVALID_CAPABILITIES')
  protectReply(config.key).check(parsed.data)
  const models = new Map<string, string[]>()
  for (const entry of parsed.data.data) {
    if (free && selected === entry.id && entry.execution_status === 'exhausted') {
      throw new Fault('QUOTA_EXHAUSTED')
    }
    if ((!free && routedModel.test(entry.id)) || !identifier.safeParse(entry.id).success || entry.available === false) continue
    if (free && (!pinned(entry.id) || (entry.execution_status && entry.execution_status !== 'ready'))) continue
    models.set(entry.id, config.efforts?.get(entry.id) ?? [])
  }
  return Array.from(models, ([id, efforts]) => ({ id, efforts }))
}

const part = z.object({
  model: identifier.optional(), reasoning_effort: identifier.nullish(), error: z.unknown().optional(),
  choices: z.array(z.object({
    index: z.number().optional(), finish_reason: z.string().nullish(),
    delta: z.object({ content: z.string().nullish(), tool_calls: z.unknown().optional() }).optional(),
    message: z.object({ content: z.string().nullish(), tool_calls: z.unknown().optional() }).optional(),
  })).optional(),
})

// Parse SSE by event boundaries, including CRLF, fragmented UTF-8 and comments.
export async function* events(body: NonNullable<Response['body']>) {
  let pending = ''
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let total = 0
  for await (const bytes of body) {
    if ((total += bytes.length) > 32 * 1024 * 1024) throw new Fault('RESOURCE_LIMIT')
    pending += decoder.decode(bytes, { stream: true })
    let split: RegExpExecArray | null
    while ((split = /\r?\n\r?\n/.exec(pending))) {
      const event = pending.slice(0, split.index)
      pending = pending.slice(split.index + split[0].length)
      const data = event.split(/\r?\n/).filter(line => line.startsWith('data:'))
        .map(line => line.slice(5).trimStart()).join('\n')
      if (data) yield data
    }
  }
  pending += decoder.decode()
  if (pending.trim()) throw new Fault('INCOMPLETE_TURN')
}

async function complete(run: Execution) {
  if (run.resume) throw new Fault('SESSION_UNAVAILABLE')
  const config = profile(run.agent.provider)
  const guard = protectReply(config.key, run.onDelta)
  const { model, effort } = run.configured
  if (run.agent.provider === 'freellm' && !pinned(model)) throw new Fault('UNSUPPORTED_MODEL')
  if (effort && !config.efforts?.get(model)?.includes(effort)) throw new Fault('UNSUPPORTED_EFFORT')
  const res = await request(config, '/chat/completions', run.signal, {
    model, messages: [{ role: 'user', content: run.prompt }], stream: true,
    ...(effort && { reasoning_effort: effort }),
  })
  if (!res.body) throw new Fault('INCOMPLETE_TURN')
  let reported: string | undefined
  let reportedEffort: string | undefined
  let output = ''
  let emitted = 0
  const requireModel = run.agent.provider === 'freellm'
  let finished = false
  function accept(raw: unknown) {
    const parsed = part.safeParse(raw)
    if (!parsed.success) throw new Fault('INVALID_RESPONSE')
    const chunk = parsed.data
    if (chunk.error) throw new Fault('PROVIDER_ERROR')
    if (chunk.reasoning_effort) {
      if (reportedEffort && reportedEffort !== chunk.reasoning_effort) throw new Fault('SELECTION_MISMATCH')
      reportedEffort = chunk.reasoning_effort
      if (effort && effort !== reportedEffort) throw new Fault('SELECTION_MISMATCH')
    }
    if (chunk.model) {
      if (model !== chunk.model) throw new Fault('SELECTION_MISMATCH')
      reported = chunk.model
    }
    for (const choice of chunk.choices ?? []) {
      if ((choice.index ?? 0) !== 0 || finished) throw new Fault('INVALID_RESPONSE')
      const message = choice.delta ?? choice.message
      if (message?.tool_calls) throw new Fault('PERMISSION_DENIED')
      if (message?.content) {
        output += message.content
      }
      if (choice.finish_reason) {
        if (choice.finish_reason !== 'stop') throw new Fault('INCOMPLETE_TURN')
        finished = true
      }
    }
    // A pinned gateway can announce its model after the first text frame.
    if ((!requireModel || reported) && output.length > emitted) {
      guard.write(output.slice(emitted))
      emitted = output.length
    }
  }
  try {
    if (res.headers.get('content-type')?.includes('text/event-stream')) {
      for await (const data of events(res.body)) {
        if (data.trim() === '[DONE]') break
        accept(JSON.parse(data))
      }
    } else accept(JSON.parse(await bounded(res.body, 8 * 1024 * 1024)))
  } catch (error) {
    if (error instanceof Fault) throw error
    throw new Fault('INVALID_RESPONSE')
  }
  if (!finished || !output) throw new Fault('INCOMPLETE_TURN')
  if (requireModel && !reported) throw new Fault('INVALID_RESPONSE')
  guard.check(output)
  guard.finish()
  return { output, reported: reported ? { model: reported, ...(reportedEffort && { effort: reportedEffort }) } : null }
}

export function compatible(): Adapter {
  return {
    key: 'openai-compatible',
    async discover(provider, signal, selected): Promise<Capabilities> {
      const models = await listModels(profile(provider), signal, provider === 'freellm', selected)
      return { models, streaming: true, cancellation: true, sessions: false }
    },
    execute: complete,
  }
}
