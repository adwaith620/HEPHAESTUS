import { discovered } from './inventory.ts'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Store } from './store.ts'
import { Fault, safeCode, capabilities, type Capabilities } from './contract.ts'
import { authorize, routes, decision, policyFor } from './policy.ts'
import { confidential } from './privacy.ts'
import { workspace } from './flow/model.ts'
import { accountContext } from './config.ts'

const label = z
  .string()
  .trim()
  .regex(/^[\p{L}\d][\p{L}\d ._-]{0,47}$/u)
const route = z.strictObject({ adapter: label, provider: label, auth: label })
const schema = route.extend({
  id: z.uuid(),
  name: label,
  identity: z.string().length(64).optional(),
  plan: label.optional(),
  reset: z.int().nonnegative().optional(),
  checked: z.iso.datetime().optional(),
  unavailable: z.array(z.string()).optional(),
  error: z.string().optional(),
  info: capabilities.optional(),
})
export type Account = z.infer<typeof schema>
const command = z.discriminatedUnion('action', [
  route.extend({ action: z.literal('create'), name: label }),
  z.strictObject({ action: z.literal('rename'), id: z.uuid(), name: label }),
  z.strictObject({ action: z.enum(['remove', 'default', 'invalidate']), id: z.uuid() }),
])
export const credentialName = (id: string) => 'TALOS_ACCOUNT_' + id.replaceAll('-', '').toUpperCase() + '_KEY'
const same = (a: z.infer<typeof route>, b: z.infer<typeof route>) =>
  a.adapter === b.adapter && a.provider === b.provider && a.auth === b.auth
const keyed = (p: z.infer<typeof route>) =>
  ['managed', 'openai-compatible'].includes(p.adapter) && ['openai', 'private'].includes(p.provider)

export function accounts(store: Store) {
  const db = store.studio('accounts:' + workspace())
  function list() {
    return db
      .list()
      .filter((row) => row.name.startsWith('account:'))
      .map((row) => schema.parse(row.data))
  }
  function get(id: string) {
    const p = list().find((p) => p.id === id)
    if (!p) throw new Fault('AUTH_REQUIRED')
    return p
  }
  function save(p: Account) {
    db.save('account:' + p.id, schema.parse(p))
    return p.id
  }
  function change(raw: unknown) {
    return db.atomic(() => applyChange(raw))
  }
  function applyChange(raw: unknown) {
    const input = command.parse(raw)
    if (confidential(JSON.stringify(input))) throw new Fault('INVALID_CONFIG')
    if (input.action === 'create') {
      const rule = routes.find((r) => same(r, input))
      if (!rule || rule.classification === 'PROHIBITED') throw new Fault('PENDING_REVIEW')
      if (list().some((p) => p.name.toLowerCase() === input.name.toLowerCase())) throw new Fault('DUPLICATE_NAME')
      // A runtime without an independent identity API has one current installation.
      if (!keyed(input) && !['codex', 'mock'].includes(input.adapter) && list().some((p) => same(p, input)))
        throw new Fault('PERMISSION_DENIED')
      return save({
        ...route.parse({ adapter: input.adapter, provider: input.provider, auth: input.auth }),
        id: randomUUID(),
        name: input.name,
      })
    }
    const p = get(input.id)
    if (input.action === 'rename') {
      if (list().some((x) => x.id !== p.id && x.name.toLowerCase() === input.name.toLowerCase()))
        throw new Fault('DUPLICATE_NAME')
      return save({ ...p, name: input.name })
    }
    if (input.action === 'default') db.save('default', p.id)
    else if (input.action === 'remove') {
      if (store.agents().some((a) => a.account === p.id)) throw new Fault('SESSION_BUSY')
      db.remove('refresh:' + p.id)
      db.remove('account:' + p.id)
      db.remove('manual:' + p.id)
      db.remove('routing:' + p.id)
      db.remove('inventory:' + p.id)
      if (db.get('default') === p.id) db.remove('default')
    } else {
      db.remove('refresh:' + p.id)
      db.remove('inventory:' + p.id)
      db.remove('routing:' + p.id)
      save({
        ...p,
        checked: undefined,
        info: undefined,
        error: undefined,
        reset: undefined,
        plan: undefined,
        unavailable: undefined,
      })
    }
    return p.id
  }
  function view() {
    return list().map(({ identity, ...p }) => {
      const rule = routes.find((r) => same(r, p))!
      const current = policyFor(p.adapter, p.provider)
      const permitted = current.enabled && current.rule?.auth === p.auth
      return {
        ...p,
        identity: identity?.slice(0, 10),
        info: permitted ? p.info : undefined,
        credential: keyed(p) ? credentialName(p.id) : undefined,
        preferred: db.get('default') === p.id,
        permitted,
        review: decision(rule, p.auth, 'single'),
        restrictions: rule.restrictions,
      }
    })
  }
  return { list, get, save, view, change, db }
}

export function bindAccount(store: Store, id: string, adapter: string, provider: string) {
  const p = accounts(store).get(id)
  if (p.adapter !== adapter || p.provider !== provider) throw new Fault('PERMISSION_DENIED')
  const rule = policyFor(adapter, provider).rule
  if (!rule || rule.auth !== p.auth) throw new Fault('AUTH_REQUIRED')
  const values: Record<string, string> = {}
  if (keyed(p)) {
    const key = process.env[credentialName(id)]
    if (!key) throw new Fault('AUTH_REQUIRED')
    values['TALOS_' + (adapter === 'managed' ? 'MANAGED' : 'API') + '_' + provider.toUpperCase() + '_KEY'] = key
  }
  return { id, identity: p.identity, values }
}

export async function inspectAccount(
  store: Store,
  id: string,
  discover: () => Promise<Capabilities>,
  signal: AbortSignal,
) {
  const manager = accounts(store),
    p = manager.get(id)
  // A clear, a newer check or a failed dispatch must win over a late response.
  const key = 'refresh:' + id
  const ticket = randomUUID()
  manager.db.save(key, ticket)
  try {
    const binding = bindAccount(store, id, p.adapter, p.provider)
    return await accountContext.run(binding, async () => {
      authorize(p.adapter, p.provider)
      const account =
        p.adapter === 'codex'
          ? await (await import('./native/codex.ts')).accountInfo(signal, p.auth)
          : { items: [], unavailable: ['account apps', 'skills'] }
      const info = await discover()
      const metadata = JSON.stringify(info)
      if (confidential(metadata) || Object.values(binding.values).some((secret) => metadata.includes(secret)))
        throw new Fault('INVALID_CAPABILITIES')
      signal.throwIfAborted()
      return manager.db.atomic(() => {
        if (manager.db.get(key) !== ticket) throw new Fault('INVALID_CONFIG')
        const current = manager.get(id)
        if (current.identity && (!('identity' in account) || current.identity !== account.identity))
          throw new Fault('AUTH_REQUIRED')
        const { items, ...summary } = account
        const available = discovered(info, items)
        if (JSON.stringify(manager.db.get('inventory:' + id)) !== JSON.stringify(available))
          manager.db.remove('routing:' + id)
        manager.db.save('inventory:' + id, available)
        manager.save({ ...current, ...summary, info, checked: new Date().toISOString(), error: undefined })
        manager.db.remove(key)
        return info
      })
    })
  } catch (e) {
    manager.db.atomic(() => {
      if (manager.db.get(key) !== ticket) return
      manager.db.remove(key)
      manager.db.remove('routing:' + id)
      manager.db.remove('inventory:' + id)
      manager.save({
        ...manager.get(id),
        checked: new Date().toISOString(),
        info: undefined,
        error: safeCode(e, 'ADAPTER_FAILED'),
      })
    })
    throw e
  }
}
