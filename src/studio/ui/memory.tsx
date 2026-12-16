import { useEffect, useState } from 'react'
import { BrainCircuit, FileText, History, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import { api, message, type Props } from './api.ts'
import { Modal, when } from './common.tsx'
import type { Actions } from '../actions.ts'

type Entry = ReturnType<Actions['history']>[number]
type Review = ReturnType<Actions['preview']>
function visible(text: string | null) {
  return (
    text?.replace(
      /[\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g,
      (char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'),
    ) ?? '(absent)'
  )
}
export function Memory({ state, notify, refresh }: Props) {
  const [notes, list] = useState<Entry[]>([])
  const [revisions, history] = useState<Entry[]>([])
  const [current, choose] = useState<Entry>()
  const [id, name] = useState('')
  const [category, classify] = useState('knowledge')
  const [scope, restrict] = useState('private')
  const [body, write] = useState('')
  const [query, search] = useState('')
  const [review, show] = useState<Review>()
  const [busy, wait] = useState(false)
  const [dirty, mark] = useState(false)
  function load(entry?: Entry) {
    choose(entry)
    name(entry?.id ?? '')
    classify(entry?.note?.category ?? 'knowledge')
    restrict(entry?.note?.scope ?? 'private')
    write(entry?.note?.body ?? '')
    mark(false)
    history([])
  }
  async function reload(target?: string) {
    try {
      const entries = await api('notes')
      list(entries)
      load(target ? entries.find((n) => n.id === target) : entries[0])
    } catch (e) {
      notify(message(e))
    }
  }
  useEffect(() => {
    if (state.vault) void reload()
  }, [state.vault])
  function select(n?: Entry) {
    if (!dirty || confirm('Discard this unsaved edit?')) load(n)
  }
  async function preview(action: string, target?: number) {
    wait(true)
    try {
      show(
        await api('preview', {
          revision: current?.revision ?? 0,
          input: {
            action,
            id,
            ...(target && { target }),
            ...(action === 'put' && { note: { category, scope, body } }),
          },
        }),
      )
    } catch (e) {
      notify(message(e))
    } finally {
      wait(false)
    }
  }
  async function decide(approve: boolean) {
    if (!review || busy) return
    wait(true)
    try {
      const saved = await api('decide', { token: review.token, approve })
      if (saved) {
        await reload(id)
        notify('Saved revision ' + saved.revision + '.')
      }
    } catch (e) {
      notify(message(e))
    } finally {
      wait(false)
      show(undefined)
    }
  }

  if (!state.vault)
    return (
      <div className="empty">
        <BrainCircuit />
        <h1>Connect a Markdown vault</h1>
        {state.localVault && (
          <>
            <p>Use a private directory in your Studio data folder. This choice is saved for the current workspace.</p>
            <code>{state.localVault}</code>
            <button
              className="primary"
              onClick={async () => {
                if (
                  !confirm('Create or open this vault for the workspace? Existing HEPHAESTUS_READERS grants apply.')
                )
                  return
                try {
                  await api('enableVault', { confirm: true })
                  await refresh()
                } catch (e) {
                  notify(message(e))
                }
              }}
            >
              Use local vault
            </button>
          </>
        )}
        <p>
          To use an existing vault elsewhere, set HEPHAESTUS_VAULT to its absolute path outside this workspace and
          restart Studio.
        </p>
      </div>
    )
  return (
    <div className="memory">
      <div className="notelist">
        <div className="row">
          <h2>Shared AI Brain</h2>
          <button title="New note" className="push primary" onClick={() => select()}>
            <Plus />
          </button>
        </div>
        <input type="search" placeholder="Search notes" value={query} onChange={(e) => search(e.target.value)} />
        {notes
          .filter((n) => [n.id, n.note?.body, n.note?.category].join(' ').toLowerCase().includes(query.toLowerCase()))
          .map((n) => (
            <button className={current?.id === n.id ? 'active' : ''} key={n.id} onClick={() => select(n)}>
              <FileText />
              <span>
                {n.id}
                <small>
                  {n.pending ? 'Pending recovery' : (n.note?.category ?? 'Forgotten')} · v{n.revision}
                </small>
              </span>
            </button>
          ))}
      </div>
      <div className="editor stack">
        <div className="row">
          <h1>{current ? current.id + '.md' : 'New note'}</h1>
          {current && (
            <button
              className="outline push"
              onClick={async () => {
                try {
                  history(revisions.length ? [] : await api('history', { id }))
                } catch (e) {
                  notify(message(e))
                }
              }}
            >
              <History />
              History
            </button>
          )}
        </div>
        {current?.pending && <p role="alert">Pending revision. Reconcile it with the CLI brain recover command.</p>}
        {revisions.length > 0 && (
          <section>
            {revisions
              .slice()
              .reverse()
              .map((r) => (
                <details key={r.revision}>
                  <summary>
                    Revision {r.revision} · {r.action} · {when(r.at)}
                  </summary>
                  <pre>{r.note?.body ?? 'Note removed'}</pre>
                  {!r.pending && (
                    <button className="outline" onClick={() => preview('rollback', r.revision)}>
                      <RotateCcw />
                      Restore revision {r.revision}
                    </button>
                  )}
                </details>
              ))}
          </section>
        )}
        {!current && (
          <label>
            Note ID
            <input
              value={id}
              placeholder="lowercase-note-id"
              onChange={(e) => {
                name(e.target.value)
                mark(true)
              }}
            />
          </label>
        )}
        <div className="columns">
          <label>
            Category
            <select
              value={category}
              onChange={(e) => {
                classify(e.target.value)
                mark(true)
              }}
            >
              {state.categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Scope
            <select
              value={scope}
              onChange={(e) => {
                restrict(e.target.value)
                mark(true)
              }}
            >
              <option value="private">Private · only you</option>
              <option value="global">Global</option>
              <option value={state.project}>Current project</option>
              {scope.startsWith('project:') && scope !== state.project && (
                <option value={scope}>Other project</option>
              )}
              {state.agents.map((a) => (
                <option key={a.id} value={'agent:' + a.id}>
                  Agent · {a.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Markdown
          <textarea
            rows={12}
            placeholder="Write an approved fact, preference or decision…"
            value={body}
            onChange={(e) => {
              write(e.target.value)
              mark(true)
            }}
          />
        </label>
        <p>No automatic updates. Forgotten notes remain in local history.</p>
        <div className="row wrap">
          {current?.note && (
            <>
              <button className="danger" onClick={() => preview('forget')}>
                <Trash2 />
                Forget
              </button>
              <button onClick={() => preview('adopt')}>Review external edit</button>
            </>
          )}
          <button
            className="outline"
            onClick={() => {
              if (!dirty || confirm('Discard this edit and reload?')) void reload(current?.id)
            }}
          >
            Reload
          </button>
          <button className="primary push" disabled={busy || !id || !body.trim()} onClick={() => preview('put')}>
            <Save />
            Review change
          </button>
        </div>
      </div>
      {review && (
        <Modal wide title="Review memory change" close={() => void decide(false)}>
          <h3>
            {review.preview.action} · {id} · revision {review.preview.revision}
          </h3>
          <p>{review.preview.vault}</p>
          <div className="columns compare">
            <div>
              <b>Before</b>
              <pre>{visible(review.preview.before)}</pre>
            </div>
            <div>
              <b>After</b>
              <pre>{visible(review.preview.after)}</pre>
            </div>
          </div>
          <p>Approval applies to these exact contents and expires in two minutes.</p>
          <div className="row">
            <button className="outline" disabled={busy} onClick={() => decide(false)}>
              Cancel
            </button>
            <button className="primary push" disabled={busy} onClick={() => decide(true)}>
              Approve change
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
