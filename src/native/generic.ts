import { isAbsolute } from 'node:path'
import { z } from 'zod'
import { Fault } from '../contract.ts'
import { acpAdapter } from './acp.ts'
import type { Launch } from './process.ts'

// Local operator configuration only. Agent registrations can select a named
// profile, never a command line, a working directory or an environment.
export function localCommand(provider: string): Launch {
  if (!/^[a-z][a-z0-9_]{0,47}$/.test(provider)) throw new Fault('UNSUPPORTED_PROVIDER')
  const raw = process.env['HEPHAESTUS_ACP_' + provider.toUpperCase()]
  if (!raw) throw new Fault('PROVIDER_UNCONFIGURED')
  try {
    const [file, ...args] = z.tuple([z.string().min(1)], z.string()).parse(JSON.parse(raw))
    if (!isAbsolute(file) || (process.platform === 'win32' && !/\.exe$/i.test(file)) ||
        args.some(a => /^(--dangerously-|--accept-hooks|--yolo|--skip-permissions|--auto-approve)/i.test(a))) {
      throw new Fault('INVALID_CONFIG')
    }
    return { file, args }
  } catch { throw new Fault('INVALID_CONFIG') }
}

export function genericAcp() {
  return acpAdapter('acp', localCommand)
}
