import type { DatabaseSync } from 'node:sqlite'
import { Fault } from './contract.ts'

// user_version is local to each application. Require our strict tables and
// column layout before migrating or copying a database with a familiar number.
const core = {
  agents: 'id name data',
  tasks: 'id agent data',
  events: 'seq at taskId agentId state error',
}

export function checkSchema(db: DatabaseSync, kind: 'core' | 'ledger', allowNew = false) {
  const version = db.prepare('PRAGMA user_version').get()?.user_version
  if (allowNew && version === 0 && !db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()) return 0
  if (version !== 1 && !(kind === 'core' && version === 2)) throw new Fault('INCOMPATIBLE_STORE')
  const expected = kind === 'ledger' ? { revisions: 'id version entry pending' }
    : version === 1 ? core : { ...core, workflows: 'id data cancel' }
  const tables = db.prepare("SELECT name FROM pragma_table_list WHERE schema='main' AND type='table' AND strict=1").all()
  const columns = db.prepare('SELECT name FROM pragma_table_xinfo(?) ORDER BY cid')
  for (const [name, layout] of Object.entries(expected)) {
    if (!tables.some(row => row.name === name) || columns.all(name).map(c => c.name).join(' ') !== layout) {
      throw new Fault('INCOMPATIBLE_STORE')
    }
  }
  return version
}
