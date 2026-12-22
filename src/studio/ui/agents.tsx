import { useState } from 'react'
import { Bot, Cable, LoaderCircle, MessageSquare, Plus, Save } from 'lucide-react'
import {roles} from '../../roles.ts'
import type {Agent,Capabilities} from '../../contract.ts'
import { api, message, type Props } from './api.ts'
import { AgentSelect, Modal } from './common.tsx'
import { Catalogue, Policy, useCatalogue, type Profile } from './catalogue.tsx'

type Draft = { profile?: Profile; agent?: Agent; duplicate?: boolean }
const names: Record<string, string> = {
  mock: 'Offline mock',
  codex: 'Codex',
  antigravity: 'Antigravity',
  claude: 'Claude Code',
  hermes: 'Hermes',
  acp: 'Generic ACP',
  managed: 'TALOS managed',
  kiro: 'Kiro',
  copilot: 'GitHub Copilot',
  opencode: 'OpenCode',
  'openai-compatible': 'Legacy API',
}

export function Connect({
  state,
  refresh,
  notify,
  close,
  draft = {},
}: Props & { close: () => void; draft?: Draft }) {
  const { index, error: fetchError } = useCatalogue()
  const { agent, duplicate } = draft
  const editing = agent && !duplicate
  const [name, rename] = useState(editing ? agent.name : '')
  const [displayName, display] = useState(editing ? (agent.displayName ?? '') : '')
  const [instructions, instruct] = useState(agent?.instructions ?? '')
  const [defaultRole, role] = useState<Agent['defaultRole']>(agent?.defaultRole)
  const [memory, grant] = useState(duplicate ? 'off' : (agent?.memory ?? 'inherit'))
  const [tools, permit] = useState(agent?.tools ?? 'profile')
  const [here, bind] = useState(agent?.here ?? false)
  const [adapter, set] = useState(agent?.adapter ?? draft.profile?.adapter ?? state.adapters[0] ?? 'mock')
  const [provider, profile] = useState(agent?.provider ?? draft.profile?.provider ?? '')
  const available = index?.profiles.filter((p) => p.adapter === adapter) ?? []
  const key = provider || available.find((p) => p.active)?.provider || available[0]?.provider || ''
  const item = available.find((p) => p.provider === key && p.active) ?? available.find((p) => p.provider === key)
  const [selectedAccount,pick] = useState(agent?.account??'')
  const accounts=state.accounts.filter(a=>a.adapter===adapter&&a.provider===key)
  const account=selectedAccount || undefined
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
    reset()
    try {
      const info = account ? await api('inspectProfile',{id:account,model:id}) : await api('discover', { adapter, provider: key, model: id })
      catalog(info)
      const selected = id ?? (info.models.length === 1 ? info.models[0]!.id : '')
      choose(selected)
      if (
        agent?.model === selected &&
        agent.effort &&
        info.models.find((m) => m.id === selected)?.efforts.includes(agent.effort)
      )
        level(agent.effort)
      if (!info.models.length) fail('No available models in this profile.')
      if (id && !info.models.some((m) => m.id === id)) {
        choose('')
        fail('The previous selection is unavailable. Choose a model explicitly.')
      }
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  function confirmDefault() {
    return (
      !agent?.effort ||
      !!effort ||
      window.confirm(
        'This selection will use the provider default instead of the previous effort (' +
          agent.effort +
          '). Continue?',
      )
    )
  }
  async function probe() {
    if (!confirmDefault()) return
    if (
      adapter !== 'mock' &&
      !window.confirm(
        'Send one test prompt to ' +
          item?.display +
          ' with ' +
          model +
          '? This may consume quota or incur charges. Native clients may retain sessions.',
      )
    )
      return
    wait(true)
    fail('')
    try {
      const result = await api('probe', {
        confirm: true,
        adapter,
        provider: key,
        model,
        effort: effort || undefined,
      })
      notify(
        result.offline
          ? 'Offline fixture passed. No inference.'
          : 'Test reply matched. ' +
              (result.reported ? 'Reported model ' + result.reported.model : 'Model unreported.'),
      )
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  async function register() {
    if (!confirmDefault()) return
    if (
      editing &&
      agent.auth &&
      agent.auth !== item?.auth &&
      !window.confirm(
        'Change billing method from ' + agent.auth + ' to ' + item?.auth + '? This starts a new conversation.',
      )
    )
      return
    wait(true)
    fail('')
    const config = {
      name, account,
      displayName: displayName || undefined,
      adapter,
      provider: key,
      model,
      effort: effort || undefined,
      instructions: instructions || undefined,
      defaultRole,
      tools,
      memory,
      here,
    }
    try {
      if (editing) await api('edit', { id: agent.id, revision: agent.revision ?? 0, config })
      else await api('register', config)
      await refresh()
      close()
      notify(name + (editing ? ' updated.' : ' registered.'))
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  const options = caps?.models.find((m) => m.id === model)?.efforts ?? []
  return (
    <Modal title={editing ? 'Edit agent' : duplicate ? 'Duplicate agent' : 'New agent'} close={close}>
      <fieldset disabled={busy} className="stack">
        <label>
          Agent name
          <input
            disabled={!!agent && !duplicate}
            value={name}
            onChange={(e) => rename(e.target.value)}
            placeholder="Permanent @handle"
            maxLength={48}
          />
        </label>
        <label>
          Harness
          <select
            disabled={!!agent}
            value={adapter}
            onChange={(e) => {
              pick('')
              set(e.target.value)
              profile('')
              reset()
              permit('profile')
            }}
          >
            {state.adapters.map((a) => (
              <option key={a} value={a}>
                {names[a] ?? a}
              </option>
            ))}
          </select>
        </label>
        <label>
          Provider profile
          <select
            disabled={!!agent}
            value={key}
            onChange={(e) => {
              pick('')
              profile(e.target.value)
              reset()
            }}
          >
            {[...new Set(available.map((p) => p.provider))].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        {!!accounts.length && <label>Account binding
          <select value={selectedAccount} disabled={!!editing} onChange={e=>{pick(e.target.value);reset()}}>
            <option value="">Launcher default</option>
            {accounts.map(a=><option key={a.id} value={a.id} disabled={!a.permitted}>{a.name}{a.preferred?' · preferred':''}</option>)}
          </select></label>}
        {item && <Policy item={item} />}
        <p>
          {fetchError ||
            (!index
              ? 'Loading policy…'
              : !item
                ? 'This profile needs review.'
                : adapter === 'mock'
                  ? 'Synthetic adapter. No inference.'
                  : 'Discovery may start a local session or request a model list. Credentials and executable paths stay in the launcher.')}
        </p>
        <button className="outline" disabled={(!account && !item?.active)} onClick={() => discover(agent?.model)}>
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
                  if (id && item?.mechanism === 'ACP') void discover(id)
                  else {
                    choose(id)
                    level('')
                  }
                }}
              >
                <option value="">Choose model</option>
                {caps.models.map((m) => (
                  <option key={m.id}>{m.id}</option>
                ))}
              </select>
            </label>
            {!!options.length && (
              <label>
                Reasoning effort
                <select value={effort} onChange={(e) => level(e.target.value)}>
                  <option value="">Provider default</option>
                  {options.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            )}
            <p>
              {caps.streaming ? 'Streaming' : 'Single response'} ·{' '}
              {caps.sessions ? (adapter === 'managed' ? 'Process sessions' : 'Native sessions') : 'Stateless'} ·{' '}
              {caps.cancellation ? 'Cancellable' : 'No cancellation'}
            </p>
            {caps.acp && (
              <p>
                ACP {caps.acp.protocol} · {caps.acp.name ?? 'Unreported peer'} · {caps.acp.options.join(', ')}
              </p>
            )}
            <details>
              <summary>Identity, role and access</summary>
              <div className="stack">
                <label>
                  Display name
                  <input value={displayName} maxLength={64} onChange={(e) => display(e.target.value)} />
                </label>
                <label>
                  Default role
                  <select
                    value={defaultRole ?? ''}
                    onChange={(e) => role((e.target.value as Agent['defaultRole']) || undefined)}
                  >
                    <option value="">Use workflow role</option>
                    {roles.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Instructions
                  <textarea value={instructions} maxLength={4096} onChange={(e) => instruct(e.target.value)} />
                </label>
                <label>
                  Workspace
                  <select value={here ? 'here' : 'all'} onChange={(e) => bind(e.target.value === 'here')}>
                    <option value="all">Any trusted workspace</option>
                    <option value="here">Only {state.workspace}</option>
                  </select>
                </label>
                <label>
                  Shared AI Brain
                  <select value={memory} onChange={(e) => grant(e.target.value as 'inherit' | 'off')}>
                    <option value="inherit">Only if granted by launcher</option>
                    <option value="off">No memory</option>
                  </select>
                </label>
                {adapter === 'managed' ? (
                  <label>
                    Tools
                    <select value={tools} onChange={(e) => permit(e.target.value as 'profile' | 'off')}>
                      <option value="profile">Allow profile tools</option>
                      <option value="off">No tools</option>
                    </select>
                  </label>
                ) : (
                  <p>Native permissions stay with the harness. Studio declines permission requests.</p>
                )}
              </div>
            </details>
            <p>
              Registration checks capabilities. Optional test sends a prompt without shared memory and may incur
              charges.
            </p>
            <button className="outline" disabled={!!account || !model || (!account && !item?.active)} onClick={probe}>
              {adapter === 'mock' ? 'Test offline fixture' : 'Test inference · uses quota'}
            </button>
            <button className="primary" disabled={!name || !model || (!account && !item?.active)} onClick={register}>
              {editing ? 'Save changes' : 'Register agent'}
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
  const [browse, open] = useState(false)
  const [draft, edit] = useState<Draft>()
  async function remove(a: Agent) {
    if (
      !window.confirm(
        'Retire @' + a.name + '? Its history and notes remain. Saved plans using it will need reassignment.',
      )
    )
      return
    try {
      await api('retire', { name: a.name, id: a.id, revision: a.revision ?? 0, confirm: true })
      await refresh()
      change({
        main: team.main === a.name ? null : team.main,
        advisors: team.advisors.filter((r) => r.worker !== a.name && r.advisor !== a.name),
      })
      notify('Agent retired. Check team settings.')
    } catch (e) {
      notify(message(e))
    }
  }
  const [checks, results] = useState<Record<string, string>>({})
  async function check(a: Agent) {
    const status = (value: string) => results((prev) => ({ ...prev, [a.id + '-' + a.revision]: value }))
    status('Checking…')
    try {
      const caps = await api('discover', { adapter: a.adapter, provider: a.provider, model: a.model })
      const selected = caps.models.find((m) => m.id === a.model)
      status(
        !selected || (a.effort && !selected.efforts.includes(a.effort))
          ? 'Settings unavailable'
          : a.adapter === 'mock'
            ? 'Offline fixture'
            : 'Capabilities match · use chat to test inference',
      )
    } catch (e) {
      status(message(e))
    }
  }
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
      <div className="row catalog-switch">
        <button className="outline" aria-pressed={!browse} onClick={() => open(false)}>
          My agents · {state.agents.length}
        </button>
        <button className="outline" aria-pressed={browse} onClick={() => open(true)}>
          Catalogue
        </button>
      </div>
      {draft && (
        <Connect
          state={state}
          refresh={refresh}
          notify={notify}
          draft={draft}
          close={() => {
            edit(undefined)
            open(false)
          }}
        />
      )}
      {browse ? (
        <Catalogue connect={(profile) => edit({ profile })} />
      ) : (
        <>
          <p>Handles keep history and memory grants attached to each agent. Editing starts a new conversation.</p>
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
                      <h2>{a.displayName || a.name}</h2>
                      {state.team.main === a.name && <span className="draft">Main</span>}
                    </div>
                    <p>
                      @{a.name} · {names[a.adapter]} · {a.provider}
                      {a.auth ? ' · ' + a.auth : ''}
                    </p>
                    <b>{a.model}</b>
                    <p>Effort · {a.effort ?? 'Default'}</p>
                    <p>
                      {a.defaultRole ?? 'Workflow role'} ·{' '}
                      {state.readers.includes(a.name) ? 'Memory granted' : 'No memory'}
                    </p>
                    <p role="status">
                      {checks[a.id + '-' + a.revision] ??
                        (a.adapter === 'mock'
                          ? 'Offline fixture'
                          : state.tasks.some(
                                (t) =>
                                  t.agentId === a.id && t.state === 'succeeded' && t.agentRevision === a.revision,
                              )
                            ? 'Previous turn succeeded'
                            : 'Registered · inference unverified')}
                    </p>
                    <div className="row agent-controls">
                      <button
                        className="text"
                        disabled={checks[a.id + '-' + a.revision] === 'Checking…'}
                        onClick={() => check(a)}
                      >
                        Check
                      </button>
                      <button className="text" onClick={() => edit({ agent: a })}>
                        Edit
                      </button>
                      <button className="text" onClick={() => edit({ agent: a, duplicate: true })}>
                        Duplicate
                      </button>
                      <button className="text" onClick={() => remove(a)}>
                        Retire
                      </button>
                    </div>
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
                  The main agent receives new chats by default. Advisor assignments prefill newly assigned workflow
                  steps.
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
        </>
      )}
    </section>
  )
}
