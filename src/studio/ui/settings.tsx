import { useEffect, useState } from 'react'
import { api, message, type Props } from './api.ts'
import type { Actions } from '../actions.ts'
import { useCatalogue } from './catalogue.tsx'

export function Settings(props: Props) {
  const { state, notify, refresh } = props
  const { index } = useCatalogue()
  const [rows, set] = useState<ReturnType<Actions['profiles']>>([])
  const [name, label] = useState('')
  const [route, choose] = useState(0)
  const [watch, monitor] = useState('')
  const [busy, wait] = useState(false)
  const load = () => api('profiles').then(set)
  useEffect(() => {
    void load().catch((e) => notify(message(e)))
  }, [])
  useEffect(() => {
    if (!watch || busy) return
    const timer = setInterval(() => {
      if (!document.hidden) void update({ id: watch }, true)
    }, 10 * 60_000)
    return () => clearInterval(timer)
  }, [watch, busy])
  async function update(input: unknown, check = false) {
    wait(true)
    try {
      if (check) await api('inspectProfile', input)
      else {
        await api('profile', input)
        monitor('')
      }
      if (!check) label('')
      await refresh()
    } catch (e) {
      monitor('')
      notify(message(e))
    } finally {
      wait(false)
      await load().catch((e) => notify(message(e)))
    }
  }
  return (
    <section className="page stack settings">
      <h1>Settings</h1>
      <p>
        {state.workspace} · TALOS Studio {state.release}
      </p>
      <div className="row">
        <button onClick={() => api('setup', { complete: false, background: state.background }).then(refresh)}>
          Run setup again
        </button>
        <label className="row">
          <input
            type="checkbox"
            checked={state.background}
            onChange={(e) => api('setup', { complete: true, background: e.target.checked }).then(refresh)}
          />
          Background desktop launch
        </label>
        <button
          onClick={() => {
            if (confirm('Stop Studio, cancel active jobs and revoke remote clients?'))
              void api('shutdown', { confirm: true })
                .then(() => notify('Studio stopped'))
                .catch((e) => notify(message(e)))
          }}
        >
          Shut down
        </button>
      </div>
      <Progress {...props} />
      <Remote {...props} />
      <fieldset className="stack" disabled={busy}>
        <h2>Provider profiles</h2>
        <p>
          Sign in with your native client first. Checking a profile contacts that runtime. Switching accounts
          requires an explicit selection when creating an agent.
        </p>
        <div className="row">
          <label>
            Profile name
            <input value={name} onChange={(e) => label(e.target.value)} maxLength={48} />
          </label>
          <label>
            Connection
            <select aria-label="Connection" value={route} onChange={(e) => choose(Number(e.target.value))}>
              {index?.profiles.map((p, i) => (
                <option value={i} key={i}>
                  {p.display} · {p.auth}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            disabled={!name || !index?.profiles[route]}
            onClick={() => {
              const p = index!.profiles[route]!
              void update({ action: 'create', name, adapter: p.adapter, provider: p.provider, auth: p.auth })
            }}
          >
            Add profile
          </button>
        </div>
        {rows.map((p) => (
          <article className="card stack" key={p.id}>
            <h3>
              {p.name}
              {p.preferred ? ' · Preferred' : ''}
            </h3>
            <p>
              {p.adapter} / {p.provider} · {p.auth} · {p.review} · {p.permitted ? 'Permitted' : 'Disabled'}
            </p>
            <p>{p.restrictions}</p>
            {p.info && (
              <label>
                <input
                  type="checkbox"
                  checked={watch === p.id}
                  onChange={(e) => monitor(e.target.checked ? p.id : '')}
                />
                Refresh this profile every 10 minutes while Settings is visible
              </label>
            )}
            <details>
              <summary>Capability inventory · {p.items.length}</summary>
              <p>
                Runtime metadata only. Unavailable or partial discovery ·{' '}
                {p.unavailable?.join(', ') || 'none reported'}
              </p>
              {p.items.map((i, n) => (
                <div className="row" key={n}>
                  <code title={i.description + ' · ' + i.permission}>{i.id}</code>{' '}
                  {i.usable ? 'Eligible' : i.available ? 'Reported' : 'Disabled or unverified'}
                  {i.available && ['app/list', 'skills/list'].includes(i.source) && (
                    <button
                      disabled={!i.fresh && !i.approved}
                      onClick={() => {
                        if (
                          confirm('Change local routing eligibility only? Review runtime permissions separately.')
                        )
                          void api('allowRoute', { id: p.id, item: i.id, allow: !i.approved })
                            .then(load)
                            .catch((e) => notify(message(e)))
                      }}
                    >
                      {i.approved ? 'Withdraw' : 'Allow routing'}
                    </button>
                  )}
                  {i.usable && (
                    <button
                      onClick={async () => notify((await api('route', [i.id])).join(', ') || 'No eligible agents')}
                    >
                      Find agents
                    </button>
                  )}
                  {i.source === 'operator' && (
                    <button onClick={() => api('annotate', { id: p.id, title: i.name, remove: true }).then(load)}>
                      Remove label
                    </button>
                  )}
                </div>
              ))}
              <button
                onClick={() => {
                  const title = prompt('Manual label only. This grants no access.')
                  if (title)
                    void api('annotate', { id: p.id, title })
                      .then(load)
                      .catch((e) => notify(message(e)))
                }}
              >
                Add unverified label
              </button>
              <p>{p.info?.models.map((m) => m.id + ' ' + m.efforts.join('/')).join(' · ')}</p>
            </details>
            {p.credential && <code>Launcher key · {p.credential}</code>}
            <p>
              {p.error ?? (p.info ? 'Discovery succeeded' : 'Unchecked')} {p.checked} {p.plan}{' '}
              {p.identity && ' · Account fingerprint ' + p.identity}
              {p.reset && ' · Window resets ' + new Date(p.reset * 1000).toLocaleString()}
            </p>
            <div className="row">
              <button disabled={!p.permitted} onClick={() => update({ id: p.id }, true)}>
                Check profile
              </button>
              <button onClick={() => update({ action: 'default', id: p.id })}>Prefer</button>
              <button
                onClick={() => {
                  const name = prompt('Profile name', p.name)
                  if (name) void update({ action: 'rename', id: p.id, name })
                }}
              >
                Rename
              </button>
              <button onClick={() => update({ action: 'invalidate', id: p.id })}>Clear discovery</button>
              <button
                onClick={() => {
                  if (confirm('Remove this unassigned profile?')) void update({ action: 'remove', id: p.id })
                }}
              >
                Remove
              </button>
            </div>
          </article>
        ))}
      </fieldset>
    </section>
  )
}

function Progress({ state, notify }: Props) {
  const [snapshot, set] = useState<ReturnType<Actions['progress']>>()
  const [readers, choose] = useState<string[]>([])
  const refresh = () =>
    api('progress').then((p) => {
      set(p)
      choose(p.current?.readers ?? [])
    })
  useEffect(() => {
    void refresh().catch((e) => notify(message(e)))
  }, [])
  if (!snapshot) return null
  const current = snapshot.current
  return (
    <details className="card">
      <summary>Project tracking & handover · {current?.enabled ? 'On' : 'Off'}</summary>
      <p>{state.path}</p>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          if (
            !confirm(
              'Save this project brief and sharing list? Tracking records task status in private Markdown. Saving stops remote jobs and revokes MCP pairings.',
            )
          )
            return
          try {
            await api('track', {
              ...Object.fromEntries(data),
              enabled: data.has('enabled'),
              reports: data.has('reports'),
              readers,
            })
            await refresh()
            notify('Project settings saved')
          } catch (e) {
            notify(message(e))
          }
        }}
      >
        <label>
          Project name
          <input required name="name" defaultValue={current?.name ?? state.workspace} />
        </label>
        {(
          [
            'objective',
            'phase',
            'instructions',
            'completed',
            'pending',
            'decisions',
            'files',
            'blockers',
            'evidence',
            'acceptance',
            'next',
          ] as const
        ).map((k) => (
          <label key={k}>
            {k.charAt(0).toUpperCase() + k.slice(1)}
            <textarea required={k === 'objective'} name={k} defaultValue={current?.[k]} />
          </label>
        ))}
        <label>
          <input name="enabled" type="checkbox" defaultChecked={current?.enabled} />
          Track tasks in this workspace
        </label>
        <label>
          <input name="reports" type="checkbox" defaultChecked={current?.reports} />
          Keep private report excerpts with checkpoints
        </label>
        <p>Share this brief and last task status with selected agents. Reports remain private.</p>
        {state.agents
          .filter((a) => a.memory !== 'off')
          .map((a) => (
            <label className="row" key={a.id}>
              <input
                type="checkbox"
                checked={readers.includes(a.id)}
                onChange={(e) => choose(e.target.checked ? [...readers, a.id] : readers.filter((x) => x !== a.id))}
              />
              {a.name}
            </label>
          ))}
        {state.vault ? <button className="primary">Save project</button> : <p>Connect a vault in Memory first.</p>}
      </form>
      <h3>Recent checkpoints</h3>
      {state.tasks
        .filter((t) => ['queued', 'running'].includes(t.state))
        .map((t) => (
          <p key={t.id}>
            {t.step ?? t.id} · {t.state}
          </p>
        ))}
      <button onClick={() => void refresh()}>Refresh timeline</button>
      {current?.enabled && (
        <button
          onClick={() =>
            api('reconcile')
              .then(refresh)
              .catch((e) => notify(message(e)))
          }
        >
          Reconcile pending
        </button>
      )}
      {snapshot.timeline.map((e) => (
        <details key={e.id}>
          <summary>
            {e.at} · {e.agent} · {e.state} · {e.status}
          </summary>
          <p>
            {e.provider} · {e.model} · {e.effort} · {e.branch} · {e.commit} · {e.error}
          </p>
          {e.report && (
            <pre>
              Unverified agent report{'\n'}
              {e.report}
            </pre>
          )}
        </details>
      ))}
      <h3>Registered workspaces</h3>
      {snapshot.registered.map((v) => (
        <p key={v.id}>
          {v.name} · {v.path}
        </p>
      ))}
    </details>
  )
}

function Remote({ notify, state }: Props) {
  const [status, set] = useState<ReturnType<Actions['remoteStatus']>>()
  const [notes, selectable] = useState<{ id: string; revision: number }[]>([])
  const [client, selectClient] = useState('Local')
  const [secret, show] = useState('')
  const [open, toggle] = useState(false)
  const [review, preview] = useState<{ id: string; stamp: string; text: string }>()
  const refresh = () => api('remoteStatus').then(set)
  useEffect(() => {
    if (!open) return
    if (state.vault)
      void api('shareableNotes')
        .then(selectable)
        .catch((e) => notify(message(e)))
    void refresh().catch((e) => notify(message(e)))
    const timer = setInterval(() => {
      if (!document.hidden) void refresh().catch(() => clearInterval(timer))
    }, 5000)
    return () => clearInterval(timer)
  }, [open])
  const act = async (op: () => Promise<unknown>) => {
    try {
      await op()
      await refresh()
    } catch (e) {
      notify(message(e))
    }
  }
  const eligible = state.agents.filter(
    (a) =>
      !a.instructions &&
      (a.adapter === 'mock' ||
        (a.adapter === 'managed' && ['custom', 'llamacpp'].includes(a.provider) && a.tools === 'off')),
  )
  return (
    <details
      className="card"
      onToggle={(e) => {
        toggle(e.currentTarget.open)
        show('')
      }}
    >
      <summary>TALOS MCP · Remote connections</summary>
      <p>
        Track this project first. Pair only trusted clients. Local text agents only. Studio never goes through the
        tunnel.
      </p>
      <label>
        Connection guide
        <select aria-label="Connection guide" value={client} onChange={(e) => selectClient(e.target.value)}>
          <option>Local</option>
          <option>ChatGPT</option>
          <option>Claude</option>
        </select>
      </label>
      <ol>
        {client === 'Local' ? (
          <li>
            Use the loopback address in a trusted Streamable HTTP client. Keep the private token out of prompts.
          </li>
        ) : (
          <>
            <li>
              Check plan and workspace permissions with your administrator. Follow the{' '}
              <a
                target="_blank"
                rel="noreferrer"
                href={
                  client === 'ChatGPT'
                    ? 'https://developers.openai.com/plugins/deploy/connect-chatgpt'
                    : 'https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp'
                }
              >
                official {client} guide
              </a>
              .
            </li>
            <li>
              Configure the protected HTTPS gateway and authorization server in docs/TALOS.md before launch.
              Forward only MCP and resource metadata.{' '}
              {client === 'ChatGPT' && (
                <a
                  href="https://developers.openai.com/api/docs/guides/secure-mcp-tunnels"
                  target="_blank"
                  rel="noreferrer"
                >
                  Private tunnel instructions
                </a>
              )}
            </li>
          </>
        )}
        <li>
          Enable the listener below. Choose a client name, one agent and discover only. Pair with a short lifetime.
        </li>
        {client === 'ChatGPT' && (
          <li>
            In Plugins choose Add custom MCP server. Select the HTTPS /mcp address or approved tunnel, choose OAuth
            and review discovered tools. Static tokens are unsupported here.
          </li>
        )}
        {client === 'Claude' && (
          <li>
            In Customize → Connectors add a custom web connector for the HTTPS /mcp address. Choose OAuth or an
            eligible API key connection. Never select unauthenticated access.
          </li>
        )}
        <li>
          Request list_agents. Check the returned handle and activity below. For 401 check the credential, expiry
          and audience. For 403 check the proxy host and project grants. Revoke before expanding permissions.
        </li>
      </ol>
      {status?.url && client === 'ChatGPT' && !status.oauth && (
        <p role="alert">
          OAuth is off. Restart with TALOS_MCP_OAUTH and the introspection credential before connecting ChatGPT.
        </p>
      )}
      {!eligible.length && (
        <p>
          Register an offline mock or a local managed custom or llama.cpp agent with tools off and no standing
          instructions.
        </p>
      )}
      {status && !status.url && (
        <button onClick={() => act(() => api('enableRemote', { confirm: true }))}>Enable loopback MCP</button>
      )}
      {status?.url && (
        <>
          <div className="row">
            <code>{status.url}</code>
            <button
              onClick={() =>
                act(async () => {
                  show('')
                  await api('disableRemote')
                })
              }
            >
              Disable and revoke all
            </button>
          </div>
          {status.oauth && (
            <p>OAuth · {status.oauth.resource} · only the configured client and subject may pair.</p>
          )}
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const d = new FormData(e.currentTarget)
              if (
                !confirm(
                  'Allow the selected remote operations for this project until expiry? Run grants permit bounded local inference.',
                )
              )
                return
              void act(async () => {
                const p = await api('pair', {
                  label: d.get('label'),
                  minutes: Number(d.get('minutes')),
                  scopes: d.getAll('scope'),
                  notes: notes.filter((n) => d.getAll('note').includes(n.id)),
                  agents: d.getAll('agent'),
                  confirm: true,
                })
                show(p.token)
              })
            }}
          >
            <div className="row">
              <label>
                Client name
                <input required name="label" pattern="[A-Za-z][A-Za-z0-9_]*" />
              </label>
              <label>
                Lifetime in minutes
                <input type="number" min="1" max="1440" name="minutes" defaultValue="60" />
              </label>
            </div>
            <div className="row">
              {eligible.map((a) => (
                <label key={a.id}>
                  <input type="checkbox" name="agent" value={a.name} />
                  {a.name}
                </label>
              ))}
            </div>
            <div className="row">
              {['discover', 'context', 'run', 'reports', 'cancel', 'memory-request'].map((s) => (
                <label key={s}>
                  <input type="checkbox" name="scope" value={s} />
                  {s}
                </label>
              ))}
            </div>
            {!!notes.length && (
              <details>
                <summary>Share specific project notes</summary>
                <label>
                  <input type="checkbox" name="scope" value="memory-read" />
                  Allow search and read for checked revisions
                </label>
                {notes.map((n) => (
                  <label key={n.id}>
                    <input type="checkbox" name="note" value={n.id} />
                    {n.id} · revision {n.revision}
                  </label>
                ))}
              </details>
            )}
            <button disabled={!eligible.length || (client === 'ChatGPT' && !status.oauth)}>Pair client</button>
            {secret && (
              <div>
                <p>Private bearer · copy directly to your trusted client. Never put this in chat.</p>
                <code>{secret}</code>
                <button type="button" onClick={() => show('')}>
                  Hide
                </button>
              </div>
            )}
          </form>
          {status.clients.map((c) => (
            <div key={c.id} className="row">
              {c.label} · {c.scopes.join(', ')} {c.notes.map((n) => n.id + ' v' + n.revision).join(', ')} ·{' '}
              {c.lastSeen
                ? 'Authenticated request at ' + new Date(c.lastSeen).toLocaleTimeString()
                : 'Awaiting client'}{' '}
              · expires {new Date(c.expires).toLocaleTimeString()}
              <button
                onClick={() =>
                  act(() => {
                    show('')
                    return api('revoke', { id: c.id })
                  })
                }
              >
                Revoke
              </button>
            </div>
          ))}
          {status.proposals
            .filter((p) => p.state === 'pending')
            .map((p) => (
              <div key={p.id}>
                <p>Untrusted proposal · {status.clients.find((c) => c.id === p.client)?.label}</p>
                <button
                  onClick={() =>
                    act(async () => {
                      const r = await api('reviewProposal', { id: p.id })
                      preview({ id: p.id, stamp: r.stamp, text: JSON.stringify(r.preview, null, 2) })
                    })
                  }
                >
                  Review exact change
                </button>
                <button onClick={() => act(() => api('decideProposal', { id: p.id, stamp: '', approve: false }))}>
                  Reject
                </button>
                {review?.id === p.id && (
                  <>
                    <pre>{review.text}</pre>
                    <button
                      onClick={() => {
                        if (confirm('Approve this exact permanent memory change?'))
                          void act(() => api('decideProposal', { id: p.id, stamp: review.stamp, approve: true }))
                      }}
                    >
                      Approve change
                    </button>
                  </>
                )}
              </div>
            ))}
          <p>{status.active} active jobs</p>
          {status.activity.map((a, i) => (
            <p key={i}>
              {a.at} · {a.client.slice(0, 8)} · {a.event}
            </p>
          ))}
        </>
      )}
    </details>
  )
}
