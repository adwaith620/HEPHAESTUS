import { useState } from 'react'
import { Bot, Cable, LoaderCircle, MessageSquare, Plus, Save } from 'lucide-react'
import type { Capabilities } from '../../contract.ts'
import { api, message, type Props } from './api.ts'
import { AgentSelect, Modal } from './common.tsx'

const connections: Record<string, [string, string, string]> = {
  codex: ['Codex', 'openai', 'Sign in using the local Codex CLI. Studio uses App Server with read-only access.'],
  antigravity: [
    'Antigravity',
    'google',
    'Sign in through the native CLI. Studio starts agy acp with its terminal sandbox.',
  ],
  claude: [
    'Claude Code',
    'configured',
    'Use the native login and HEPHAESTUS_CLAUDE_MODELS, or an existing FreeLLMAPI gateway. Non-Claude routing lacks Anthropic support.',
  ],
  hermes: [
    'Hermes Agent',
    'configured',
    'Uses your current Hermes profile via ACP. Choose the full provider-qualified model ID.',
  ],
  'openai-compatible': [
    'OpenAI-compatible',
    'freellm',
    'Use a named server profile, for example freellm. Set HEPHAESTUS_API_FREELLM_URL and its _KEY in the launch environment.',
  ],
  acp: [
    'Generic ACP',
    'opencode',
    'Set HEPHAESTUS_ACP_OPENCODE or another named executable profile before starting Studio.',
  ],
  mock: ['Offline mock', 'offline', 'Local test receipts. No model, network or provider quota.'],
}

export function Connect({ state, refresh, notify, close }: Props & { close: () => void }) {
  const [name, rename] = useState('')
  const [adapter, set] = useState(state.adapters.find((a) => a !== 'mock') ?? 'mock')
  const [provider, profile] = useState(connections[adapter]![1])
  const [caps, catalog] = useState<Capabilities>()
  const [model, choose] = useState('')
  const [effort, level] = useState('')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  function reset() {
    catalog(undefined)
    choose('')
    level('')
    fail('')
  }
  async function discover(id?: string) {
    wait(true)
    fail('')
    level('')
    try {
      const info = await api('discover', { adapter, provider, model: id })
      catalog(info)
      choose(id ?? (info.models.length === 1 ? info.models[0]!.id : ''))
      if (!info.models.length) fail('No available models in this profile.')
    } catch (e) {
      reset()
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  async function register() {
    wait(true)
    fail('')
    try {
      await api('register', { name, adapter, provider, model, effort: effort || undefined })
      await refresh()
      close()
      notify(name + ' registered.')
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  const options = caps?.models.find((m) => m.id === model)?.efforts ?? []
  return (
    <Modal title="New agent" close={close}>
      <fieldset disabled={busy} className="stack">
        <label>
          Agent name
          <input value={name} onChange={(e) => rename(e.target.value)} placeholder="e.g. Atlas" maxLength={48} />
        </label>
        <label>
          Harness
          <select
            value={adapter}
            onChange={(e) => {
              const id = e.target.value
              set(id)
              profile(connections[id]![1])
              reset()
            }}
          >
            {state.adapters.map((a) => (
              <option key={a} value={a}>
                {connections[a]?.[0] ?? a}
              </option>
            ))}
          </select>
        </label>
        <label>
          Provider profile
          {adapter === 'claude' ? (
            <select
              value={provider}
              onChange={(e) => {
                profile(e.target.value)
                reset()
              }}
            >
              <option>configured</option>
              <option>freellm</option>
            </select>
          ) : (
            <input
              disabled={!['openai-compatible', 'acp'].includes(adapter)}
              value={provider}
              onChange={(e) => {
                profile(e.target.value)
                reset()
              }}
            />
          )}
        </label>
        <p>{connections[adapter]?.[2]} Discovery can start a native session.</p>
        <button className="outline" onClick={() => discover()}>
          {busy ? <LoaderCircle className="spin" /> : <Cable />}Discover models
        </button>
        {caps && (
          <>
            <label>
              Model
              <select
                aria-label="Model"
                value={model}
                onChange={(e) => {
                  const id = e.target.value
                  choose(id)
                  level('')
                  if (id && ['hermes', 'acp', 'antigravity'].includes(adapter)) void discover(id)
                }}
              >
                <option value="">Choose model</option>
                {caps.models.map((m) => (
                  <option key={m.id}>{m.id}</option>
                ))}
              </select>
            </label>
            <label>
              Reasoning effort
              <select disabled={!options.length} value={effort} onChange={(e) => level(e.target.value)}>
                <option value="">Provider default</option>
                {options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <p>
              {caps.streaming ? 'Streaming' : 'Single response'} · {caps.sessions ? 'Native sessions' : 'Stateless'} ·{' '}
              {caps.cancellation ? 'Cancellable' : 'No cancellation'}
            </p>
            <button className="primary" disabled={!name || !model} onClick={register}>
              Register agent
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </Modal>
  )
}

export function Agents({
  state,
  refresh,
  notify,
  add,
  talk,
}: Props & { add: () => void; talk: (name: string) => void }) {
  const [team, change] = useState(state.team)
  async function save() {
    try {
      await api('team', team)
      await refresh()
      notify('Team settings saved.')
    } catch (e) {
      notify(message(e))
    }
  }
  return (
    <section className="page">
      <div className="row">
        <h1>Agent registry</h1>
        <button className="primary push" onClick={add}>
          <Plus />
          New agent
        </button>
      </div>
      <p>Each identity keeps its original model settings. Register a new name to change a model.</p>
      {!state.agents.length ? (
        <div className="empty">
          <Bot />
          <h2>Connect your first agent</h2>
          <p>Explore the workspace without an account using the offline mock.</p>
        </div>
      ) : (
        <>
          <div className="cards">
            {state.agents.map((a) => (
              <article className="card" key={a.id}>
                <div className="row">
                  <span className="glyph">
                    <Bot />
                  </span>
                  <h2>{a.name}</h2>
                  {state.team.main === a.name && <span className="draft">Main</span>}
                </div>
                <p>
                  {connections[a.adapter]?.[0]} · {a.provider}
                </p>
                <b>{a.model}</b>
                <p>Effort · {a.effort ?? 'Default'}</p>
                <div className="row">
                  <small>{state.tasks.filter((t) => t.agentId === a.id).length} tasks</small>
                  <button className="outline push" onClick={() => talk(a.name)}>
                    <MessageSquare />
                    Chat
                  </button>
                </div>
              </article>
            ))}
          </div>
          <article className="card stack">
            <h2>Team settings</h2>
            <p>
              The main agent receives new chats by default. Advisor assignments prefill newly assigned workflow steps.
            </p>
            <label>
              Main agent
              <AgentSelect
                state={state}
                label="Main agent"
                value={team.main ?? ''}
                onChange={(main) => change({ ...team, main: main || null })}
              />
            </label>
            {state.agents.length > 1 &&
              state.agents.map((a) => (
                <label key={a.id}>
                  {a.name} · Default advisor
                  <AgentSelect
                    state={state}
                    label={'Advisor for ' + a.name}
                    value={team.advisors.find((r) => r.worker === a.name)?.advisor ?? ''}
                    exclude={a.name}
                    empty="None"
                    onChange={(advisor) =>
                      change({
                        ...team,
                        advisors: [
                          ...team.advisors.filter((r) => r.worker !== a.name),
                          ...(advisor ? [{ worker: a.name, advisor }] : []),
                        ],
                      })
                    }
                  />
                </label>
              ))}
            <button className="outline" onClick={save}>
              <Save />
              Save team settings
            </button>
          </article>
        </>
      )}
    </section>
  )
}
