import { env } from '../config.ts'
import { verifyBinary } from './identity.ts'
import { z } from 'zod'
import { Fault } from '../contract.ts'
import { acpAdapter } from './acp.ts'
import type { Launch } from './process.ts'

// Local operator configuration only. Agent registrations can select a named
// profile, never a command line, a working directory or an environment.
export function localCommand(provider: string): Launch {
  if (!/^[a-z][a-z0-9_]{0,47}$/.test(provider)) throw new Fault('UNSUPPORTED_PROVIDER')
  const raw = env['TALOS_ACP_' + provider.toUpperCase()]
  if (!raw) throw new Fault('PROVIDER_UNCONFIGURED')
  try {
    const [file, ...args] = z.tuple([z.string().min(1)], z.string()).parse(JSON.parse(raw))
    if (provider !== 'custom' || args.length > 1 || (args.length && args[0] !== 'acp')) throw new Fault('INVALID_CONFIG')
    const identity = z.string().regex(/^(?:talos|heph)-[a-z0-9-]{1,48}$/).parse(env.TALOS_ACP_CUSTOM_ID)
    if (/freebuff/i.test(identity)) throw new Fault('INVALID_CONFIG')
    return { file: verifyBinary(file, env.TALOS_ACP_CUSTOM_SHA256 ?? '', [identity]), args, identity }
  } catch (error) { throw error instanceof Fault ? error : new Fault('INVALID_CONFIG') }
}

export function genericAcp() {
  return acpAdapter('acp', localCommand)
}
