import { z } from 'zod'
import { errors, Fault, usage, selection, sessionId, type Code, type Selection } from './contract.ts'

export const states = z.enum(['queued', 'running', 'succeeded', 'failed', 'cancelled', 'interrupted'])
export type State = z.infer<typeof states>
const allowed: Record<State, readonly State[]> = {
  queued: ['running', 'failed', 'cancelled', 'interrupted'],
  running: ['succeeded', 'failed', 'cancelled', 'interrupted'],
  succeeded: [], failed: [], cancelled: [], interrupted: [],
}

export const taskSchema = z.strictObject({
  id: z.uuid(),
  agentId: z.uuid(),
  agentRevision: z.int().positive().optional(),
  sessionId: sessionId.optional(),
  workspace: z.string().length(64).optional(),
  resumedFrom: z.uuid().optional(),
  workflowId: z.uuid().optional(),
  step: z.string().optional(),
  owner: z.number().int().positive(),
  state: states,
  requested: selection,
  configured: selection.nullable(),
  reported: selection.nullable(),
  verified: z.null(),
  usage: usage.optional(),
  error: errors.nullable(),
})
export type Task = z.infer<typeof taskSchema>

export type Change =
  | { state: 'running', configured: Selection }
  | { state: 'succeeded', reported: Selection | null, sessionId?: string, usage?: z.infer<typeof usage> }
  | { state: 'failed', error: Code, reported?: Selection | null }
  | { state: 'cancelled' }
  | { state: 'interrupted', error: 'OWNER_EXITED' }

export function transition(task: Task, change: Change): Task {
  if (!allowed[task.state].includes(change.state)) throw new Fault('INVALID_TRANSITION')
  return taskSchema.parse({ ...task, ...change })
}

export const eventSchema = z.strictObject({
  version: z.literal(1),
  seq: z.number().int().positive(),
  at: z.iso.datetime(),
  taskId: z.uuid(),
  agentId: z.uuid(),
  state: states,
  error: errors.nullable(),
})
