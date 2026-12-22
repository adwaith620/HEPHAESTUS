import { env } from './config.ts'
// Host SDK v1. Importing TypeScript is a full trust decision. Untrusted code
// belongs in a separately installed, OS-isolated ACP process.
import { z } from 'zod'
import { capabilities, Fault, type Adapter, type Capabilities } from './contract.ts'
import { manifest, routes, type Manifest } from './policy.ts'
import { genericAcp } from './native/generic.ts'

export {
  capabilities,
  errors,
  Fault,
  identifier,
  negotiate,
  registration,
  response,
  selection,
  toolEvent,
  usage,
  type Adapter,
  type Agent,
  type Capabilities,
  type Connected,
  type Execution,
  type Response,
  type Selection,
} from './contract.ts'
export { manifest, maturity, status, type Manifest } from './policy.ts'
export { mock } from './mock.ts'

export const sdkVersion = 1
export const extension = z.strictObject({
  sdk: z.literal(1),
  id: z.string().regex(/^(?:talos|heph)-[a-z0-9-]{1,48}$/),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  transport: z.literal('acp-stdio'),
  permissions: z.tuple([z.literal('prompt')]),
  auth: z.literal('none'),
  platforms: z.array(z.enum(['win32', 'darwin', 'linux'])).min(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
})
export type Extension = z.infer<typeof extension>

export function communityAdapter(input: unknown): Adapter {
  const parsed = extension.safeParse(input)
  if (!parsed.success) throw new Fault('INVALID_CONFIG')
  const spec = parsed.data
  const check = () => {
    if (
      !spec.platforms.some((os) => os === process.platform) ||
      spec.id !== env.TALOS_ACP_CUSTOM_ID ||
      spec.sha256 !== env.TALOS_ACP_CUSTOM_SHA256 ||
      spec.version !== env.TALOS_ACP_CUSTOM_VERSION
    )
      throw new Fault('INTEGRITY_FAILED')
  }
  check()
  const peer = genericAcp()
  return Object.freeze<Adapter>({
    key: peer.key,
    discover(...args) {
      check()
      return peer.discover(...args)
    },
    executeConnected(run) {
      check()
      return peer.executeConnected!(run)
    },
    execute(run) {
      check()
      return peer.execute(run)
    },
  })
}

const support = z.enum(['supported', 'unsupported', 'unknown', 'configured', 'reported'])
export const descriptor = z.strictObject({
  version: z.literal(1),
  policy: manifest,
  platforms: z.array(z.enum(['win32', 'darwin', 'linux'])),
  features: z.strictObject({
    discovery: support,
    selection: support,
    reasoning: support,
    context: support,
    sessions: support,
    streaming: support,
    tools: support,
    mcp: support,
    acp: support,
    permissions: support,
    workspace: support,
    cancellation: support,
    resume: support,
    modelReport: support,
    independentVerification: support,
    usage: support,
    options: support,
  }),
})

export function describe(rule: Manifest, live?: Capabilities) {
  const info = live && capabilities.parse(live)
  const acp = rule.mechanism === 'ACP'
  const managed = rule.adapter === 'managed'
  const offline = rule.adapter === 'mock'
  const known = (value?: boolean) => (value === undefined ? 'unknown' : value ? 'reported' : 'unsupported')
  return descriptor.parse({
    version: 1,
    policy: rule,
    platforms: ['win32', 'darwin', 'linux'],
    features: {
      discovery: info ? (managed || rule.adapter === 'claude' ? 'configured' : 'reported') : 'unknown',
      selection: known(info && info.models.length > 0),
      reasoning: info?.models.some((m) => m.efforts.length)
        ? managed || rule.adapter === 'claude'
          ? 'configured'
          : 'reported'
        : 'unknown',
      context: managed ? 'configured' : 'unknown',
      sessions: known(info?.sessions),
      streaming: known(info?.streaming),
      tools: offline ? 'unsupported' : managed ? 'configured' : 'unknown',
      mcp: rule.adapter === 'acp' && rule.provider === 'custom' ? 'configured' : 'unsupported',
      acp: acp ? 'supported' : 'unsupported',
      permissions: acp || managed || rule.adapter === 'codex' ? 'supported' : 'unknown',
      workspace: 'supported',
      cancellation: known(info?.cancellation),
      resume: known(info?.sessions),
      modelReport: offline ? 'unsupported' : 'unknown',
      independentVerification: 'unsupported',
      usage: managed ? 'supported' : 'unknown',
      options: info?.acp?.options.length ? 'reported' : 'unknown',
    },
  })
}

// The application, never the plugin, owns the reviewed routes.
export function bindAdapter(adapter: Adapter) {
  const policies = routes.filter((r) => r.adapter === adapter.key).map((r) => manifest.parse(r))
  if (
    !policies.length ||
    typeof adapter.discover !== 'function' ||
    typeof adapter.execute !== 'function' ||
    (adapter.executeConnected !== undefined && typeof adapter.executeConnected !== 'function')
  )
    throw new Fault('INVALID_CONFIG')
  return { adapter, policies }
}
