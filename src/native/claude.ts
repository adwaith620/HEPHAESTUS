import { env } from '../config.ts'
import { createInterface } from 'node:readline'
import { z } from 'zod'
import { Fault, identifier, sessionId, type Adapter, type Execution, type Response } from '../contract.ts'
import { effortMap, endpoint, listModels, pinned } from '../providers/openai-compatible.ts'
import { protectReply } from '../privacy.ts'
import { nativeError, resolveNative, withNative, type Launch } from './process.ts'

const message = z.object({ model: z.string().optional() })
const frame = z.object({
  type: z.string(), subtype: z.string().optional(), model: z.string().optional(),
  effort: identifier.nullish(),
  session_id: z.string().optional(), is_error: z.boolean().optional(),
  message: message.optional(), result: z.string().optional(),
  event: z.object({
    message: message.optional(),
    delta: z.object({ type: z.string().optional(), text: z.string().optional() }).optional(),
  }).optional(),
  permission_denials: z.array(z.unknown()).optional(),
})

function settings(provider: string) {
  if (provider !== 'configured' && provider !== 'freellm') throw new Fault('UNSUPPORTED_PROVIDER')
  const env: Record<string, string> = {}
  const base = process.env.ANTHROPIC_BASE_URL
  const token = process.env.ANTHROPIC_AUTH_TOKEN
  if (base) env.ANTHROPIC_BASE_URL = endpoint(base).url
  if (token) env.ANTHROPIC_AUTH_TOKEN = token
  if (provider === 'freellm') {
    if (!base || !token) throw new Fault('PROVIDER_UNCONFIGURED')
    return { env, gateway: endpoint(env.ANTHROPIC_BASE_URL + '/v1', token) }
  }
  const key = process.env.ANTHROPIC_API_KEY
  if (!token && key) env.ANTHROPIC_API_KEY = key
  return { env }
}

function turn(launch: Launch, run: Execution) {
  const { model, effort } = run.configured
  const { env, gateway } = settings(run.agent.provider)
  const guard = protectReply(env.ANTHROPIC_API_KEY ?? env.ANTHROPIC_AUTH_TOKEN, run.onDelta)
  if (gateway && !pinned(model)) throw new Fault('UNSUPPORTED_MODEL')
  const args = [...launch.args, '--print', '--verbose', '--output-format', 'stream-json',
    '--include-partial-messages', '--permission-mode', 'dontAsk', '--tools', 'Read,Glob,Grep',
    '--strict-mcp-config', '--setting-sources', 'user', '--model', model]
  if (effort) args.push('--effort', effort)
  if (run.resume) args.push('--resume', run.resume)
  return withNative({ ...launch, args, env }, run.signal, async proc => {
    const done = Promise.withResolvers<Response>()
    let reported: string | undefined
    let reportedEffort: string | undefined
    let initialized = false
    let streamed = false
    const lines = createInterface({ input: proc.child.stdout })
    lines.on('line', line => {
      try {
        const data = frame.parse(JSON.parse(line))
        if (data.type === 'system' && data.subtype === 'init') {
          reportedEffort = data.effort ?? undefined
          if (data.model !== model || (effort && reportedEffort && effort !== reportedEffort)) {
            throw new Fault('SELECTION_MISMATCH')
          }
          initialized = true
          proc.ready(() => { proc.child.kill() })
        } else if (data.type === 'stream_event' || data.type === 'assistant') {
          const actual = data.event?.message?.model ?? data.message?.model
          if (actual && actual !== '<synthetic>') {
            if (actual !== model) throw new Fault('SELECTION_MISMATCH')
            reported = identifier.parse(actual)
          }
          const delta = data.event?.delta
          if (delta?.type === 'text_delta' && delta.text) {
            streamed = true
            guard.write(delta.text)
          }
        } else if (data.type === 'result') {
          if (data.permission_denials?.length) throw new Fault('PERMISSION_DENIED')
          if (data.is_error || data.subtype !== 'success') throw nativeError(data.result ?? 'failed')
          if (!initialized || !data.result || !reported) throw new Fault('INCOMPLETE_TURN')
          const id = sessionId.parse(data.session_id)
          guard.check([data.result,id])
          if (!streamed) guard.write(data.result)
          guard.finish()
          const selection = { model: reported, ...(reportedEffort && { effort: reportedEffort }) }
          done.resolve({ output: data.result, reported: selection, sessionId: id })
        }
      } catch (error) {
        lines.close()
        done.reject(error instanceof Fault ? error : new Fault('INVALID_RESPONSE'))
      }
    })
    proc.child.stdin.end(run.prompt)
    return done.promise
  }, run.cwd)
}

export function claude(launch?: Launch): Adapter {
  const command = () => launch ?? { file: resolveNative('claude'), args: [] }
  return {
    key: 'claude',
    async discover(provider, signal, selected) {
      const { gateway } = settings(provider)
      command()
      // Claude Code has no portable catalog for native sign-ins. Require the
      // operator's exact model list, then check the CLI's own reports at runtime.
      const models = gateway ? await listModels(gateway, signal, true, selected)
        : Array.from(effortMap(env.TALOS_CLAUDE_MODELS), ([id, efforts]) => ({ id, efforts }))
      if (!gateway && !models.length) throw new Fault('PROVIDER_UNCONFIGURED')
      if (models.some(m => m.id.startsWith('-') ||
          m.efforts.some(e => !['low', 'medium', 'high', 'xhigh', 'max'].includes(e)))) {
        throw new Fault('INVALID_CONFIG')
      }
      return { models, streaming: true, sessions: true, cancellation: true }
    },
    execute: run => turn(command(), run),
  }
}
