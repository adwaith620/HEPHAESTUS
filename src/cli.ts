#!/usr/bin/env node
import { workspace } from './flow/model.ts'
import { env } from './config.ts'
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

const help = `TALOS · Many minds. One machine.
  talos status | stop                 Check or stop the running Studio
  talos setup [vault]                 Save a vault reference for next launch
  profiles [file.json | check UUID]   Manage workspace account profiles
  inventory UUID | route FEATURE      Inspect runtime signals or eligible agents
  projects [track JSON | progress | recover | handover NAME]
  talos start [--open] [--background] [workspace]             Open TALOS Studio
  talos memory | mcp                  AI Brain commands or read-only stdio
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
  const store=new Store(file)
  if(!env.TALOS_VAULT){
    const settings=store.studio(workspace())
    const selected=settings.get('vault-path')
    if(typeof selected==='string')process.env.TALOS_VAULT=selected
    else if(settings.get('local-vault')===true)process.env.TALOS_VAULT=join(home,'StudioVault')
  }
  return store
}

function config(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    throw new Fault('CONFIG_UNREADABLE')
  }
}

async function main([command, ...args]: string[]) {
  if(command==='stop'||command==='status'){
    if(args.length)throw new Fault('USAGE')
    return console.log(JSON.stringify(await (await import('./desktop.ts')).control(stateHome(),command==='stop')))
  }
  if(command==='setup'){
    if(args.length>1)throw new Fault('USAGE')
    const store=openStore()
    try{
      const settings=store.studio(workspace())
      if(args[0]){assertSeparateWorkspace(args[0]);settings.save('vault-path',args[0])}
      settings.save('onboarding',false)
    }finally{store.close()}
    return console.log('Setup saved. Launch talos start --open to continue.')
  }
  if(command==='desktop'){
    if(args.length)throw new Fault('USAGE')
    const store=openStore()
    try{
      if(store.studio(workspace()).get('background')===true)args.push('--background')
    }finally{store.close()}
    args.push('--open')
    command='start'
  }
  if (command === 'start') command = 'studio'
  if (command === 'memory') command = 'brain'
  if (command === 'mcp') { command = 'brain'; args.unshift('mcp') }
  if (!command || command === '--help' || command === 'help') return console.log(help)
  if (command === 'policies' && !args.length) return console.log(JSON.stringify(routes.map(r => ({
    ...r, classification: decision(r,r.auth,'single'), enabled: policyFor(r.adapter,r.provider).rule === r && policyFor(r.adapter,r.provider).enabled,
  })), null, 2))
  if (command === 'doctor' && !args.length) return console.log(JSON.stringify(doctor(), null, 2))
  if (command === 'backup' || command === 'restore') {
    if (args.length !== (command === 'backup' ? 1 : 2)) throw new Fault('USAGE')
    try {
      const result = command === 'backup' ? await backup(stateHome(), args[0]!, env.TALOS_VAULT)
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
    const raw = env.TALOS_COMMUNITY
    if (!raw) return genericAcp()
    try { return communityAdapter(JSON.parse(raw)) }
    catch (error) { throw error instanceof Fault ? error : new Fault('INVALID_CONFIG') }
  }
  const adapters = [mock, codex(), antigravity(), claude(), hermes(), external(), nativeProfile('kiro'), nativeProfile('copilot'), nativeProfile('opencode'), compatible(), managed()]
  if(command==='projects'){
    const store=openStore()
    try{
      const p=(await import('./projects.ts')).projects(store)
      const result=!args.length?p.list():args[0]==='track'&&args[1]?p.configure(config(args[1]),env.TALOS_VAULT??''):
        args[0]==='progress'?p.timeline():args[0]==='recover'?await p.recover():
        args[0]==='handover'&&args[1]?p.handover(store.agent(args[1])):undefined
      if(result===undefined) throw new Fault('USAGE')
      return console.log(JSON.stringify(result,null,2))
    }finally{store.close()}
  }
  if((command==='route'||command==='inventory') && args.length){
    const store=openStore()
    try{
      const {candidates,inventory}=await import('./inventory.ts')
      return console.log(JSON.stringify(command==='route'?candidates(store,args):inventory(store,args[0]!),null,2))
    }finally{store.close()}
  }
  if(command==='profiles'){
    const store=openStore()
    try{
      const manager=(await import('./profiles.ts')).accounts(store)
      if(args[0]==='check'&&args[1]) await new Core(store,adapters).inspect(args[1])
      else if(args.length===1) manager.change(config(args[0]!))
      else if(args.length) throw new Fault('USAGE')
      return console.log(JSON.stringify(manager.view(),null,2))
    }finally{store.close()}
  }
  if (command === 'studio') {
    const browser=args.includes('--open')
    const work=args.filter(x=>x!=='--open'&&x!=='--background')
    if(work.length>1)throw new Fault('USAGE')
    const desktop=await import('./desktop.ts')
    if(args.includes('--background')){
      if(browser&&!work.length&&(await desktop.control(stateHome(),false,true)).running)return console.log('Reopened the running TALOS Studio workspace.')
      return desktop.background(work[0],browser)
    }
    if(work[0])process.chdir(work[0])
    const home=stateHome()
    const store=openStore(home)
    try{
      if(work.length&&(await desktop.control(home)).running)throw new Fault('SESSION_BUSY')
      await desktop.launch(home,store,adapters,browser)
    }
    finally{store.close()}
    return
  }
  const arity = new Map(Object.entries({
    capabilities: args.length === 3 ? 3 : 2, resume: 2, stream: 2, register: 1, agents: 0, run: 2, tasks: 0, task: 1, events: 1, recover: 0,
  }))
  if (command !== 'brain' && command !== 'flow' && arity.get(command) !== args.length) throw new Fault('USAGE')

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
    // openStore also resolves the saved workspace vault. Check it before native discovery.
    if (env.TALOS_VAULT && ['run', 'resume', 'stream', 'register', 'capabilities'].includes(command)) {
      assertSeparateWorkspace(env.TALOS_VAULT)
    }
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
        if (env.TALOS_VAULT && env.TALOS_READERS) {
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
