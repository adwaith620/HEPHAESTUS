import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { z } from 'zod'
import { errors, Fault, roles, sessionId } from '../contract.ts'

export const hash = (value: string) => createHash('sha256').update(value).digest('hex')
export const workspace = () => hash(realpathSync.native(process.cwd()))
const key = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,47}$/)
const text = z.string().trim().min(1)
const sha = z.string().regex(/^[a-f0-9]{64}$/)
const role = z.enum(roles)
const step = z.strictObject({
  id: key, agent: key, role: role.default('worker'), instruction: text,
  needs: z.array(key).max(16).default([]),
  requires:z.array(z.string().min(1).max(110)).min(1).max(12).optional(),
  advisor: key.optional(), advisorBrief: text.optional(),
  consultations: z.number().int().min(1).max(8).optional(),
  expectedSha256: sha.optional(),
})
const spec = z.strictObject({
  steps: z.array(step).min(1).max(32),
  concurrency: z.number().int().min(1).max(4).default(1),
  timeoutSeconds: z.number().int().min(1).max(86400).default(1800),
  sharedMemory: z.boolean().default(false),
  consensus: z.array(key).min(2).max(16).optional(),
})
export type Spec = z.infer<typeof spec>
export type Step = z.infer<typeof step>

export function plan(input: unknown): Spec {
  const parsed = spec.safeParse(input)
  if (!parsed.success) throw new Fault('INVALID_FLOW')
  const config = parsed.data
  const byId = new Map(config.steps.map(s => [s.id, s]))
  if (byId.size !== config.steps.length) throw new Fault('INVALID_FLOW')
  const depth = new Map<string, number>()
  const visiting = new Set<string>()
  function visit(id: string): number {
    const s = byId.get(id)
    if (!s || visiting.has(id)) throw new Fault('INVALID_FLOW')
    if (depth.has(id)) return depth.get(id)!
    visiting.add(id)
    const level = 1 + Math.max(0, ...s.needs.map(visit))
    visiting.delete(id)
    if (level > 8 || new Set(s.needs).size !== s.needs.length) throw new Fault('INVALID_FLOW')
    if (!s.advisor && (s.advisorBrief || s.consultations)) throw new Fault('INVALID_FLOW')
    if (s.advisor?.toLowerCase() === s.agent.toLowerCase()) throw new Fault('INVALID_FLOW')
    if (s.role === 'reviewer') {
      if (s.advisor || !s.needs.length) throw new Fault('INVALID_FLOW')
      for (const dependency of s.needs) {
        const author = byId.get(dependency)!
        if ([author.agent, author.advisor].some(n => n?.toLowerCase() === s.agent.toLowerCase())) {
          throw new Fault('INVALID_FLOW')
        }
      }
    }
    depth.set(id, level)
    return level
  }
  for (const s of config.steps) visit(s.id)
  if (config.consensus) {
    const authors = new Set<string>()
    for (const id of config.consensus) {
      const s = byId.get(id)
      if (!s || s.needs.length || s.advisor || authors.has(s.agent.toLowerCase())) throw new Fault('INVALID_FLOW')
      authors.add(s.agent.toLowerCase())
    }
  }
  return config
}

const report = z.strictObject({ type: z.literal('report'), output: z.string().refine(s => s.trim().length > 0) })
const consult = z.strictObject({
  type: z.literal('consult'), question: text, findings: text, attempted: text,
})
const review = z.strictObject({
  type: z.literal('review'), verdict: z.enum(['accept', 'reject']), reason: text,
})
const payload = z.discriminatedUnion('type', [
  report, consult, review,
  z.strictObject({ type: z.literal('delegate'), strategy: text }),
  z.strictObject({ type: z.literal('advice'), guidance: text }),
])
export type Payload = z.infer<typeof payload>

export function decode(output: string, allowed: readonly Payload['type'][]): Payload {
  try {
    const data = payload.parse(JSON.parse(output))
    if (allowed.includes(data.type)) return data
  } catch { /* Never log a provider response rejected by the protocol. */ }
  throw new Fault('INVALID_MESSAGE')
}

const edge = z.strictObject({
  seq: z.number().int().positive(), workflowId: z.uuid(), step: key, taskId: z.uuid(),
  at: z.iso.datetime(), sender: z.uuid(), recipient: z.union([z.uuid(), z.literal('engine')]),
  sessionId: sessionId.nullable(), correlation: z.uuid(), scope: z.literal('step'),
  status: z.literal('routed'), payload,
})
const turn = z.strictObject({
  adapter: key.optional(), provider: key.optional(), taskId: z.uuid(), agentId: z.uuid(), name: key, role, sessionId: sessionId.nullable(),
  state: z.enum(['succeeded', 'failed', 'cancelled']), error: errors.nullable(),
  output: z.string().nullable(), at: z.iso.datetime(),
})
const result = z.strictObject({
  id: key, agent: key, role, needs: z.array(key), advisor: key.nullable(),
  state: z.enum(['pending', 'planning', 'running', 'consulting', 'succeeded', 'failed', 'blocked', 'cancelled', 'interrupted']),
  error: errors.nullable(), turns: z.array(turn), output: z.string().nullable(),
  check: z.enum(['unchecked', 'passed', 'failed']), digest: sha.nullable(),
  reusedFrom: z.uuid().nullable(),
})
export const snapshot = z.strictObject({
  id: z.uuid(), owner: z.number().int().positive(), version: z.literal(1), configHash: sha,
  workspace: sha, retryOf: z.uuid().nullable(), started: z.iso.datetime(), ended: z.iso.datetime().nullable(),
  state: z.enum(['running', 'succeeded', 'failed', 'cancelled', 'interrupted']),
  error: errors.nullable(), results: z.array(result), messages: z.array(edge),
  agreement: z.boolean().nullable(),
})
export type Workflow = z.infer<typeof snapshot>
export type Result = z.infer<typeof result>

export function summary(flow: Workflow) {
  const dependencies = new Set(flow.results.filter(s => s.role !== 'reviewer').flatMap(s => s.needs))
  return {
    ...flow,
    consolidated: {
      completed: flow.results.filter(s => s.state === 'succeeded').length,
      total: flow.results.length,
      consultations: flow.messages.filter(m => m.payload.type === 'consult').length,
      reviews: flow.results.filter(s => s.role === 'reviewer')
        .map(s => ({ step: s.id, state: s.state, reason: s.output })),
      checks: flow.results.filter(s => s.check !== 'unchecked').map(s => ({ step: s.id, result: s.check })),
      deliverables: flow.results.filter(s => s.role !== 'reviewer' && !dependencies.has(s.id) && s.state === 'succeeded')
        .map(s => ({ step: s.id, output: s.output })),
    },
  }
}
