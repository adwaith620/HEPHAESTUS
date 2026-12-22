import { randomUUID } from 'node:crypto'
import {
  closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync,
  realpathSync, renameSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { isAbsolute, join, relative, sep } from 'node:path'
import { Fault } from '../contract.ts'

const limit = 128 * 1024

function directory(path: string, create = false) {
  if (create && !lstatSync(path, { throwIfNoEntry: false })) {
    try { mkdirSync(path, { mode: 0o700 }) }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
  }
  const info = lstatSync(path, { throwIfNoEntry: false })
  if (!info?.isDirectory() || info.isSymbolicLink()) throw new Fault('UNSAFE_PATH')
}

function regular(path: string) {
  const info = lstatSync(path, { throwIfNoEntry: false })
  if (info && (!info.isFile() || info.nlink !== 1)) throw new Fault('UNSAFE_PATH')
  return info
}

export function readText(file: string) {
  const before = regular(file)
  if (!before) return null
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
  try {
    const info = fstatSync(fd)
    if (!info.isFile() || info.nlink !== 1 || info.dev !== before.dev || info.ino !== before.ino) {
      throw new Fault('UNSAFE_PATH')
    }
    if (info.size > limit) throw new Fault('INVALID_MEMORY')
    const bytes = readFileSync(fd)
    const text = bytes.toString('utf8')
    if (!Buffer.from(text).equals(bytes)) throw new Fault('INVALID_MEMORY')
    return text
  } finally { closeSync(fd) }
}

function contains(parent: string, child: string) {
  const path = relative(parent, child)
  return !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep)
}

function canonicalRoot(root: string) {
  if (!root || !isAbsolute(root) || root.split(/[\\/]/).includes('..')) throw new Fault('VAULT_REQUIRED')
  directory(root)
  return realpathSync.native(root)
}

export function assertSeparateWorkspace(root: string) {
  const vault = canonicalRoot(root)
  const workspace = realpathSync.native(process.cwd())
  if (contains(workspace, vault) || contains(vault, workspace)) throw new Fault('UNSAFE_PATH')
}

export function notesDirectory(root: string) {
  const current = join(root, 'TALOS')
  const old = join(root, 'Hephaestus')
  if (!lstatSync(old, { throwIfNoEntry: false })) return current
  directory(old)
  if (lstatSync(current, { throwIfNoEntry: false })) throw new Fault('AMBIGUOUS_HOME')
  directory(join(old, '.history'))
  if (!regular(join(old, '.history', 'revisions.sqlite'))) throw new Fault('UNSAFE_PATH')
  return old
}

export class VaultFiles {
  readonly root: string
  readonly notes: string
  readonly ledger: string

  constructor(root: string) {
    this.root = canonicalRoot(root)
    this.notes = notesDirectory(this.root)
    const history = join(this.notes, '.history')
    directory(this.notes, true)
    directory(history, true)
    this.ledger = join(history, 'revisions.sqlite')
    for (const suffix of ['', '-journal', '-wal', '-shm']) regular(this.ledger + suffix)
  }

  checkWorkspace() {
    assertSeparateWorkspace(this.root)
  }

  path(id: string) {
    directory(this.root)
    directory(this.notes)
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(id) || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(id)) {
      throw new Fault('UNSAFE_PATH')
    }
    return join(this.notes, id + '.md')
  }

  replace(id: string, before: string | null, after: string | null) {
    const file = this.path(id)
    const temp = join(this.notes, '.' + randomUUID() + '.tmp')
    let created = false
    try {
      if (after !== null) {
        if (Buffer.byteLength(after) > limit) throw new Fault('INVALID_MEMORY')
        writeFileSync(temp, after, { flag: 'wx', mode: 0o600, flush: true })
        created = true
      }
      if (readText(this.path(id)) !== before) throw new Fault('MEMORY_CONFLICT')
      if (after === null) unlinkSync(file)
      else { renameSync(temp, file); created = false }
    } finally {
      if (created) unlinkSync(temp)
    }
  }
}
