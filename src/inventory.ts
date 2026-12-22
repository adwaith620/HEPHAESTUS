import { accountContext } from './config.ts'
import { z } from 'zod'
import { Fault, type Agent, type Capabilities } from './contract.ts'
import { confidential } from './privacy.ts'
import { workspace } from './flow/model.ts'
import { authorizeAgent, policyFor } from './policy.ts'
import { accounts, bindAccount } from './profiles.ts'
import type { Store } from './store.ts'

const name = z
  .string()
  .regex(/^[\w][\w .:/@()-]{0,95}$/)
  .refine((s) => !confidential(s))
export const capability = z.strictObject({
  source: z.enum(['runtime', 'ACP', 'skills/list', 'app/list', 'operator']),
  name,
  available: z.boolean(),
  description: z.string().max(200).optional(),
})
export type Capability = z.infer<typeof capability>
export function discovered(info: Capabilities, extra: Capability[] = []) {
  const items: Capability[] = []
  for (const key of ['streaming', 'cancellation', 'sessions'] as const)
    items.push({ name: key, available: info[key], source: 'runtime' })
  for (const option of info.acp?.options ?? [])
    if (name.safeParse(option).success) items.push({ name: option, source: 'ACP', available: true })
  return items.concat(extra).slice(0, 512)
}

export function inventory(store: Store, id: string) {
  const m = accounts(store),
    p = m.get(id)
  const policy = policyFor(p.adapter, p.provider)
  const enabled = policy.enabled && policy.rule?.auth === p.auth && !p.error && !!p.checked && !!p.info
  const elapsed = p.checked ? Date.now() - Date.parse(p.checked) : Infinity
  const fresh = enabled && elapsed >= 0 && elapsed < 15 * 60_000
  const agents = store
    .agents()
    .filter((a) => a.account === p.id && a.bound === workspace())
    .map((a) => a.name)
  const approved = z.array(z.string()).parse(m.db.get('routing:' + id) ?? [])
  const key = 'inventory:' + id
  const items = enabled ? z.array(capability).parse(m.db.get(key) ?? []) : []
  const manual = z.array(capability).parse(m.db.get('manual:' + id) ?? [])
  return [...items, ...manual].map((item) => ({
    ...item,
    id: item.source + '/' + item.name,
    profile: id,
    provider: p.provider,
    agents,
    adapter: p.adapter,
    checked: item.source === 'operator' ? undefined : p.checked,
    fresh: item.source !== 'operator' && fresh,
    approved: approved.includes(item.source + '/' + item.name),
    verification:
      item.source === 'operator' ? 'manual entry' : item.source === 'runtime' ? 'adapter discovery' : item.source,
    permission: item.source === 'runtime' ? 'route policy' : 'operator and runtime approval',
    description:
      item.description ??
      (item.source === 'operator'
        ? 'Operator label only'
        : item.source === 'ACP'
          ? 'Negotiated configuration option'
          : item.source === 'runtime'
            ? 'Adapter feature'
            : 'Reported by native client'),
    trust: item.source === 'operator' ? 'unverified' : 'runtime metadata',
    access: 'unknown',
    scope: workspace(),
    usable:
      !!fresh && item.available && (item.source === 'runtime' || approved.includes(item.source + '/' + item.name)),
  }))
}
export function allowRoute(store: Store, raw: unknown) {
  const { id, item, allow } = z.strictObject({ id: z.uuid(), item: z.string(), allow: z.boolean() }).parse(raw)
  const m = accounts(store)
  if (
    !inventory(store, id).some(
      (i) => i.id === item && (!allow || i.fresh) && i.available && ['app/list', 'skills/list'].includes(i.source),
    )
  )
    throw new Fault('PERMISSION_DENIED')
  const key = 'routing:' + id
  const approved = new Set(z.array(z.string()).parse(m.db.get(key) ?? []))
  if (allow) approved.add(item)
  else approved.delete(item)
  m.db.save(key, [...approved])
  return true
}
export function annotate(store: Store, raw: unknown) {
  const { id, title, remove } = z
    .strictObject({ id: z.uuid(), title: name, remove: z.boolean().optional() })
    .parse(raw)
  const m = accounts(store)
  m.get(id)
  const key = 'manual:' + id
  const list = z
    .array(capability)
    .parse(m.db.get(key) ?? [])
    .filter((i) => i.name !== title)
  if (!remove) list.push({ source: 'operator', name: title, available: false })
  if (list.length > 50) throw new Fault('RESOURCE_LIMIT')
  m.db.save(key, list)
  return true
}
export function candidates(store: Store, required: string[], mode: 'single' | 'workflow' = 'single') {
  const matches = (a: Agent) => {
    if (!a.account || a.bound !== workspace()) return false
    try {
      accountContext.run(bindAccount(store, a.account, a.adapter, a.provider), () => authorizeAgent(a, mode))
      const items = inventory(store, a.account)
      return required.every((id) => items.some((i) => i.id === id && i.usable))
    } catch {
      return false
    }
  }
  return store
    .agents()
    .filter(matches)
    .map((a) => a.name)
}
