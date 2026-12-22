import type { Actions, ChatEvent, State } from '../actions.ts'
export type { State, Report } from '../actions.ts'
export type Props = { state: State, refresh: () => Promise<void>, notify: (message: string) => void }
export type Page = 'Chat' | 'Agents' | 'Workflows' | 'Memory' | 'Runs' | 'Workspace' | 'Permissions' | 'Settings'

const token = location.hash.slice(1) || sessionStorage.getItem('key') || ''
if (location.hash) {
  history.replaceState(null, '', '/')
  sessionStorage.setItem('key', token)
}

export function message(error: unknown) {
  const code = error instanceof Error ? error.message : ''
  const explanations: Record<string, string> = {
    PENDING_REVIEW: 'Execution held for provider policy review. Check the catalogue.',
    PROHIBITED: 'This mechanism is prohibited.',
    POLICY_CHANGED: 'Provider review expired or changed.',
    PERMIT_REQUIRED: 'Review the policy and set the exact launcher permit before connecting.',
    RESOURCE_LIMIT: 'A configured resource limit was reached.',
    INTEGRITY_FAILED: 'Executable digest or peer identity mismatch.',
    SESSION_BUSY: 'A session is busy. Wait for it to finish or stop it in Runs.',
    SESSION_UNAVAILABLE: 'This agent cannot resume that session. Start a new conversation.',
    INVALID_FLOW: 'Check step assignments, dependencies and independent reviewer roles.',
    INVALID_CONFIG: 'Check names, values and advisor relationships.',
    QUOTA_EXHAUSTED: 'This provider reports exhausted quota. Try again when it resets.',
    MEMORY_CONFLICT: 'The note changed. Reload it before reviewing your edit.',
    VAULT_REQUIRED: 'Set TALOS_VAULT to a separate directory and restart Studio.',
    DUPLICATE_NAME: 'That agent name is already in use.',
    PERMISSION_DENIED: 'Permission denied. Check agent policies and memory grants.',
    UNSAFE_PATH: 'Check the note ID and workspace paths.',
    GIT_UNAVAILABLE: 'Git unavailable, no repository or the diff exceeds 1 MiB.',
    AUTH_REQUIRED: 'Check sign-in in the native client or provider profile.',
    PROVIDER_UNCONFIGURED: 'Configure this profile in your launch environment first.',
    STUDIO_LOCKED: 'Open the private link printed by the current Studio process.',
  }
  return explanations[code] ?? (/^[A-Z_]+$/.test(code) ? code.replaceAll('_', ' ') : 'Studio disconnected. Check the local process.')
}

async function request(action: string, input: unknown) {
  const res = await fetch('/api/' + action, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (res.status === 403) throw Error('STUDIO_LOCKED')
  if (res.status === 429) throw Error('SESSION_BUSY')
  if (!res.ok) throw Error((await res.json()).error)
  return res
}

export async function api<K extends keyof Actions>(key: K, data: unknown = {}): Promise<Awaited<ReturnType<Actions[K]>>> {
  return (await request(key, data)).json()
}

export async function stream(data: unknown, receive: (packet: ChatEvent) => void) {
  const response = await request('chat', data)
  let pending = ''
  let complete = false
  for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) {
    pending += chunk
    const lines = pending.split('\n')
    pending = lines.pop()!
    for (const line of lines) {
      const packet = JSON.parse(line)
      if (packet.error) throw Error(packet.error)
      if (packet.result) complete = true
      receive(packet)
    }
  }
  if (!complete) throw Error('INCOMPLETE_TURN')
}
