import { env } from '../config.ts'
import { readFileSync } from 'node:fs'
import { Fault, type Adapter } from '../contract.ts'
import { openVault, permitted } from '../brain/commands.ts'
import { assertSeparateWorkspace } from '../brain/files.ts'
import type { Store } from '../store.ts'
import { runFlow } from './engine.ts'
import { plan, summary } from './model.ts'

function configuration(path: string) {
  try { return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as unknown }
  catch { throw new Fault('CONFIG_UNREADABLE') }
}

// A small unambiguous grammar keeps role selection out of the model's hands.
export function assignment(request: string) {
  const match = /^ask ([\w-]+) with ([\w-]+) as advisor to (.+)$/is.exec(request.trim())
  if (!match) throw new Fault('USAGE')
  return plan({ steps: [{ id: 'work', agent: match[1], advisor: match[2], instruction: match[3] }] })
}

export async function flowCommand(store: Store, adapters: Adapter[], args: string[], signal: AbortSignal) {
  const [verb = '', value = '', path = ''] = args
  const arity = new Map(Object.entries({ run: 2, ask: 2, retry: 3, show: 2, cancel: 2, list: 1 }))
  if (arity.get(verb) !== args.length) throw new Fault('USAGE')
  if (verb === 'list') return store.flows()
  if (verb === 'show') return summary(store.flow(value))
  if (verb === 'cancel') return store.cancelFlow(value)
  if (env.TALOS_VAULT) assertSeparateWorkspace(env.TALOS_VAULT)
  const config = verb === 'ask' ? assignment(value) : plan(configuration(verb === 'retry' ? path : value))
  const vault = config.sharedMemory ? openVault() : undefined
  try {
    const allowed = permitted(store)
    const result = await runFlow(store, adapters, config, {
      signal,
      onStart: workflowId => console.error(JSON.stringify({ workflowId })),
      ...(vault && { memory: { allowed, reader: vault.reader(allowed, true) } }),
      ...(verb === 'retry' && { retryOf: value }),
    })
    if (result.state !== 'succeeded') process.exitCode = result.state === 'cancelled' ? 130 : 1
    return result
  } finally { vault?.close() }
}
