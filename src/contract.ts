import { z } from 'zod'

const key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/)
export const identifier = z.string().min(1).max(256).regex(/^[A-Za-z0-9_.:/@+()-]+$/)

export const selection = z.strictObject({
  model: identifier,
  effort: identifier.optional(),
})
export const roles = ['main','orchestrator','advisor','worker','developer','researcher','reviewer','auditor','planner','tester','specialist'] as const
export const registration = z.strictObject({
  name: key,
  adapter: key,
  provider: key,
  displayName: z.string().trim().min(1).max(64).regex(/^[^\p{Cc}\p{Cf}]+$/u).optional(),
  instructions: z.string().max(4096).optional(),
  defaultRole: z.enum(roles).optional(),
  memory: z.enum(['inherit','off']).optional(),
  tools: z.enum(['profile','off']).optional(),
  here: z.boolean().optional(),
  ...selection.shape,
})
export const agentSchema = registration.extend({ id: z.uuid(), auth: identifier.optional(), revision: z.int().positive().optional(),
  bound: z.string().length(64).optional(), retired: z.boolean().optional() })
export const toolEvent = z.strictObject({ type: z.enum(['tool_call','tool_call_update','permission_denied']),
  status: z.enum(['pending','in_progress','completed','failed','denied']).optional() })
export const capabilities = z.strictObject({
  acp: z.strictObject({ name: identifier.optional(), protocol: z.number().int(),
    authMethods: z.array(identifier), options: z.array(identifier), close: z.boolean().optional(), load: z.boolean(), resume: z.boolean() }).optional(),
  models: z.array(z.strictObject({
    id: identifier,
    efforts: z.array(identifier),
  })),
  cancellation: z.boolean(),
  streaming: z.boolean(),
  sessions: z.boolean(),
})
export const sessionId = z.string().regex(/^[a-zA-Z0-9_-]{1,180}$/)
export const usage = z.strictObject({ input: z.int().nonnegative(), output: z.int().nonnegative() })
export const response = z.strictObject({
  output: z.string(),
  usage: usage.optional(),
  sessionId: sessionId.optional(),
  reported: selection.nullable(),
})

export type Agent = z.infer<typeof agentSchema>
export type Selection = z.infer<typeof selection>
export type Capabilities = z.infer<typeof capabilities>
export type Response = z.infer<typeof response>

export interface Adapter {
  readonly key: string
  discover(provider: string, signal: AbortSignal, model?: string, cwd?: string): Promise<Capabilities>
  // Session-based adapters may negotiate with the exact peer that will receive
  // the prompt. Core only supplies Execution after validating its capabilities.
  executeConnected?(context: Connected): Promise<Response>
  execute(request: {
    mode?: 'single' | 'workflow'
    taskId: string
    agent: Readonly<Agent>
    configured: Readonly<Selection>
    prompt: string
    signal: AbortSignal
    cwd?: string
    resume?: string
    searchMemory?: (query: string) => unknown
    onEvent?: (event: z.infer<typeof toolEvent>) => void
    onDelta?: (text: string) => void
  }): Promise<Response>
}

export type Execution = Parameters<Adapter['execute']>[0]
export type Connected = Pick<Execution, 'agent' | 'signal' | 'cwd' | 'resume' | 'mode'> & {
  prepare: (info: Capabilities) => Execution
}

export const errors = z.enum([
  'POLICY_CHANGED','PENDING_REVIEW','PERMIT_REQUIRED','PROHIBITED','INTEGRITY_FAILED','RESOURCE_LIMIT',
  'INVALID_CONFIG', 'INVALID_PROMPT', 'UNKNOWN_AGENT', 'DUPLICATE_NAME',
  'UNKNOWN_ADAPTER', 'UNSUPPORTED_PROVIDER', 'UNSUPPORTED_MODEL',
  'UNSUPPORTED_EFFORT', 'INVALID_CAPABILITIES', 'INVALID_RESPONSE',
  'SELECTION_MISMATCH', 'QUOTA_EXHAUSTED', 'ADAPTER_FAILED',
  'UNKNOWN_TASK', 'INVALID_TRANSITION', 'INCOMPATIBLE_STORE', 'AMBIGUOUS_HOME', 'GIT_UNAVAILABLE', 'BACKUP_INVALID',
  'ENDPOINT_UNAVAILABLE', 'INVALID_ENDPOINT', 'PROVIDER_UNCONFIGURED', 'PROVIDER_ERROR',
  'NATIVE_MISSING', 'AUTH_REQUIRED', 'PERMISSION_DENIED', 'PROTOCOL_ERROR',
  'NATIVE_EXITED', 'STARTUP_TIMEOUT', 'INCOMPLETE_TURN', 'SESSION_UNAVAILABLE',
  'INVALID_FLOW', 'UNKNOWN_FLOW', 'INVALID_MESSAGE', 'CONSULTATION_LIMIT', 'DEADLINE',
  'CHECK_FAILED', 'REVIEW_REJECTED', 'DEPENDENCY_FAILED', 'NO_CONSENSUS', 'FLOW_CANCELLED',
  'VAULT_REQUIRED', 'UNSAFE_PATH', 'INVALID_MEMORY', 'MEMORY_CONFLICT', 'MEMORY_PENDING',
  'MEMORY_NOT_FOUND', 'APPROVAL_REQUIRED', 'MEMORY_BUSY', 'SESSION_BUSY', 'OWNER_EXITED', 'USAGE', 'CONFIG_UNREADABLE', 'STORE_ERROR',
])
export type Code = z.infer<typeof errors>

export class Fault extends Error {
  readonly code: Code
  constructor(code: Code) {
    super(code)
    this.code = code
  }
}

// Raw exceptions may carry credentials, prompts or provider response bodies.
export function safeCode(error: unknown, fallback: Code): Code {
  return error instanceof Fault && errors.safeParse(error.code).success ? error.code : fallback
}

export function parseRegistration(input: unknown) {
  const parsed = registration.safeParse(input)
  if (!parsed.success) throw new Fault('INVALID_CONFIG')
  return parsed.data
}

export function negotiate(info: Capabilities, request: Selection): Selection {
  const matches = info.models.filter(model => model.id === request.model)
  if (!matches.length) throw new Fault('UNSUPPORTED_MODEL')
  if (matches.length !== 1) throw new Fault('INVALID_CAPABILITIES')
  if (request.effort !== undefined && !matches[0]!.efforts.includes(request.effort)) {
    throw new Fault('UNSUPPORTED_EFFORT')
  }
  return selection.parse({ model: request.model, effort: request.effort })
}
