import { Fault } from '../contract.ts'
import { acpAdapter } from './acp.ts'
import { verifyBinary } from './identity.ts'
import { resolveNative } from './process.ts'
import { lstatSync, realpathSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { homedir } from 'node:os'
import { localOpenCodeModel } from '../policy.ts'
import { profile } from '../providers/managed.ts'

export const nativeProfiles = {
  kiro: { binary: 'kiro-cli', provider: 'aws', args: ['acp', '--agent-engine=v3', '--workspace-trust=untrusted'] },
  copilot: { binary: 'copilot', provider: 'github', args: ['--acp', '--stdio'] },
  opencode: { binary: 'opencode', provider: 'ollama', args: ['acp'] },
} as const

// Keep the local-only preset separate from existing OpenCode providers,
// credentials, plugins and sessions. Only one model may be used for all turns.
export function localOpenCodeEnvironment() {
  const root = process.env.HEPHAESTUS_OPENCODE_LOCAL_HOME
  if (
    !root ||
    !isAbsolute(root) ||
    !lstatSync(root, { throwIfNoEntry: false })?.isDirectory() ||
    realpathSync.native(root) === realpathSync.native(homedir())
  )
    throw new Fault('UNSAFE_PATH')
  const { cfg, endpoint } = profile('llamacpp')
  const ids = Object.keys(cfg.models)
  const id = ids[0]
  if (!id || ids.length !== 1 || !localOpenCodeModel('llamacpp', 'llamacpp/' + id) || cfg.models[id]?.length)
    throw new Fault('INVALID_CONFIG')
  const model = 'llamacpp/' + id
  const config = {
    enabled_providers: ['llamacpp'],
    model,
    small_model: model,
    default_agent: 'plan',
    permission: { '*': 'deny' },
    share: 'disabled',
    autoupdate: false,
    provider: {
      llamacpp: {
        npm: '@ai-sdk/openai-compatible',
        name: 'Local llama.cpp',
        options: { baseURL: endpoint.url },
        models: { [id]: { name: id } },
      },
    },
  }
  return {
    HOME: root,
    USERPROFILE: root,
    XDG_DATA_HOME: join(root, 'data'),
    XDG_CONFIG_HOME: join(root, 'config'),
    XDG_CACHE_HOME: join(root, 'cache'),
    XDG_STATE_HOME: join(root, 'state'),
    OPENCODE_DISABLE_PROJECT_CONFIG: 'true',
    OPENCODE_DISABLE_AUTOUPDATE: 'true',
    OPENCODE_DISABLE_MODELS_FETCH: 'true',
    OPENCODE_DISABLE_CLAUDE_CODE: 'true',
    OPENCODE_CONFIG_CONTENT: JSON.stringify(config),
  }
}

export function nativeProfile(key: keyof typeof nativeProfiles) {
  const { binary, provider, args } = nativeProfiles[key]
  return acpAdapter(key, (name) => {
    const local = key === 'opencode' && name === 'llamacpp'
    if (!local && provider !== name) throw new Fault('UNSUPPORTED_PROVIDER')
    const prefix = 'HEPHAESTUS_' + key.toUpperCase()
    const file = process.env[prefix + '_FILE'] ?? resolveNative(binary)
    if (/copilot-shim/i.test(file)) throw new Fault('NATIVE_MISSING')
    const identity = process.env[prefix + '_ID'] ?? (local ? 'OpenCode' : binary)
    if (!/^[\w .-]{1,80}$/.test(identity)) throw new Fault('INVALID_CONFIG')
    return {
      file: verifyBinary(file, process.env[prefix + '_SHA256'] ?? '', [binary]),
      args: local ? ['acp', '--pure'] : [...args],
      identity,
      ...(local && { env: localOpenCodeEnvironment() }),
    }
  })
}
