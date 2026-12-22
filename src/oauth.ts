import { z } from 'zod'
import { env } from './config.ts'
import { Fault } from './contract.ts'
import { bounded } from './registry.ts'

const https = z.url({ protocol: /^https$/ }).refine((value) => {
  const u = new URL(value)
  return !u.username && !u.password && !u.hash && !u.search
})
const policy = z.strictObject({
  resource: https,
  issuer: https,
  introspection: https,
  client: z.string().min(1),
  subject: z.string().min(1),
})
export function resourceServer() {
  if (!env.TALOS_MCP_OAUTH) return
  const cfg = policy.parse(JSON.parse(env.TALOS_MCP_OAUTH))
  const key = env.TALOS_MCP_INTROSPECTION_BASIC
  const origin = new URL(cfg.resource).origin
  if (
    cfg.resource !== origin + '/mcp' ||
    new URL(cfg.introspection).origin !== new URL(cfg.issuer).origin ||
    !key ||
    !/^[A-Za-z0-9+/]+=*$/.test(key)
  )
    throw new Fault('INVALID_CONFIG')
  return {
    challenge:
      'Bearer ' + 'resource_metadata="' + origin + '/.well-known/oauth-protected-resource/mcp", scope="talos.mcp"',
    metadata: {
      resource: cfg.resource,
      authorization_servers: [cfg.issuer],
      scopes_supported: ['talos.mcp'],
      bearer_methods_supported: ['header'],
    },
    async verify(auth: string) {
      if (!auth.startsWith('Bearer ') || !/^[\w.~+\/=-]{10,4096}$/.test(auth.slice(7))) return false
      const res = await fetch(cfg.introspection, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(4500),
        headers: { authorization: 'Basic ' + key, accept: 'application/json' },
        body: new URLSearchParams({ token: auth.slice(7), token_type_hint: 'access_token' }),
      })
      return res.ok && validClaims(JSON.parse(await bounded(res.body, 32768)), cfg)
    },
  }
}
export function validClaims(input: unknown, cfg: z.infer<typeof policy>) {
  const v = z
    .object({
      active: z.literal(true),
      iss: z.literal(cfg.issuer),
      sub: z.literal(cfg.subject),
      client_id: z.literal(cfg.client),
      aud: z.union([z.string(), z.array(z.string())]),
      exp: z.int(),
      nbf: z.int().optional(),
      scope: z.string(),
    })
    .safeParse(input).data
  const now = Date.now() / 1000
  return (
    !!v &&
    v.exp > now &&
    (v.nbf ?? 0) <= now &&
    [v.aud].flat().includes(cfg.resource) &&
    v.scope.split(' ').includes('talos.mcp')
  )
}
