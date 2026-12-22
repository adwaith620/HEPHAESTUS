import { DatabaseSync } from 'node:sqlite'
import { Fault } from '../contract.ts'
import { confidential } from '../privacy.ts'
import { checkSchema } from '../schema.ts'
import { readText, VaultFiles } from './files.ts'
import {
  project, change, decode, digest, edited, fingerprint, markdown, record, type Revision,
} from './model.ts'
import { reader, type MemoryReader, type TokenIndex } from './search.ts'

export type Preview = Readonly<{
  vault: string, id: string, action: Revision['action'], revision: number, target: number | null,
  before: string | null, after: string | null,
}>
type Confirm = (preview: Preview) => Promise<boolean>

export class Vault {
  readonly #index: TokenIndex = new Map()
  readonly #files: VaultFiles
  readonly #db: DatabaseSync

  constructor(root: string) {
    this.#files = new VaultFiles(root)
    this.#db = new DatabaseSync(this.#files.ledger)
    try {
      this.#db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL')
      this.#locked(() => {
        if (checkSchema(this.#db, 'ledger', true) === 0) {
          this.#db.exec(`
            CREATE TABLE revisions (
              id TEXT NOT NULL, version INTEGER NOT NULL, entry TEXT NOT NULL,
              pending INTEGER NOT NULL CHECK (pending IN (0,1)), PRIMARY KEY (id,version)
            ) STRICT;
            PRAGMA user_version=1;
          `)
        }
      })
    } catch (error) { this.close(); throw error }
  }

  close() { this.#db.close() }

  matchesRoot(path: string) { return this.#files.root === path }

  #locked<T>(operation: () => T): T {
    try { this.#db.exec('BEGIN IMMEDIATE') }
    catch { throw new Fault('MEMORY_BUSY') }
    try {
      const value = operation()
      this.#db.exec('COMMIT')
      return value
    } catch (error) {
      this.#db.exec('ROLLBACK')
      throw error
    }
  }

  #latest(id: string) {
    this.#files.path(id)
    const row = this.#db.prepare('SELECT * FROM revisions WHERE id=? ORDER BY version DESC LIMIT 1').get(id)
    if (!row) return
    const entry = decode(row.entry)
    if (entry.id !== id || entry.revision !== row.version) throw new Fault('MEMORY_CONFLICT')
    return { entry, pending: row.pending === 1 }
  }

  history(id: string) {
    this.#files.path(id)
    return this.#db.prepare('SELECT entry,pending FROM revisions WHERE id=? ORDER BY version').all(id)
      .map(row => ({ ...decode(row.entry), pending: row.pending === 1 }))
  }

  // Trusted local editor only. The agent-facing reader still filters by grant and scope.
  catalog() {
    return this.#db.prepare(`SELECT r.entry, r.pending FROM revisions r
      JOIN (SELECT id, MAX(version) v FROM revisions GROUP BY id) h
      ON r.id=h.id AND r.version=h.v ORDER BY r.id`).all()
      .map(row => ({ ...decode(row.entry), pending: row.pending === 1 }))
  }

  preview(input: unknown) { return this.#preview(input).preview }

  // Remote grants pin individual project revisions. Never widen them to agent or global scope.
  sharedNote(id: string, revision: number) {
    this.#files.checkWorkspace()
    const current = this.#latest(id)
    const entry = current?.entry
    if (!entry?.note || current?.pending || entry.revision !== revision ||
        entry.note.scope !== project() || confidential(entry.note.body) ||
        fingerprint(readText(this.#files.path(id))) !== entry.hash) throw new Fault('PERMISSION_DENIED')
    return entry.note.body
  }

  // No unapproved notes or vault paths reach the adapter or MCP tool context.
  reader(allowed: readonly string[], sharedOnly = false): MemoryReader {
    const grants = new Set(allowed)
    return reader((agent, scopes) => {
      if (!grants.has(agent.id)) throw new Fault('PERMISSION_DENIED')
      this.#files.checkWorkspace()
      const rows = this.#db.prepare(`
        SELECT r.entry FROM revisions r
        JOIN (SELECT id, MAX(version) v FROM revisions GROUP BY id) h
          ON r.id=h.id AND r.version=h.v WHERE r.pending=0
      `).all()
      return rows.flatMap(row => {
        const { id, revision, note, hash } = decode(row.entry)
        if (!note || !scopes.has(note.scope) || (sharedOnly && note.scope.startsWith('agent:')) || confidential(note.body)) return []
        const file = readText(this.#files.path(id))
        // An editor or a crashed writer cannot turn unreviewed content into memory.
        if (fingerprint(file) !== hash) return []
        return [{ id, revision, category: note.category, body: note.body }]
      })
    },this.#index)
  }

  #preview(input: unknown): { preview: Preview, next: Revision['note'] } {
    const parsed = change.safeParse(input)
    if (!parsed.success) throw new Fault('INVALID_MEMORY')
    const request = parsed.data
    const { id, action } = request
    const current = this.#latest(id)
    if (current?.pending) throw new Fault('MEMORY_PENDING')
    const prior = current?.entry
    const before = readText(this.#files.path(id))
    if (action !== 'adopt' && fingerprint(before) !== (prior?.hash ?? null)) {
      throw new Fault('MEMORY_CONFLICT')
    }
    let next: Revision['note']
    switch (action) {
      case 'put': next = request.note; break
      case 'forget':
        if (!prior?.note) throw new Fault('MEMORY_NOT_FOUND')
        next = null
        break
      case 'adopt':
        if (!prior) throw new Fault('MEMORY_NOT_FOUND')
        next = edited(id, prior.revision, prior.note, before)
        break
      case 'rollback': {
        const selected = this.#db.prepare('SELECT entry FROM revisions WHERE id=? AND version=? AND pending=0')
          .get(id, request.target)
        if (!selected) throw new Fault('MEMORY_NOT_FOUND')
        next = decode(selected.entry).note
        if (next && confidential(next.body)) throw new Fault('INVALID_MEMORY')
        if (!next && !before) throw new Fault('MEMORY_CONFLICT')
        break
      }
    }
    const revision = (prior?.revision ?? 0) + 1
    const preview = Object.freeze({
      vault: this.#files.root, id, action, revision, before, after: markdown(id, revision, next),
      target: action === 'rollback' ? request.target : null,
    })
    return { preview, next }
  }

  // Only the trusted local UI supplies confirm. No prompt, document or MCP request
  // may provide a callback, user identity, approval field or authorization token.
  async checkpoint(id:string,body:string) {
    if(!/^task-[a-f0-9-]{36}$/.test(id))throw new Fault('INVALID_MEMORY')
    const latest=this.#latest(id)
    if(latest?.pending)this.recover(id)
    const prior=this.#latest(id)?.entry
    if(prior){
      if(prior.actor==='project-tracker' && prior.note?.body===body &&
         fingerprint(readText(this.#files.path(id)))===prior.hash)return
      throw new Fault('MEMORY_CONFLICT')
    }
    await this.#commit({action:'put',id,note:{category:'session',scope:'private',body}},
      async preview=>preview.revision===1&&preview.before===null,'project-tracker')
  }

  async change(input: unknown, confirm: Confirm) {
    return this.#commit(input,confirm,'local-user')
  }

  async #commit(input:unknown, confirm:Confirm,actor:Revision['actor']) {
    const { preview, next } = this.#preview(input)
    const approval = digest(JSON.stringify(preview))
    const expires = performance.now() + 120000
    if (typeof confirm !== 'function' || await confirm(preview) !== true || performance.now() > expires) {
      throw new Fault('APPROVAL_REQUIRED')
    }
    const { id, revision, action, target, before, after } = preview
    const entry = record.parse({
      id, revision, action, target, note: next, at: new Date().toISOString(), actor,
      authorization: approval, previous: fingerprint(before), hash: fingerprint(after),
    })
    // Commit the approved intent before touching Markdown. A pending row prevents
    // any other writer from taking the same revision and excludes this note from reads.
    this.#locked(() => {
      const fresh = this.#preview(input)
      if (digest(JSON.stringify(fresh.preview)) !== approval) throw new Fault('MEMORY_CONFLICT')
      this.#db.prepare('INSERT INTO revisions VALUES (?,?,?,1)').run(id, revision, JSON.stringify(entry))
    })
    this.#locked(() => {
      const pending = this.#latest(id)
      if (!pending?.pending || pending.entry.authorization !== approval) throw new Fault('MEMORY_CONFLICT')
      this.#files.replace(id, before, after)
      this.#finish(id, revision)
    })
    return { id, revision, action, hash: entry.hash }
  }

  #finish(id: string, revision: number) {
    this.#index.delete(id)
    this.#db.prepare('UPDATE revisions SET pending=0 WHERE id=? AND version=?').run(id, revision)
  }

  // Reconcile a crash on either side of the atomic rename. Never replay a write.
  recover(id: string) {
    return this.#locked(() => {
      const latest = this.#latest(id)
      if (!latest?.pending) return 'clean'
      const { revision, hash, previous } = latest.entry
      const actual = fingerprint(readText(this.#files.path(id)))
      if (actual === hash) {
        this.#finish(id, revision)
        return 'committed'
      }
      if (actual !== previous) throw new Fault('MEMORY_CONFLICT')
      this.#db.prepare('DELETE FROM revisions WHERE id=? AND version=? AND pending=1').run(id, revision)
      return 'unapplied'
    })
  }
}
