import { memoryIntent } from './intent.ts'
import { projects } from '../projects.ts'
import { bindAccount } from '../profiles.ts'
import { accountContext } from '../config.ts'
import { env } from '../config.ts'
import { workspace } from '../flow/model.ts'
import { authorizeAgent } from '../policy.ts'
import { randomBytes } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { Fault, type Agent } from '../contract.ts'
import type { Store } from '../store.ts'
import { readText } from './files.ts'
import { project } from './model.ts'
import { Vault, type Preview } from './vault.ts'

// Quote line breaks, terminal escape sequences and bidirectional controls. No
// approval text may be supplied by a pipe, a file, an environment variable or MCP.
function display(value: string) {
  return JSON.stringify(value).replace(/[\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g,
    char => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'))
}

async function confirm(preview: Preview) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return false
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  const challenge = 'approve ' + randomBytes(4).toString('hex')
  try {
    console.log('Vault', display(preview.vault))
    console.log(preview.action, preview.id, 'revision', preview.revision, 'source', preview.target)
    for (const [label, text] of [['Current', preview.before], ['Proposed', preview.after]] as const) {
      console.log(label)
      if (text === null) console.log('(absent)')
      else for (const line of text.split('\n')) console.log('  ' + display(line))
    }
    const result = await terminal.question('Type "' + challenge + '" to save this exact change, or Enter to cancel. ',
      { signal: AbortSignal.timeout(120000) })
    return result === challenge
  } catch { return false }
  finally { terminal.close() }
}

export function permitted(store: Store) {
  const names = new Set((env.TALOS_READERS ?? '').split(',').map(s => s.trim().toLowerCase()))
  return store.agents().filter(agent => agent.memory !== 'off' && (!agent.here || agent.bound === workspace()) &&
    names.has(agent.name.toLowerCase())).map(agent => agent.id)
}

export function openVault() {
  return new Vault(env.TALOS_VAULT ?? '')
}

function resolveScope(scope: string, store: Store) {
  if (scope === 'global' || scope === 'private') return scope
  if (scope === 'project') return project()
  if (scope.startsWith('agent:')) return 'agent:' + store.agent(scope.slice(6)).id
  throw new Fault('INVALID_MEMORY')
}

export async function command(store: Store, args: string[]) {
  if(args.length===1 && args[0]?.includes(' ')){
    const intent=memoryIntent(args[0])
    if(!intent)throw new Fault('USAGE')
    if(intent.type==='progress'){
      const p=projects(store)
      console.log(JSON.stringify({project:p.current(),latest:p.timeline(1)[0]}))
      return
    }
    const vault=openVault()
    try{
      if(intent.type==='put'){
        const {id,update,body}=intent
        const prior=vault.history(id).at(-1)?.note
        if(update!==!!prior)throw new Fault('MEMORY_CONFLICT')
        const category=prior?.category??intent.category
        const scope=prior?.scope??resolveScope(intent.scope,store)
        console.log(await vault.change({action:'put',id,note:{category,scope,body}},confirm))
      }else if(intent.type==='forget')console.log(await vault.change({action:'forget',id:intent.id},confirm))
      else console.log(JSON.stringify(vault.catalog().filter(e=>!e.pending&&e.note&&
        (intent.type==='preferences'?e.note.category==='preference':e.note.scope===project()))))
    }finally{vault.close()}
    return
  }
  const [verb = '', id = '', value = '', scope = '', file = ''] = args
  const arity = new Map(Object.entries({
    put: 5, forget: 2, adopt: 2, history: 2, rollback: 3, recover: 2, search: 3, read: 3, mcp: 2,
  }))
  if (arity.get(verb) !== args.length) throw new Fault('USAGE')
  const vault = openVault()
  try {
    let result: unknown
    if (verb === 'search' || verb === 'read' || verb === 'mcp') {
      const agent: Agent = store.agent(id)
      const check=()=>authorizeAgent(agent, 'single')
      if(agent.account)accountContext.run(bindAccount(store,agent.account,agent.adapter,agent.provider),check)
      else check()
      const allowed = permitted(store)
      if (!allowed.includes(agent.id)) throw new Fault('PERMISSION_DENIED')
      const reader = vault.reader(allowed)
      if (verb === 'mcp') return await (await import('./mcp.ts')).serve(reader, agent)
      result = reader[verb](agent, value)
    } else if (verb === 'history') result = vault.history(id)
    else if (verb === 'recover') result = vault.recover(id)
    else {
      const input = verb === 'put' ? {
        action: verb, id, note: { category: value, scope: resolveScope(scope, store), body: readText(file) },
      } : verb === 'rollback' ? { action: verb, id, target: Number(value) } : { action: verb, id }
      result = await vault.change(input, confirm)
    }
    console.log(JSON.stringify(result, null, 2))
  } finally { vault.close() }
}
