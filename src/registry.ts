import { z } from 'zod'
import { Fault } from './contract.ts'
import type { Store } from './store.ts'

export const registryURL = 'https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json'
const label = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u)
const id = z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,79}$/)
const record = z.strictObject({
  id,
  name: label,
  version: label,
  description: z.string().max(512),
  systems: z.array(id),
  distribution: z.array(id),
  repository: z
    .string()
    .regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/)
    .nullable(),
})
const cache = z.strictObject({
  version: z.string().regex(/^1\.\d+\.\d+$/),
  fetched: z.iso.datetime(),
  agents: z.array(record).max(1000),
})
const raw = z.object({ version: cache.shape.version, agents: z.array(z.unknown()).max(1000) })
const entry = z.object({
  id,
  name: label,
  version: label,
  description: z.string().optional(),
  repository: z.string().optional(),
  distribution: z.record(z.string(), z.unknown()),
})

export function parseRegistry(input: unknown) {
  const data = raw.safeParse(input)
  if (!data.success) throw new Fault('INVALID_RESPONSE')
  const seen = new Set<string>()
  const agents = data.data.agents.flatMap((item) => {
    const result = entry.safeParse(item)
    if (!result.success) return []
    const { id: key, name, version, description, repository, distribution } = result.data
    if (/freebuff/i.test(key + name) || seen.has(key)) return []
    seen.add(key)
    const systems = Object.keys(distribution.binary ?? {}).filter((k) => id.safeParse(k).success)
    return [
      {
        id: key,
        name,
        version,
        systems,
        distribution: Object.keys(distribution).filter((k) => ['binary', 'npx', 'uvx'].includes(k)),
        description: (description ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, 512),
        repository:
          repository && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(repository) ? repository : null,
      },
    ]
  })
  if (!agents.length) throw new Fault('INVALID_RESPONSE')
  return cache.parse({ version: data.data.version, fetched: new Date().toISOString(), agents })
}

export async function bounded(body: ReadableStream<Uint8Array> | null, limit: number) {
  if (!body) throw new Fault('INVALID_RESPONSE')
  const chunks = []
  let length = 0
  for await (const bytes of body as AsyncIterable<Uint8Array>) {
    if ((length += bytes.length) > limit) throw new Fault('RESOURCE_LIMIT')
    chunks.push(bytes)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export function cached(store: Store) {
  const data = store
    .studio('registry-v1')
    .list()
    .find((row) => row.name === 'catalogue')
  const result = cache.safeParse(data?.data)
  return result.success ? result.data : null
}

export async function refreshRegistry(store: Store) {
  try {
    const res = await fetch(registryURL, { redirect: 'error', signal: AbortSignal.timeout(15000) })
    if (!res.ok) throw new Fault('ENDPOINT_UNAVAILABLE')
    const data = parseRegistry(JSON.parse(await bounded(res.body, 4 * 1024 * 1024)))
    store.studio('registry-v1').save('catalogue', data)
    return data
  } catch (error) {
    throw error instanceof Fault ? error : new Fault('ENDPOINT_UNAVAILABLE')
  }
}
