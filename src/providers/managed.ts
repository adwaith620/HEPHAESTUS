import { env } from '../config.ts'
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { Fault, identifier, type Adapter, type Execution } from '../contract.ts'
import { bounded } from '../registry.ts'
import { confidential, protectReply } from '../privacy.ts'
import { authorize } from '../policy.ts'
import { wordCount } from './text-tools.ts'
import { endpoints, routedModel } from './endpoints.ts'
import { events, request } from './openai-compatible.ts'

const settings = z.strictObject({
  display: z.string().trim().min(1).max(60).optional(),
  protocol: z.literal('chat-completions').default('chat-completions'),
  url: z.string().optional(),
  discovery: z.enum(['configured', 'models']).default('configured'),
  models: z.record(identifier, z.array(identifier).max(32)).refine((m) => Object.keys(m).length > 0),
  streaming: z.boolean().default(false),
  json: z.boolean().default(false),
  tools: z
    .array(z.enum(['word_count', 'memory_search']))
    .max(2)
    .default([]),
  modalities: z.tuple([z.literal('text')]).default(['text']),
  contextBytes: z
    .int()
    .min(512)
    .max(8 * 1024 * 1024)
    .default(262144),
  timeoutMs: z.int().min(100).max(900000).default(120000),
  requestsPerMinute: z.int().min(1).max(600).default(30),
  retries: z.literal(0).default(0),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.int().positive().optional(),
})

export function profile(provider: string) {
  if (!['ollama', 'lmstudio', 'openai', 'custom', 'private', 'llamacpp'].includes(provider))
    throw new Fault('UNSUPPORTED_PROVIDER')
  const prefix = 'TALOS_MANAGED_' + provider.toUpperCase()
  const raw = env[prefix]
  if (!raw) throw new Fault('PROVIDER_UNCONFIGURED')
  const parsed = settings.safeParse(
    (() => {
      try {
        return JSON.parse(raw)
      } catch {
        return null
      }
    })(),
  )
  if (!parsed.success || confidential(raw)) throw new Fault('INVALID_CONFIG')
  const cfg = parsed.data
  if (cfg.display && /[\p{Cc}\p{Cf}]/u.test(cfg.display)) throw new Fault('INVALID_CONFIG')
  const url = cfg.url ?? endpoints[provider]
  if (!url || (endpoints[provider] && url !== endpoints[provider])) throw new Fault('INVALID_ENDPOINT')
  if (provider === 'custom' || provider === 'llamacpp') {
    const port = Number(/^http:\/\/127\.0\.0\.1:(\d{4,5})\/v1$/.exec(url)?.[1])
    if (
      !Number.isInteger(port) ||
      port < 32768 ||
      port > 65535 ||
      url === process.env.ANTHROPIC_BASE_URL?.replace(/\/$/, '') + '/v1'
    )
      throw new Fault('INVALID_ENDPOINT')
  }
  if (
    (provider === 'private' || provider === 'custom' || provider === 'llamacpp') &&
    url === env.TALOS_API_FREELLM_URL?.replace(/\/$/, '')
  )
    throw new Fault('INVALID_ENDPOINT')
  if (provider === 'private') {
    const host = env.TALOS_MANAGED_PRIVATE_HOST ?? ''
    if (
      !/^inference\.[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(host) ||
      /freellm|localhost|\.internal$|\.local$/.test(host) ||
      url !== 'https://' + host + '/v1'
    )
      throw new Fault('INVALID_ENDPOINT')
  }
  const remote = provider === 'openai' || provider === 'private'
  const key = env[prefix + '_KEY']
  if (remote && (!key || /\s/.test(key) || key.length > 4096)) throw new Fault('AUTH_REQUIRED')
  if (key && raw.includes(key)) throw new Fault('INVALID_CONFIG')
  if (!remote && key) throw new Fault('INVALID_CONFIG')
  if ((cfg.streaming && cfg.tools.length) || Object.keys(cfg.models).some((m) => routedModel.test(m))) {
    throw new Fault('INVALID_CONFIG')
  }
  return { cfg, endpoint: { url, ...(key && { key }) } }
}

const call = z.object({
  id: identifier,
  type: z.literal('function'),
  function: z.object({ name: z.enum(['word_count', 'memory_search']), arguments: z.string().max(8192) }),
})
const message = z.object({ content: z.string().nullish(), tool_calls: z.array(call).length(1).optional() })
const frame = z.object({
  model: identifier.optional(),
  reasoning_effort: identifier.nullish(),
  error: z.unknown().optional(),
  usage: z.object({ prompt_tokens: z.int().nonnegative(), completion_tokens: z.int().nonnegative() }).nullish(),
  choices: z
    .array(
      z.object({
        index: z.literal(0).optional(),
        message: message.optional(),
        delta: message.optional(),
        finish_reason: z.string().nullish(),
      }),
    )
    .max(1),
})
type History = { owner: string; profile: string; messages: unknown[]; expires: number }
const parse = (raw: string): unknown => {
  try {
    return JSON.parse(raw)
  } catch {
    throw new Fault('INVALID_RESPONSE')
  }
}

export function managed(): Adapter {
  const sessions = new Map<string, History>()
  const recent = new Map<string, number[]>()
  function connect(provider: string, signal: AbortSignal, payload?: object) {
    const { cfg, endpoint } = profile(provider)
    const times = (recent.get(provider) ?? []).filter((t) => Date.now() - t < 60000)
    if (times.length >= cfg.requestsPerMinute) throw new Fault('QUOTA_EXHAUSTED')
    times.push(Date.now())
    recent.set(provider, times)
    return request(
      endpoint,
      payload ? '/chat/completions' : '/models',
      AbortSignal.any([signal, AbortSignal.timeout(cfg.timeoutMs)]),
      payload,
    )
  }
  async function execute(run: Execution) {
    const provider = run.agent.provider
    const { model, effort } = run.configured
    authorize('managed', provider, run.mode, model)
    const { cfg, endpoint } = profile(provider)
    const binding = JSON.stringify([run.agent.account, endpoint.url,
      endpoint.key && createHash('sha256').update(endpoint.key).digest('hex'), cfg, model, effort])
    if (!Object.hasOwn(cfg.models, model) || (effort && !cfg.models[model]?.includes(effort)))
      throw new Fault('INVALID_CONFIG')
    for (const [id, value] of sessions) if (value.expires <= Date.now()) sessions.delete(id)
    const prior = run.resume && sessions.get(run.resume)
    if (run.resume && (!prior || prior.owner !== run.agent.id || prior.profile !== binding))
      throw new Fault('SESSION_UNAVAILABLE')
    const messages: unknown[] = [...(prior ? prior.messages : []), { role: 'user', content: run.prompt }]
    const tools =
      run.agent.tools === 'off' ? [] : cfg.tools.filter((n) => n === 'word_count' || !!run.searchMemory)
    let input = 0,
      output = 0,
      counted = true
    for (let round = 0; round < 4; round++) {
      run.signal.throwIfAborted()
      const payload = {
        model,
        messages,
        stream: cfg.streaming,
        ...(effort && { reasoning_effort: effort }),
        ...(cfg.json && { response_format: { type: 'json_object' } }),
        ...(cfg.temperature !== undefined && { temperature: cfg.temperature }),
        ...(cfg.maxTokens && { max_tokens: cfg.maxTokens }),
        ...(tools.length && {
          tools: tools.map((name) => ({
            type: 'function',
            function: {
              name,
              parameters: {
                type: 'object',
                properties: { text: { type: 'string' } },
                required: ['text'],
                additionalProperties: false,
              },
            },
          })),
        }),
      }
      if (Buffer.byteLength(JSON.stringify(payload)) > cfg.contextBytes) throw new Fault('RESOURCE_LIMIT')
      const res = await connect(provider, run.signal, payload)
      const guard = protectReply(endpoint.key, run.onDelta)
      let text = '',
        end = '',
        matched = false,
        emitted = 0
      let tool: z.infer<typeof call> | undefined
      let usage: z.infer<typeof frame>['usage']
      let reportedEffort: string | undefined
      function accept(value: unknown) {
        const parsed = frame.safeParse(value)
        if (!parsed.success) throw new Fault('INVALID_RESPONSE')
        const data = parsed.data
        if (data.error) throw new Fault('PROVIDER_ERROR')
        if (data.model && data.model !== model) throw new Fault('SELECTION_MISMATCH')
        if (data.model) matched = true
        if (data.reasoning_effort) {
          if (
            (effort && data.reasoning_effort !== effort) ||
            (reportedEffort && data.reasoning_effort !== reportedEffort)
          )
            throw new Fault('SELECTION_MISMATCH')
          reportedEffort = data.reasoning_effort
        }
        if (data.usage) usage = data.usage
        const choice = data.choices[0]
        if (!choice) return
        if (end || (choice.delta && choice.message)) throw new Fault('INVALID_RESPONSE')
        const msg = choice.delta ?? choice.message
        if (msg?.tool_calls) {
          if (cfg.streaming || !tools.length) throw new Fault('PERMISSION_DENIED')
          tool = msg.tool_calls[0]
        }
        text += msg?.content ?? ''
        if (cfg.streaming && matched && text.length > emitted) {
          guard.write(text.slice(emitted))
          emitted = text.length
        }
        end = choice.finish_reason ?? ''
      }
      if (cfg.streaming) {
        if (!res.body || !res.headers.get('content-type')?.includes('text/event-stream'))
          throw new Fault('INVALID_RESPONSE')
        for await (const event of events(res.body)) {
          if (event.trim() === '[DONE]') break
          accept(parse(event))
        }
      } else accept(parse(await bounded(res.body, 8 * 1024 * 1024)))
      if (!matched) throw new Fault('INVALID_RESPONSE')
      if (usage) {
        input += usage.prompt_tokens
        output += usage.completion_tokens
      } else counted = false
      guard.check([text, tool])
      if (tool) {
        const name = tool.function.name
        if (!tools.includes(name) || end !== 'tool_calls') throw new Fault('PERMISSION_DENIED')
        const args = z
          .strictObject({ text: z.string().min(1).max(4096) })
          .safeParse(parse(tool.function.arguments))
        if (!args.success) throw new Fault('INVALID_RESPONSE')
        run.onEvent?.({ type: 'tool_call', status: 'in_progress' })
        const result = name === 'word_count' ? wordCount(args.data.text) : run.searchMemory!(args.data.text)
        messages.push(
          { role: 'assistant', content: null, tool_calls: [tool] },
          { role: 'tool', tool_call_id: tool.id, content: JSON.stringify(result) },
        )
        run.onEvent?.({ type: 'tool_call_update', status: 'completed' })
        continue
      }
      if (end !== 'stop' || !text.trim()) throw new Fault('INCOMPLETE_TURN')
      if (cfg.json && !z.record(z.string(), z.unknown()).safeParse(parse(text)).success)
        throw new Fault('INVALID_RESPONSE')
      guard.finish()
      messages.push({ role: 'assistant', content: text })
      if (Buffer.byteLength(JSON.stringify(messages)) > cfg.contextBytes) throw new Fault('RESOURCE_LIMIT')
      run.signal.throwIfAborted()
      const sessionId = run.resume ?? randomUUID()
      if (sessions.size >= 64 && !prior) sessions.delete(sessions.keys().next().value!)
      sessions.set(sessionId, { owner: run.agent.id, profile: binding, messages, expires: Date.now() + 1800000 })
      return {
        sessionId,
        output: text,
        reported: { model, ...(reportedEffort && { effort: reportedEffort }) },
        ...(counted && { usage: { input, output } }),
      }
    }
    throw new Fault('RESOURCE_LIMIT')
  }
  return {
    key: 'managed',
    execute,
    async discover(provider, signal) {
      authorize('managed', provider)
      const { cfg } = profile(provider)
      let models = Object.entries(cfg.models).map(([id, efforts]) => ({ id, efforts }))
      if (cfg.discovery === 'models') {
        const result = await connect(provider, signal)
        const list = z
          .object({ data: z.array(z.object({ id: z.string() })) })
          .safeParse(parse(await bounded(result.body, 4 * 1024 * 1024)))
        if (!list.success) throw new Fault('INVALID_CAPABILITIES')
        const ids = new Set(list.data.data.map((row) => row.id))
        models = models.filter((item) => ids.has(item.id))
      }
      return { models, streaming: cfg.streaming, cancellation: true, sessions: true }
    },
  }
}
