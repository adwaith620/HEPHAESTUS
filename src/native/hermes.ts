import { Fault, type Adapter } from '../contract.ts'
import { acpAdapter } from './acp.ts'
import { resolveNative, type Launch } from './process.ts'

export function hermes(launch?: Launch): Adapter {
  return acpAdapter('hermes', provider => {
    if (provider !== 'configured') throw new Fault('UNSUPPORTED_PROVIDER')
    // Hermes owns the active profile, model namespace, credentials and approval policy.
    return launch ?? { file: resolveNative('hermes'), args: ['acp'], startupMs: 90000 }
  })
}
