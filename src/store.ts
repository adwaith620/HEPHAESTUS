import { realpathSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { databaseFiles } from './privacy.ts'
import { checkSchema } from './schema.ts'
import { snapshot, type Workflow } from './flow/model.ts'
import { agentSchema, Fault, type Agent } from './contract.ts'
import { eventSchema, taskSchema, transition, type Change, type Task } from './lifecycle.ts'

const schema = `
  CREATE TABLE agents (
    id TEXT PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE NOT NULL, data TEXT NOT NULL
  ) STRICT;
  CREATE TABLE tasks (
    id TEXT PRIMARY KEY, agent TEXT NOT NULL REFERENCES agents(id), data TEXT NOT NULL
  ) STRICT;
  CREATE TABLE events (
    seq INTEGER PRIMARY KEY, at TEXT NOT NULL, taskId TEXT NOT NULL REFERENCES tasks(id),
    agentId TEXT NOT NULL REFERENCES agents(id), state TEXT NOT NULL, error TEXT
  ) STRICT;
  CREATE INDEX task_events ON events(taskId, seq);
  PRAGMA user_version = 1;
`

function ownerExited(pid: number) {
  try {
    process.kill(pid, 0)
    return false
  } catch (error) {
    // Permission errors and PID reuse are ambiguous. Leave the task alone.
    return (error as NodeJS.ErrnoException).code === 'ESRCH'
  }
}

export class Store {
  readonly #db: DatabaseSync
  #cache?: { key: string, value: ReturnType<Store['readTimeline']> }

  constructor(path: string) {
    if (path !== ':memory:') databaseFiles(path)
    this.#db = new DatabaseSync(path)
    try {
      this.#db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF')
      this.#transaction(() => {
        const version = checkSchema(this.#db, 'core', true)
        if (version === 0) this.#db.exec(schema)
        if (version !== 2) {
          this.#db.exec(`
            CREATE TABLE workflows (
              id TEXT PRIMARY KEY, data TEXT NOT NULL, cancel INTEGER NOT NULL DEFAULT 0
            ) STRICT;
            PRAGMA user_version=2;
          `)
        }
      })
    } catch (error) {
      this.close()
      throw error
    }
  }

  close() { this.#db.close() }

  // Auxiliary Studio data is optional. Older CLI clients can still open this store.
  studio(workspace: string) {
    this.#db.exec(`CREATE TABLE IF NOT EXISTS studio (
      workspace TEXT NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL,
      PRIMARY KEY (workspace,name)
    ) STRICT`)
    return {
      // Group synchronous changes across related Studio records in one SQLite transaction.
      atomic: <T>(write: () => T) => this.#transaction(write),
      get: (name:string): unknown => {
        const row = this.#db.prepare('SELECT data FROM studio WHERE workspace=? AND name=?').get(workspace,name)
        return row ? JSON.parse(String(row.data)) : undefined
      },
      remove: (name:string) => { this.#db.prepare('DELETE FROM studio WHERE workspace=? AND name=?').run(workspace,name) },
      list: () => this.#db.prepare('SELECT name,data FROM studio WHERE workspace=? ORDER BY name')
        .all(workspace).map(row => ({ name: String(row.name), data: JSON.parse(String(row.data)) as unknown })),
      save: (name: string, data: unknown) => {
        this.#db.prepare('INSERT OR REPLACE INTO studio VALUES (?,?,?)').run(workspace, name, JSON.stringify(data))
      },
    }
  }

  // Apply visibility before the limit, so newer unrelated tasks cannot hide a paired agent.
  projectHistory(workspace: string, limit: number, paired?: readonly string[]) {
    const filter = paired ? "AND json_extract(data,'$.agent') IN (SELECT value FROM json_each(?))" : ''
    return this.#db.prepare(`SELECT data FROM studio WHERE workspace=? ${filter}
      ORDER BY json_extract(data,'$.at') DESC, name DESC LIMIT ?`)
      .all('progress:' + workspace, ...(paired ? [JSON.stringify(paired)] : []), limit)
      .map(row => JSON.parse(String(row.data)) as unknown)
  }

  timeline(workspace: string) {
    // data_version changes on other connections, total_changes on this one.
    const key = [workspace, this.#db.prepare('PRAGMA data_version').get()?.data_version,
      this.#db.prepare('SELECT total_changes() n').get()?.n].join(':')
    if (this.#cache?.key === key) return structuredClone(this.#cache.value)
    const value = this.readTimeline(workspace)
    // Running workflows still need owner liveness checks even if there are no writes.
    if (!value.flows.some(f => f.state === 'running')) this.#cache = { key, value: structuredClone(value) }
    return value
  }

  private readTimeline(workspace: string) {
    const flows = this.#db.prepare(`SELECT id,json_extract(data,'$.started') started,
      json_extract(data,'$.state') state,json_extract(data,'$.error') error
      FROM workflows WHERE json_extract(data,'$.workspace')=? ORDER BY rowid DESC`)
      .all(workspace).map(row => {
        const id = String(row.id)
        if (row.state === 'running') {
          const { started, state, error } = this.flow(id)
          return { id, started, state, error }
        }
        return { id, started: String(row.started), state: String(row.state), error: row.error ? String(row.error) : null }
      })
    // Parallel tasks run in disposable directories. Scope those through the parent workflow.
    const tasks = this.#db.prepare(`SELECT t.data, MIN(e.at) AS started
      FROM tasks t JOIN events e ON e.taskId=t.id
      LEFT JOIN workflows w ON json_extract(t.data,'$.workflowId')=w.id
      WHERE COALESCE(json_extract(w.data,'$.workspace'),json_extract(t.data,'$.workspace'))=?
      GROUP BY t.id ORDER BY MIN(e.seq) DESC`).all(workspace)
      .map(row => ({ ...taskSchema.parse(JSON.parse(String(row.data))), started: String(row.started) }))
    return { flows, tasks }
  }

  #transaction<T>(write: () => T): T {
    this.#db.exec('BEGIN IMMEDIATE')
    try {
      const value = write()
      this.#db.exec('COMMIT')
      return value
    } catch (error) {
      this.#db.exec('ROLLBACK')
      throw error
    }
  }

  register(agent: Agent) {
    const valid = agentSchema.parse(agent)
    const result = this.#db.prepare(
      'INSERT INTO agents VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING',
    ).run(valid.id, valid.name, JSON.stringify(valid))
    if (!result.changes) throw new Fault('DUPLICATE_NAME')
    return valid
  }

  revise(agent: Agent, revision: number) {
    return this.#transaction(() => {
      const current = this.agent(agent.name)
      if (current.id !== agent.id || current.adapter !== agent.adapter || current.provider !== agent.provider ||
          current.name !== agent.name || (current.revision ?? 0) !== revision) throw new Fault('INVALID_CONFIG')
      if (this.#db.prepare("SELECT 1 FROM tasks WHERE agent=? AND json_extract(data,'$.state') IN ('queued','running')").get(agent.id) ||
          this.#db.prepare("SELECT 1 FROM workflows WHERE json_extract(data,'$.state')='running'").get()) throw new Fault('SESSION_BUSY')
      const next = agentSchema.parse({ ...agent, revision: revision+1 })
      this.#db.prepare('UPDATE agents SET data=? WHERE id=?').run(JSON.stringify(next),agent.id)
      return next
    })
  }

  agents(): Agent[] {
    return this.#db.prepare("SELECT data FROM agents WHERE json_extract(data,'$.retired') IS NOT 1 ORDER BY name").all()
      .map(row => agentSchema.parse(JSON.parse(String(row.data))))
  }

  agent(name: string): Agent {
    const row = this.#db.prepare("SELECT data FROM agents WHERE name=? AND json_extract(data,'$.retired') IS NOT 1").get(name)
    if (!row) throw new Fault('UNKNOWN_AGENT')
    return agentSchema.parse(JSON.parse(String(row.data)))
  }

  enqueue(agent: Agent, resumedFrom?: string, context?: { workflowId: string, step: string, cwd: string },
          tracking?: import('./projects.ts').Project): Task {
    const workspace = createHash('sha256').update(realpathSync.native(context?.cwd ?? process.cwd())).digest('hex')
    const task = taskSchema.parse({
      ...(context && { workflowId: context.workflowId, step: context.step }),
      id: randomUUID(), agentId: agent.id, ...(agent.revision && {agentRevision:agent.revision}), workspace, resumedFrom, owner: process.pid, state: 'queued',
      requested: { model: agent.model, effort: agent.effort }, configured: null,
      reported: null, verified: null, error: null,
    })
    return this.#transaction(() => {
      if (this.agent(agent.name).revision !== agent.revision) throw new Fault('INVALID_CONFIG')
      // Claim the session inside the same write transaction as the queued event.
      if (resumedFrom !== undefined) {
        const previous = this.task(resumedFrom)
        if (previous.workflowId !== context?.workflowId || previous.step !== context?.step ||
            previous.state !== 'succeeded' || previous.agentId !== agent.id ||
            previous.agentRevision !== agent.revision || previous.workspace !== workspace || !previous.sessionId) throw new Fault('SESSION_UNAVAILABLE')
        const busy = this.#db.prepare(`
          SELECT 1 FROM tasks WHERE agent=? AND json_extract(data,'$.sessionId')=?
          AND json_extract(data,'$.state') IN ('queued','running') LIMIT 1
        `).get(agent.id, previous.sessionId)
        if (busy) throw new Fault('SESSION_BUSY')
        task.sessionId = previous.sessionId
      }
      this.#db.prepare('INSERT INTO tasks VALUES (?, ?, ?)').run(task.id, agent.id, JSON.stringify(task))
      // Keep the parent project even when a parallel step runs in a separate directory.
      if (tracking) this.studio('tracking:' + tracking.id).save(task.id, {
        snapshot: tracking, name: agent.name, provider: agent.provider, account: agent.account,
      })
      this.#record(task)
      return task
    })
  }

  #record(task: Task) {
    this.#db.prepare('INSERT INTO events(at,taskId,agentId,state,error) VALUES (?,?,?,?,?)')
      .run(new Date().toISOString(), task.id, task.agentId, task.state, task.error)
  }

  task(id: string): Task {
    const row = this.#db.prepare('SELECT data FROM tasks WHERE id=?').get(id)
    if (!row) throw new Fault('UNKNOWN_TASK')
    return taskSchema.parse(JSON.parse(String(row.data)))
  }

  tasks(): Task[] {
    return this.#db.prepare('SELECT data FROM tasks ORDER BY rowid').all()
      .map(row => taskSchema.parse(JSON.parse(String(row.data))))
  }

  events(id: string) {
    this.task(id)
    return this.#db.prepare('SELECT 1 AS version,* FROM events WHERE taskId=? ORDER BY seq')
      .all(id).map(row => eventSchema.parse(row))
  }

  change(id: string, change: Change) {
    return this.#transaction(() => {
      const task = transition(this.task(id), change)
      this.#db.prepare('UPDATE tasks SET data=? WHERE id=?').run(JSON.stringify(task), id)
      this.#record(task)
      return task
    })
  }

  startFlow(flow: Workflow) {
    this.#db.prepare('INSERT INTO workflows (id,data) VALUES (?,?)')
      .run(flow.id, JSON.stringify(snapshot.parse(flow)))
  }

  saveFlow(flow: Workflow) {
    const updated = this.#db.prepare(`
      UPDATE workflows SET data=? WHERE id=? AND json_extract(data,'$.state')='running'
    `).run(JSON.stringify(snapshot.parse(flow)), flow.id)
    if (!updated.changes) throw new Fault('INVALID_TRANSITION')
  }

  flow(id: string) {
    const row = this.#db.prepare('SELECT data FROM workflows WHERE id=?').get(id)
    if (!row) throw new Fault('UNKNOWN_FLOW')
    const flow = snapshot.parse(JSON.parse(String(row.data)))
    if (flow.state === 'running' && ownerExited(flow.owner)) {
      flow.state = 'interrupted'
      flow.error = 'OWNER_EXITED'
      flow.ended = new Date().toISOString()
      for (const step of flow.results) {
        if (!['succeeded', 'failed', 'cancelled', 'blocked'].includes(step.state)) {
          step.state = 'interrupted'
          step.error = 'OWNER_EXITED'
        }
      }
      this.#db.prepare("UPDATE workflows SET data=? WHERE id=? AND data=?")
        .run(JSON.stringify(flow), id, String(row.data))
    }
    return flow
  }

  flows() {
    return this.#db.prepare('SELECT id FROM workflows ORDER BY rowid DESC').all().map(row => {
      const { id, state, started, ended, error } = this.flow(String(row.id))
      return { id, state, started, ended, error }
    })
  }

  cancelFlow(id: string) {
    if (this.flow(id).state !== 'running') throw new Fault('INVALID_TRANSITION')
    const updated = this.#db.prepare("UPDATE workflows SET cancel=1 WHERE id=? AND json_extract(data,'$.state')='running'").run(id)
    if (!updated.changes) throw new Fault('INVALID_TRANSITION')
    return { id, cancellationRequested: true }
  }

  cancelled(id: string) {
    return this.#db.prepare('SELECT cancel FROM workflows WHERE id=?').get(id)?.cancel === 1
  }

  recover(): Task[] {
    const recovered: Task[] = []
    for (const task of this.tasks()) {
      if (!['queued', 'running'].includes(task.state) || !ownerExited(task.owner)) continue
      try {
        recovered.push(this.change(task.id, { state: 'interrupted', error: 'OWNER_EXITED' }))
      } catch (error) {
        // Another CLI may already have recovered this task.
        if (!(error instanceof Fault && error.code === 'INVALID_TRANSITION')) throw error
      }
    }
    return recovered
  }
}
