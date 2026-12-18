import { endpoints, routedModel } from './providers/endpoints.ts'
import { z } from 'zod'
import { Fault, type Agent } from './contract.ts'

export const status = z.enum([
  'VERIFIED_PERMITTED',
  'VERIFIED_CONDITIONAL',
  'PENDING_REVIEW',
  'POLICY_CHANGED',
  'PROHIBITED',
])
export const maturity = z.enum([
  'DISCOVERED',
  'DOCUMENTED',
  'IMPLEMENTED',
  'MOCK_TESTED',
  'LIVE_TESTED',
  'PRODUCTION_VALIDATED',
])
const mode = z.enum(['single', 'workflow'])
const text = z.string().min(1)
export const manifest = z.strictObject({
  version: z.literal(1),
  adapter: text,
  provider: text,
  display: text,
  runtime: text,
  mechanism: text,
  auth: text,
  plan: text,
  uses: text,
  modes: z.array(mode),
  prohibited: z.array(text),
  restrictions: text,
  terms: z.url({ protocol: /^https$/ }),
  docs: z.url({ protocol: /^https$/ }),
  reviewed: z.iso.date(),
  expires: z.iso.date().nullable(),
  classification: status,
  evidence: text,
  uncertainty: text,
  controls: z.array(text).min(1),
  maturity,
})
export type Manifest = z.infer<typeof manifest>
type Mode = z.infer<typeof mode>
const project = 'https://github.com/adwaith620/HEPHAESTUS'
const acp = 'https://agentclientprotocol.com/protocol/initialization'
const services = 'https://openai.com/policies/services-agreement/'
const pending = 'PENDING_REVIEW'
const conditional = 'VERIFIED_CONDITIONAL'

function route(
  adapter: string,
  provider: string,
  display: string,
  runtime: string,
  mechanism: string,
  auth: string,
  plan: string,
  terms: string,
  docs: string,
  evidence: string,
  classification: Manifest['classification'] = conditional,
  grade: Manifest['maturity'] = 'MOCK_TESTED',
  modes: Mode[] = ['single', 'workflow'],
): Manifest {
  const offline = adapter === 'mock'
  const enabled = classification.startsWith('VERIFIED_')
  return manifest.parse({
    version: 1,
    adapter,
    provider,
    display,
    runtime,
    mechanism,
    auth,
    plan,
    terms,
    docs,
    evidence,
    reviewed:
      provider === 'llamacpp' || (adapter === 'managed' && provider === 'custom') ? '2026-12-18' : '2026-12-17',
    expires: offline ? null : '2027-03-17',
    classification,
    maturity: grade,
    uses: offline ? 'Offline test receipts' : 'Operator-directed software development only',
    modes: enabled ? modes : [],
    prohibited: ['credential export', 'proxying subscriptions', 'pooling', 'quota evasion'],
    restrictions: offline ? 'Synthetic data only' : evidence,
    uncertainty: offline
      ? 'No inference'
      : enabled
        ? 'Operator must verify entitlements, local settings, licenses and organization rules.'
        : 'Upstream authorization or mechanism unresolved.',
    controls: offline
      ? ['No network']
      : ['Exact profile and mode', 'Operator declaration', 'No automatic fallback'],
  })
}

const profiles = [
  route(
    'mock',
    'offline',
    'Offline mock',
    'Node',
    'Built in',
    'none',
    'none',
    project + '/blob/main/LICENSE',
    project,
    'Offline only',
    'VERIFIED_PERMITTED',
  ),
  route(
    'codex',
    'openai',
    'Codex',
    'codex',
    'App Server',
    'chatgpt',
    'Individual Codex entitlement',
    'https://openai.com/policies/terms-of-use/',
    'https://developers.openai.com/codex/app-server/',
    'Use the native sign-in and read-only harness for your own work. No shared service.',
    conditional,
    'LIVE_TESTED',
  ),
  route(
    'codex',
    'openai',
    'Codex',
    'codex',
    'App Server',
    'apiKey',
    'API customer',
    services,
    'https://developers.openai.com/codex/auth/',
    'Direct OpenAI account in the official CLI. Check project budgets.',
  ),
  route(
    'antigravity',
    'google',
    'Antigravity',
    'agy',
    'ACP',
    'native',
    'Eligible individual account',
    'https://antigravity.google/terms',
    'https://antigravity.google/docs/cli/acp/',
    'Use the intact CLI for supervised coding only. No external inference loop or delegation.',
    conditional,
    'LIVE_TESTED',
    ['single'],
  ),
  route(
    'claude',
    'configured',
    'Claude Code',
    'claude',
    'CLI',
    'apiKey',
    'Anthropic Console',
    'https://www.anthropic.com/legal/commercial-terms',
    'https://code.claude.com/docs/en/legal-and-compliance',
    'Direct customer API key and Claude models only. No third-party login, gateway or account sharing.',
  ),
  route(
    'claude',
    'freellm',
    'Claude Code via FreeLLMAPI',
    'claude',
    'Gateway',
    'gateway',
    'Unverified',
    'https://code.claude.com/docs/en/legal-and-compliance',
    'https://code.claude.com/docs/en/llm-gateway',
    'Non-Claude routing lacks vendor support. No verified upstream permission.',
    pending,
  ),
  route(
    'hermes',
    'configured',
    'Hermes Agent',
    'hermes',
    'ACP',
    'native',
    'Unknown upstream',
    'https://github.com/NousResearch/hermes-agent',
    'https://hermes-agent.nousresearch.com/docs/user-guide/features/acp/',
    'Native profile can select unresolved upstream routes. Verify the inference backend separately.',
    pending,
  ),
  route(
    'openai-compatible',
    'freellm',
    'FreeLLMAPI',
    'Gateway',
    'Chat Completions',
    'gateway',
    'Unknown upstream',
    'https://github.com/tashfeenahmed/freellmapi',
    'https://github.com/tashfeenahmed/freellmapi',
    'Gateway compatibility does not establish rights to its upstream services.',
    pending,
  ),
  route(
    'acp',
    'opencode',
    'OpenCode',
    'opencode',
    'ACP',
    'native',
    'Unknown upstream',
    'https://github.com/anomalyco/opencode',
    'https://opencode.ai/docs/acp/',
    'Verify the upstream independently. Dynamic provider routing remains unreviewed.',
    pending,
  ),
  route(
    'acp',
    'custom',
    'Owner-operated ACP',
    'Pinned binary',
    'ACP',
    'local',
    'Owner-operated offline software',
    project + '/blob/main/SECURITY.md',
    acp,
    'Only your reviewed local implementation and licensed local models. No relays or external services.',
  ),
  route(
    'kiro',
    'aws',
    'Kiro',
    'kiro-cli',
    'ACP',
    'native',
    'Eligible Kiro subscription',
    'https://kiro.dev/docs/billing/related-questions/',
    'https://kiro.dev/docs/cli/acp/',
    'Software development only. Require 3.9+ with V3 untrusted workspace support and legacy auto-upgrades disabled.',
  ),
  route(
    'copilot',
    'github',
    'GitHub Copilot',
    'copilot',
    'ACP',
    'native',
    'Copilot CLI entitlement',
    'https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features',
    'https://docs.github.com/en/copilot/reference/acp-server',
    'Official authenticated CLI only. No BYOK, VS Code shim, network listener or organization policy override.',
  ),
  route(
    'opencode',
    'llamacpp',
    'OpenCode with llama.cpp',
    'opencode',
    'ACP',
    'local',
    'Licensed local weights',
    'https://github.com/anomalyco/opencode/blob/dev/LICENSE',
    'https://opencode.ai/v1/docs/providers/#llamacpp',
    'Dedicated local OpenCode home, plan mode and a single loopback llama-server model. No external providers.',
    conditional,
    'LIVE_TESTED',
  ),
  route(
    'managed',
    'llamacpp',
    'llama.cpp',
    'llama-server',
    'Chat Completions',
    'local',
    'Licensed local weights',
    'https://github.com/ggml-org/llama.cpp/blob/master/LICENSE',
    'https://github.com/ggml-org/llama.cpp/tree/master/tools/server',
    'Operator-owned local llama-server only. Check listener ownership, weight provenance and license.',
    conditional,
    'LIVE_TESTED',
  ),
  route(
    'opencode',
    'ollama',
    'OpenCode with Ollama',
    'opencode',
    'ACP',
    'local',
    'Licensed local weights',
    'https://github.com/ollama/ollama/blob/main/LICENSE',
    'https://opencode.ai/docs/models/',
    'Verify a local-only native Ollama configuration. No remote fallback, plugins or cloud models.',
  ),
  route(
    'managed',
    'ollama',
    'Ollama',
    'Local server',
    'Chat Completions',
    'local',
    'Licensed local weights',
    'https://github.com/ollama/ollama/blob/main/LICENSE',
    'https://docs.ollama.com/api/openai-compatibility',
    'Owner-operated loopback server, local models only. Disable cloud routing.',
  ),
  route(
    'managed',
    'lmstudio',
    'LM Studio',
    'Local server',
    'Chat Completions',
    'local',
    'Licensed local weights',
    'https://lmstudio.ai/terms',
    'https://lmstudio.ai/docs/developer/openai-compat',
    'Published local interface only. No redistribution, hosting or external upstream.',
  ),
  route(
    'managed',
    'custom',
    'Private inference',
    'Owner server',
    'Chat Completions',
    'local',
    'Owner-operated server',
    project + '/blob/main/SECURITY.md',
    project + '/blob/main/docs/ecosystem.md',
    'Own local inference process only. No relays or third-party services. Live test used llama.cpp on loopback.',
    conditional,
    'LIVE_TESTED',
  ),
  route(
    'managed',
    'private',
    'Private HTTPS inference',
    'Owner server',
    'Chat Completions',
    'bearer',
    'Owner-operated server',
    project + '/blob/main/SECURITY.md',
    project + '/blob/main/docs/ecosystem.md',
    'Owner-operated HTTPS inference only. Dedicated host and key, no relays.',
  ),
  route(
    'managed',
    'openai',
    'OpenAI API',
    'OpenAI API',
    'Chat Completions',
    'apiKey',
    'Direct API billing',
    services,
    'https://platform.openai.com/docs/api-reference/chat/create',
    'Direct API key, authorized models and budgets. No subscription credentials.',
  ),
  route(
    'acp',
    'proxy',
    'Subscription proxy',
    'None',
    'Unsupported',
    'extracted',
    'None',
    'https://antigravity.google/terms',
    acp,
    'Exporting native credentials or proxying individual entitlements is forbidden.',
    'PROHIBITED',
    'DOCUMENTED',
  ),
]

// Preserve the stateless API adapter for known, fixed origins only.
export const routes = [
  ...profiles,
  ...profiles
    .filter((r) => r.adapter === 'managed' && Object.hasOwn(endpoints, r.provider))
    .map((r) => manifest.parse({ ...r, adapter: 'openai-compatible', display: r.display + ' (stateless)' })),
]

export function decision(raw: unknown, auth: string, use: Mode, date = new Date().toISOString().slice(0, 10)) {
  const rule = manifest.parse(raw)
  if (rule.classification === 'PROHIBITED') return 'PROHIBITED'
  if (date < rule.reviewed || (rule.expires && date >= rule.expires)) return 'POLICY_CHANGED'
  if (!rule.classification.startsWith('VERIFIED_')) return rule.classification
  if (rule.auth !== auth || !rule.modes.includes(use)) return 'PENDING_REVIEW'
  return rule.classification
}

// The environment belongs to the trusted launcher. A declaration narrows a reviewed
// path. It cannot create a rule, change an endpoint or grant an unknown provider.
function grants() {
  return new Set((process.env.HEPHAESTUS_PERMITS ?? '').split(',').map((v) => v.trim()))
}
export function policyFor(adapter: string, provider: string, use: Mode = 'single') {
  const matches = routes.filter((r) => r.adapter === adapter && r.provider === provider)
  const allowed = grants()
  const token = (r: Manifest) => [adapter, provider, r.auth, use].join('/')
  const choices = matches.filter((r) => allowed.has(token(r)))
  const rule = choices[0] ?? matches[0]
  if (!rule) return { rule: null, enabled: false, reason: 'PENDING_REVIEW' as const }
  const result = decision(rule, rule.auth, use)
  const enabled = result === 'VERIFIED_PERMITTED' || (result === conditional && choices.length === 1)
  return { rule, enabled, reason: enabled ? null : result === conditional ? ('PERMIT_REQUIRED' as const) : result }
}

export function authorizeAgent(agent: Agent, mode: Mode) {
  const rule = authorize(agent.adapter, agent.provider, mode, agent.model)
  if (agent.auth && agent.auth !== rule.auth) throw new Fault('AUTH_REQUIRED')
  return rule
}

export function localOpenCodeModel(provider: string, model: string) {
  if (!['ollama', 'llamacpp'].includes(provider) || !model.startsWith(provider + '/')) return false
  const id = model.slice(provider.length + 1)
  return /^[\w.:-]+$/.test(id) && !routedModel.test(id)
}

export function authorize(adapter: string, provider: string, use: Mode = 'single', model?: string) {
  const { rule, enabled, reason } = policyFor(adapter, provider, use)
  if (!enabled || !rule) {
    if (adapter === 'mock') throw new Fault('UNSUPPORTED_PROVIDER')
    throw new Fault(
      reason === 'POLICY_CHANGED' || reason === 'PROHIBITED' || reason === 'PERMIT_REQUIRED'
        ? reason
        : 'PENDING_REVIEW',
    )
  }
  if (adapter === 'openai-compatible') {
    const prefix = 'HEPHAESTUS_API_' + provider.toUpperCase()
    const url = process.env[prefix + '_URL']?.replace(/\/$/, '')
    if (!url || url !== endpoints[provider]) throw new Fault('INVALID_ENDPOINT')
    if (Boolean(process.env[prefix + '_KEY']?.trim()) !== (provider === 'openai')) throw new Fault('AUTH_REQUIRED')
    if (model && routedModel.test(model)) throw new Fault('PENDING_REVIEW')
  }
  if (adapter === 'opencode' && model && !localOpenCodeModel(provider, model)) {
    throw new Fault('PENDING_REVIEW')
  }
  if (adapter === 'claude') {
    if (
      process.env.ANTHROPIC_BASE_URL ||
      process.env.ANTHROPIC_AUTH_TOKEN ||
      !process.env.ANTHROPIC_API_KEY ||
      (model && !model.startsWith('claude-'))
    )
      throw new Fault('PENDING_REVIEW')
  }
  return rule
}
