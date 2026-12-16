import { Fault, type Adapter } from '../contract.ts'
import { acpAdapter } from './acp.ts'
import { resolveNative, type Launch } from './process.ts'

export function antigravity(launch?: Launch): Adapter {
  return acpAdapter('antigravity', provider => {
    if (provider !== 'google') throw new Fault('UNSUPPORTED_PROVIDER')
    return launch ?? { file: resolveNative('agy'), args: ['acp', '--sandbox'] }
  })
}
