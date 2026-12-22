import { confidential } from '../privacy.ts'
import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { z } from 'zod'
import { Fault } from '../contract.ts'

export const digest = (value: string) => createHash('sha256').update(value).digest('hex')
export const project = () => 'project:' + digest(realpathSync.native(process.cwd()))

const category = z.enum([
  'profile', 'preference', 'rule', 'agent', 'project', 'technical', 'decision',
  'workflow', 'knowledge', 'report', 'session',
])
const scope = z.union([
  z.literal('private'), z.literal('global'), z.string().regex(/^project:[a-f0-9]{64}$/),
  z.string().regex(/^agent:[a-f0-9-]{36}$/),
])
const body = z.string().min(1).transform(text => text.replaceAll('\r\n', '\n').replace(/\n+$/, ''))
  .refine(value => value.trim().length > 0 && Buffer.byteLength(value) <= 120 * 1024 &&
  !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value))
// New credential rules must not make older ledgers impossible to inspect or correct.
const storedNote = z.strictObject({ category, scope, body })
export const note = storedNote.extend({ body: body.refine(value => !confidential(value)) })
export type Note = z.infer<typeof note>
const revision = z.number().int().positive()
export const change = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('put'), id: z.string(), note }),
  z.strictObject({ action: z.literal('forget'), id: z.string() }),
  z.strictObject({ action: z.literal('rollback'), id: z.string(), target: revision }),
  z.strictObject({ action: z.literal('adopt'), id: z.string() }),
])

export function markdown(id: string, version: number, value: Note | null) {
  if (!value) return null
  return header(id, version, value) + value.body + '\n'
}

function header(id: string, version: number, value: Note) {
  return [
    '---', 'talos: 1', 'id: ' + JSON.stringify(id), 'revision: ' + version,
    'category: ' + JSON.stringify(value.category), 'scope: ' + JSON.stringify(value.scope),
    '---', '', '',
  ].join('\n')
}

// Take only the edited Markdown body. A manual frontmatter edit must never widen a grant.
export function edited(id: string, version: number, prior: Note | null, file: string | null) {
  if (!prior || !file) throw new Fault('MEMORY_NOT_FOUND')
  const prefix = header(id, version, prior).replace('talos: 1', file.startsWith('---\nhephaestus: 1') ||
    file.startsWith('---\r\nhephaestus: 1') ? 'hephaestus: 1' : 'talos: 1')
  const normalized = file.replaceAll('\r\n', '\n')
  if (!normalized.startsWith(prefix)) throw new Fault('MEMORY_CONFLICT')
  const parsed = note.safeParse({ ...prior, body: normalized.slice(prefix.length) })
  if (!parsed.success) throw new Fault('INVALID_MEMORY')
  return parsed.data
}

export const record = z.strictObject({
  id: z.string(), revision, note: storedNote.nullable(), previous: z.string().nullable(),
  at: z.iso.datetime(), action: z.enum(['put', 'forget', 'rollback', 'adopt']),
  target: revision.nullable(), actor: z.enum(['local-user','project-tracker']),
  authorization: z.string().length(64), hash: z.string().length(64).nullable(),
})
export type Revision = z.infer<typeof record>

export function fingerprint(text: string | null) {
  return text === null ? null : digest(text)
}

export function recordedText(row: Revision) {
  const text = markdown(row.id, row.revision, row.note)
  if (fingerprint(text) === row.hash) return text
  const legacy = text?.replace('talos: 1', 'hephaestus: 1') ?? null
  if (fingerprint(legacy) !== row.hash) throw new Fault('MEMORY_CONFLICT')
  return legacy
}

export function decode(raw: unknown) {
  const row = record.parse(JSON.parse(String(raw)))
  recordedText(row)
  return row
}
