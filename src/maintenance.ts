import { env } from './config.ts'
import { createHash } from 'node:crypto'
import { createReadStream, renameSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { Fault } from './contract.ts'
import { databaseFiles } from './privacy.ts'
import { readText, VaultFiles, notesDirectory } from './brain/files.ts'
import { decode, fingerprint, recordedText, type Revision } from './brain/model.ts'
import { resolveNative } from './native/process.ts'
import { repository, version } from './version.ts'
import { workspace } from './flow/model.ts'
import { checkSchema } from './schema.ts'

const exists = (path: string) => lstatSync(path, { throwIfNoEntry: false })

export function defaultHome(root: string) {
  const scoped = join(root, '.adwaith620-talos')
  const found = ['.adwaith620-hephaestus', '.hephaestus'].map(name => join(root,name)).filter(path => {
    const prior = exists(path)
    if (prior?.isSymbolicLink()) throw new Fault('UNSAFE_PATH')
    return prior?.isDirectory() && exists(join(path, 'core.sqlite'))
  })
  const legacy = found[0]
  if (!legacy) return scoped
  if (found.length > 1 || exists(scoped)) throw new Fault('AMBIGUOUS_HOME')
  // Never initialize or migrate an unidentified legacy installation.
  const file = join(legacy, 'core.sqlite')
  databaseFiles(file)
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000')
    checkSchema(db, 'core')
  } finally { db.close() }
  return legacy
}

export const stateHome = () => env.TALOS_HOME ?? defaultHome(homedir())

const hash = z.string().regex(/^[a-f0-9]{64}$/)
const format = z.strictObject({
  format: z.literal(1), created: z.iso.datetime(), version: z.string(), core: hash, ledger: hash.nullable(),
})
function directory(path: string) {
  if (!isAbsolute(path) || !exists(path)?.isDirectory()) throw new Fault('UNSAFE_PATH')
}

function fresh(path: string) {
  if (!isAbsolute(path) || exists(path)) throw new Fault('UNSAFE_PATH')
  mkdirSync(path, { mode: 0o700 })
}

async function checksum(path: string) {
  const stat = exists(path)
  if (!stat?.isFile() || stat.nlink !== 1) throw new Fault('UNSAFE_PATH')
  const sum = createHash('sha256')
  for await (const part of createReadStream(path)) sum.update(part)
  return sum.digest('hex')
}

function inspect<T>(path: string, use: (db: DatabaseSync) => T) {
  databaseFiles(path)
  if (!exists(path)) throw new Fault('BACKUP_INVALID')
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000')
    if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' ||
        db.prepare('PRAGMA foreign_key_check').get()) throw new Fault('BACKUP_INVALID')
    return use(db)
  } finally { db.close() }
}

function snapshot(source: string, destination: string, ledger = false) {
  inspect(source, db => {
    const schema = checkSchema(db, ledger ? 'ledger' : 'core')
    if (ledger) {
      if (db.prepare('SELECT 1 FROM revisions WHERE pending=1 LIMIT 1').get()) throw new Fault('MEMORY_PENDING')
    } else {
      if (db.prepare("SELECT 1 FROM tasks WHERE json_extract(data,'$.state') IN ('queued','running') LIMIT 1").get() ||
        (schema === 2 && db.prepare("SELECT 1 FROM workflows WHERE json_extract(data,'$.state')='running' LIMIT 1").get())) {
        throw new Fault('SESSION_BUSY')
      }
    }
    db.prepare('VACUUM INTO ?').run(destination)
  })
}

// Only approved, ledger-backed Markdown belongs to this backup. Never traverse
// unrelated Obsidian folders or trust file names supplied in a manifest.
function notes(ledger: string, files: VaultFiles, restore: boolean) {
  return inspect(ledger, db => {
    const rows = db.prepare('SELECT entry, id, version FROM revisions ORDER BY id, version')
    let count = 0
    let prior: Revision | undefined
    function checkHead(entry: Revision) {
      const path = files.path(entry.id)
      if (restore && entry.note) {
        const body = recordedText(entry)!
        writeFileSync(path, body, { mode: 0o600, flag: 'wx', flush: true })
      }
      if (fingerprint(readText(path)) !== entry.hash) throw new Fault('MEMORY_CONFLICT')
      if (entry.note) count++
    }
    for (const row of rows.iterate()) {
      let entry: Revision
      try { entry = decode(row.entry) } catch { throw new Fault('BACKUP_INVALID') }
      if (prior && prior.id !== entry.id) {
        checkHead(prior)
        prior = undefined
      }
      // Adoption records the external edit as its before-image.
      if (entry.id !== row.id || entry.revision !== row.version ||
          entry.revision !== (prior?.revision ?? 0) + 1 ||
          (entry.action !== 'adopt' && entry.previous !== (prior?.hash ?? null)) ||
          (entry.action === 'rollback' && (!entry.target || entry.target >= entry.revision))) {
        throw new Fault('BACKUP_INVALID')
      }
      prior = entry
    }
    if (prior) checkHead(prior)
    return count
  })
}

export async function backup(home: string, target: string, vault?: string) {
  directory(home)
  const local = join(home, 'StudioVault')
  const selected = vault || inspect(join(home,'core.sqlite'),db=>{
    if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='studio'").get())return
    const row=db.prepare("SELECT data FROM studio WHERE workspace=? AND name='vault-path'").get(workspace())
    return row?z.string().parse(JSON.parse(String(row.data))):undefined
  })
  const root = selected || (exists(local) ? local : undefined)
  fresh(target)
  const core = join(target, 'core.sqlite')
  snapshot(join(home, 'core.sqlite'), core)
  const ledger = join(target, 'revisions.sqlite')
  let count = 0
  if (root) {
    directory(root)
    directory(notesDirectory(root))
    directory(join(notesDirectory(root), '.history'))
    const files = new VaultFiles(root)
    snapshot(files.ledger, ledger, true)
    count = notes(ledger, files, false)
  }
  const manifest = { format: 1, created: new Date().toISOString(), version,
    core: await checksum(core), ledger: root ? await checksum(ledger) : null }
  writeFileSync(join(target, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600, flag: 'wx', flush: true })
  return { backedUp: true, vault: !!root, notes: count }
}

export async function restore(source: string, home: string) {
  directory(source)
  const file = join(source, 'manifest.json')
  if (!exists(file)?.isFile() || exists(file)!.size > 4096) throw new Fault('BACKUP_INVALID')
  const manifest = format.parse(JSON.parse(readFileSync(file, 'utf8')))
  const core = join(source, 'core.sqlite')
  const ledger = join(source, 'revisions.sqlite')
  for (const db of manifest.ledger ? [core, ledger] : [core]) {
    if (['-wal', '-journal', '-shm'].some(suffix => exists(db + suffix))) throw new Fault('BACKUP_INVALID')
  }
  if (manifest.core !== await checksum(core) || (manifest.ledger && manifest.ledger !== await checksum(ledger))) {
    throw new Fault('BACKUP_INVALID')
  }
  fresh(home)
  let count = 0
  if (manifest.ledger) {
    const root = join(home, 'StudioVault')
    fresh(root)
    const files = new VaultFiles(root)
    snapshot(ledger, files.ledger, true)
    count = notes(files.ledger, files, true)
  }
  // Write the core last. Normal startup performs any compatible schema migration.
  const staged = join(home, 'restore.pending.sqlite')
  snapshot(core, staged)
  // A restored registry must not silently resume writes to the original vault.
  const restored = new DatabaseSync(staged)
  try {
    restored.exec('PRAGMA trusted_schema=OFF')
    if (restored.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='studio'").get()) {
      restored.exec(`BEGIN IMMEDIATE;
        UPDATE studio SET data=json_set(data,'$.enabled',json('false')) WHERE workspace='projects';
        INSERT OR REPLACE INTO studio(workspace,name,data)
          SELECT workspace,'restored-vault-path',data FROM studio WHERE name='vault-path';
        UPDATE studio SET data=json_remove(data,'$.checked','$.info','$.reset','$.plan','$.unavailable','$.error')
          WHERE workspace LIKE 'accounts:%' AND name LIKE 'account:%';
        DELETE FROM studio WHERE workspace LIKE 'tracking:%' OR name='vault-path'
          OR (workspace LIKE 'accounts:%' AND (name LIKE 'routing:%' OR name LIKE 'inventory:%' OR name LIKE 'refresh:%'));
        COMMIT;`)
    }
  } finally { restored.close() }
  renameSync(staged, join(home, 'core.sqlite'))
  return { restored: true, vault: !!manifest.ledger, notes: count }
}

export function doctor() {
  const home = stateHome()
  const file = join(home, 'core.sqlite')
  if (!isAbsolute(home)) throw new Fault('INVALID_CONFIG')
  if (exists(home)) directory(home)
  let vaultConfigured = !!env.TALOS_VAULT
  const schema = exists(file) ? inspect(file, db => {
    const version = checkSchema(db, 'core')
    if (!vaultConfigured && db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='studio'").get()) {
      const rows = db.prepare("SELECT name,data FROM studio WHERE workspace=? AND name IN ('vault-path','local-vault')").all(workspace())
      vaultConfigured = rows.some(row => {
        const value: unknown = JSON.parse(String(row.data))
        return row.name === 'local-vault' ? value === true : typeof value === 'string' && isAbsolute(value)
      })
    }
    return version
  }) : null
  const binaries = (['git', 'codex', 'agy', 'claude', 'hermes'] as const).map(name => {
    try { resolveNative(name); return [name, true] }
    catch { return [name, false] }
  })
  return { repository, version, node: process.version, platform: process.platform, arch: process.arch,
    schema, vaultConfigured, binariesFound: Object.fromEntries(binaries) }
}
