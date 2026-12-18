import { cached, refreshRegistry } from './registry.ts'
import { routes, policyFor, decision } from './policy.ts'
import { lstatSync, mkdirSync, readFileSync } from 'node:fs'
import { stateHome, doctor, backup, restore } from './maintenance.ts'
import { isAbsolute, join } from 'node:path'
import { Fault, safeCode } from './contract.ts'
import { Core } from './core.ts'
import { codex } from './native/codex.ts'
import { antigravity } from './native/antigravity.ts'
import { claude } from './native/claude.ts'
import { hermes } from './native/hermes.ts'
import { nativeProfile } from './native/catalogue.ts'
import { communityAdapter } from './sdk.ts'
import { genericAcp } from './native/generic.ts'
import { managed } from './providers/managed.ts'
import { compatible } from './providers/openai-compatible.ts'
import { mock } from './mock.ts'
import { command as brainCommand, openVault, permitted } from './brain/commands.ts'
import { assertSeparateWorkspace } from './brain/files.ts'
import { flowCommand } from './flow/commands.ts'
import { Store } from './store.ts'

const help = `Hephaestus · multi-agent workflows
  registry [refresh]                  Inspect cached ACP metadata or refresh it
  policies                            Inspect reviewed paths and current gates
  doctor                              Inspect local prerequisites and state
  backup <new-directory>              Snapshot offline state and approved memory
  restore <backup> <new-home>         Verify and restore into a fresh directory
  studio [workspace]                  Start the private local graphical interface
  capabilities <adapter> <provider> [model]   Discover supported settings
  register <file.json>                Add a named agent
  agents                              List registrations
  run <name> <prompt>                 Run one task (use - to read stdin)
  resume <task-id> <prompt>           Continue a successful native task
  stream <name> <prompt>              Run with live JSON Lines output
  tasks                               List tasks
  task <id>                           Inspect state and configuration
  events <id>                         Read the task's event log
  recover                             Mark tasks with exited owners interrupted
  flow run <file.json>                Start a validated workflow
  flow ask "Ask WORKER with ADVISOR as advisor to TASK"
  flow list                           List local workflows
  flow show|cancel <workflow-id>      Inspect or cancel an active run
  flow retry <workflow-id> <file.json>   Continue from completed steps
  brain put <id> <category> <scope> <body-file>
  brain history|forget|adopt|recover <id>
  brain rollback <id> <revision>
  brain search <agent> <query>
  brain read <agent> <id>
  brain mcp <agent>                   Serve read-only memory over stdio
  help                                Show this help`

function openStore(home = stateHome()) {
  if (!isAbsolute(home)) throw new Fault('INVALID_CONFIG')
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const file = join(home, 'core.sqlite')
  const existing = lstatSync(file, { throwIfNoEntry: false })
  if (lstatSync(home).isSymbolicLink() || (existing && !existing.isFile())) {
    throw new Fault('INVALID_CONFIG')
  }
  return new Store(file)
}

function config(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    throw new Fault('CONFIG_UNREADABLE')
  }
}

async function main([command, ...args]: string[]) {
  if (!command || command === '--help' || command === 'help') return console.log(help)
  if (command === 'policies' && !args.length) return console.log(JSON.stringify(routes.map(r => ({
    ...r, classification: decision(r,r.auth,'single'), enabled: policyFor(r.adapter,r.provider).rule === r && policyFor(r.adapter,r.provider).enabled,
  })), null, 2))
  if (command === 'doctor' && !args.length) return console.log(JSON.stringify(doctor(), null, 2))
  if (command === 'backup' || command === 'restore') {
    if (args.length !== (command === 'backup' ? 1 : 2)) throw new Fault('USAGE')
    try {
      const result = command === 'backup' ? await backup(stateHome(), args[0]!, process.env.HEPHAESTUS_VAULT)
        : await restore(args[0]!, args[1]!)
      return console.log(JSON.stringify(result))
    } catch (e) { throw new Fault(safeCode(e, 'BACKUP_INVALID')) }
  }
  if (command === 'registry') {
    if (args.length > 1 || (args.length && args[0] !== 'refresh')) throw new Fault('USAGE')
    const store = openStore()
    try { console.log(JSON.stringify(args.length ? await refreshRegistry(store) : cached(store), null, 2)) }
    finally { store.close() }
    return
  }
  function external() {
    const raw = process.env.HEPHAESTUS_COMMUNITY
    if (!raw) return genericAcp()
    try { return communityAdapter(JSON.parse(raw)) }
    catch (error) { throw error instanceof Fault ? error : new Fault('INVALID_CONFIG') }
  }
  const adapters = [mock, codex(), antigravity(), claude(), hermes(), external(), nativeProfile('kiro'), nativeProfile('copilot'), nativeProfile('opencode'), compatible(), managed()]
  if (command === 'studio') {
    if (args.length > 1) throw new Fault('USAGE')
    if (args[0]) process.chdir(args[0])
    const { serveStudio } = await import('./studio/server.ts')
    const home = stateHome()
    const store = openStore(home)
    try {
      const studio = await serveStudio(store, adapters, join(home, 'StudioVault'))
      console.log('Open this private Studio link in your browser (Ctrl+C to stop)\n' + studio.link)
      await new Promise<void>(resolve => {
        process.once('SIGINT', resolve)
        process.once('SIGTERM', resolve)
      })
      await studio.close()
    } finally { store.close() }
    return
  }
  const arity = new Map(Object.entries({
    capabilities: args.length === 3 ? 3 : 2, resume: 2, stream: 2, register: 1, agents: 0, run: 2, tasks: 0, task: 1, events: 1, recover: 0,
  }))
  if (command !== 'brain' && command !== 'flow' && arity.get(command) !== args.length) throw new Fault('USAGE')

  // Check even for ungranted agents, before any native discovery process starts.
  if (process.env.HEPHAESTUS_VAULT && ['run', 'resume', 'stream', 'register', 'capabilities'].includes(command)) {
    assertSeparateWorkspace(process.env.HEPHAESTUS_VAULT)
  }
  const store = openStore()
  if (command === 'brain') {
    try { return await brainCommand(store, args) }
    finally { store.close() }
  }
  const controller = new AbortController()
  const stop = () => controller.abort()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  let vault: ReturnType<typeof openVault> | undefined
  try {
    const core = new Core(store, adapters)
    const { signal } = controller
    const [first = '', second = ''] = args
    let result: unknown
    switch (command) {
      case 'capabilities': result = await core.discover(first, second, signal, args[2]); break
      case 'register': result = await core.register(config(first), signal); break
      case 'flow': result = await flowCommand(store, adapters, args, signal); break
      case 'agents': result = store.agents(); break
      case 'tasks': result = store.tasks(); break
      case 'task': result = store.task(first); break
      case 'events': result = store.events(first); break
      case 'recover': result = store.recover(); break
      case 'stream':
      case 'resume':
      case 'run': {
        const prompt = second === '-' ? readFileSync(0, 'utf8') : second
        const agentId = command === 'resume' ? store.task(first).agentId : undefined
        const name = agentId ? store.agents().find(agent => agent.id === agentId)?.name : first
        if (!name) throw new Fault('UNKNOWN_AGENT')
        let runtime = core
        if (process.env.HEPHAESTUS_VAULT && process.env.HEPHAESTUS_READERS) {
          const allowed = permitted(store)
          if (allowed.includes(store.agent(name).id)) {
            vault = openVault()
            runtime = new Core(store, adapters, vault.reader(allowed))
          }
        }
        const run = await runtime.run(name, prompt, signal, {
          ...(command === 'resume' && { resumeFrom: first }),
          ...(command === 'stream' && {
            onDelta: (text: string) => console.log(JSON.stringify({ type: 'delta', text })),
          }),
        })
        if (run.task.state !== 'succeeded') process.exitCode = signal.aborted ? 130 : 1
        if (command === 'stream') return console.log(JSON.stringify({ type: 'result', ...run }))
        result = run
        break
      }
    }
    console.log(JSON.stringify(result, null, 2))
  } finally {
    vault?.close()
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
    store.close()
  }
}

main(process.argv.slice(2)).catch(error => {
  const code = safeCode(error, 'STORE_ERROR')
  console.error(JSON.stringify({ error: code }))
  process.exitCode = code === 'USAGE' ? 2 : 1
})
