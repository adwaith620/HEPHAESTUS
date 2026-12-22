import { env } from '../config.ts'
import { describe } from '../sdk.ts'
import { existsSync } from 'node:fs'
import { localOpenCodeEnvironment, nativeProfiles } from '../native/catalogue.ts'
import { resolveNative } from '../native/process.ts'
import { authorize, decision, policyFor, routes, type Manifest } from '../policy.ts'
import { profile } from '../providers/managed.ts'
import { safeCode, type Adapter, type Agent } from '../contract.ts'

const native = ['codex', 'agy', 'hermes', 'claude', 'kiro-cli', 'opencode', 'copilot'] as const
function detected(rule: Manifest) {
  if (rule.adapter === 'mock') return 'Built in'
  if (rule.adapter === 'managed') return 'Server not probed'
  if (rule.provider === 'custom') return 'Verify on discovery'
  const name = native.find((n) => n === rule.runtime)
  if (!name) return 'Unknown'
  try {
    const override =
      Object.hasOwn(nativeProfiles, rule.adapter) &&
      env['TALOS_' + rule.adapter.toUpperCase() + '_FILE']
    const file = override || resolveNative(name)
    if (!existsSync(file) || /copilot-shim/i.test(file)) return 'Not detected'
    return 'Executable found'
  } catch {
    return 'Not detected'
  }
}

// Registry package IDs are never used as executable names. Only check
// locally reviewed mappings. Finding the runtime does not attest the package.
export function runtimeHint(id: string) {
  const mapping = new Map([
    ['kiro', 'kiro-cli'],
    ['github-copilot-cli', 'copilot'],
    ['opencode', 'opencode'],
    ['antigravity-acp', 'agy'],
    ['claude-acp', 'claude'],
    ['codex-acp', 'codex'],
  ])
  const name = native.find((n) => n === mapping.get(id))
  if (!name) return 'Installation unknown'
  try {
    const path = resolveNative(name)
    if (existsSync(path) && !/copilot-shim/i.test(path)) return 'Related runtime found'
  } catch {
    /* No local executable. */
  }
  return 'Runtime not detected'
}

export function catalogue(adapters: Adapter[], agents: Agent[]) {
  return routes.map((rule) => {
    const { adapter, provider } = rule
    const policy = policyFor(adapter, provider)
    const installed = detected(rule)
    let reason: string | null = policy.reason
    if (!reason && policy.rule !== rule) reason = 'Select this authentication method in the launcher'
    if (!reason && !adapters.some((a) => a.key === adapter)) reason = 'Adapter unavailable'
    if (!reason && installed === 'Not detected') reason = 'Native executable missing'
    if (!reason) {
      try {
        authorize(adapter, provider)
        if (adapter === 'opencode' && provider === 'llamacpp') localOpenCodeEnvironment()
      } catch (error) {
        reason = safeCode(error, 'INVALID_CONFIG')
      }
    }
    const configured = agents.filter(
      (a) => a.adapter === adapter && a.provider === provider && (!a.auth || a.auth === rule.auth),
    ).length
    const metadata = describe(rule)
    let detail = ''
    if (adapter === 'managed') {
      try {
        const { cfg } = profile(provider)
        detail = [
          cfg.display,
          cfg.discovery === 'configured' ? 'Configured models' : 'Filtered live inventory',
          cfg.streaming ? 'Streaming' : 'Single response',
          cfg.json ? 'JSON object' : 'Text',
          cfg.tools.join(', '),
          cfg.contextBytes + ' byte context',
        ]
          .filter(Boolean)
          .join(' · ')
      } catch (error) {
        detail = 'Profile missing or invalid'
        reason ??= safeCode(error, 'INVALID_CONFIG')
      }
    }
    const category =
      adapter === 'managed'
        ? ['openai', 'private'].includes(provider)
          ? 'API'
          : 'Local'
        : adapter === 'mock'
          ? 'Offline'
          : adapter === 'hermes'
            ? 'General purpose'
            : adapter === 'acp'
              ? provider === 'custom'
                ? 'Community'
                : 'ACP'
              : adapter === 'openai-compatible'
                ? 'API'
                : 'Native'
    return {
      ...rule,
      classification: decision(rule, rule.auth, 'single'),
      features: metadata.features,
      category,
      active: !reason,
      configured,
      detail,
      installed,
      reason,
    }
  })
}
