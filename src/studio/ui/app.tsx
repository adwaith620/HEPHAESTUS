import { Setup } from './setup.tsx'
import { Settings } from './settings.tsx'
import { Settings2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity,
  Bot,
  BrainCircuit,
  ChevronRight,
  CircleHelp,
  FolderGit2,
  History,
  MessageSquare,
  PanelLeft,
  ShieldCheck,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react'
import { api, message, type State, type Page, type Props, type Report } from './api.ts'
import type { Actions } from '../actions.ts'
import { Agents, Connect } from './agents.tsx'
import { Chat, type Destination } from './chat.tsx'
import { Memory } from './memory.tsx'
import { Workflows, Reports } from './flows.tsx'
import { Graph, auto } from './graph.tsx'
import { Modal, Status, when, who } from './common.tsx'
import './style.css'

const navigation: [Page, LucideIcon][] = [
  ['Chat', MessageSquare],
  ['Agents', Bot],
  ['Workflows', Workflow],
  ['Runs', History],
  ['Memory', BrainCircuit],
  ['Permissions', ShieldCheck],
  ['Workspace', FolderGit2],
  ['Settings', Settings2],
]

function Runs({ state, notify, refresh, resume }: Props & { resume: (target: Destination) => void }) {
  const [report, show] = useState<Report>()
  const [selected, select] = useState('')
  const [task, inspect] = useState('')
  const [events, update] = useState<ReturnType<Actions['events']>>([])
  const picked = state.tasks.find((t) => t.id === task)
  useEffect(() => {
    let ignore = false
    if (task)
      void api('events', { id: task })
        .then((data) => {
          if (!ignore) update(data)
        })
        .catch((e) => notify(message(e)))
    if (report)
      void api('flow', { id: report.id })
        .then((data) => {
          if (!ignore) show(data)
        })
        .catch((e) => notify(message(e)))
    return () => {
      ignore = true
    }
  }, [task, state, report?.id])
  async function command(action: 'cancel' | 'stop', id: string) {
    try {
      await api(action, { id })
      await refresh()
    } catch (e) {
      notify(message(e))
    }
  }
  return (
    <section className="page">
      <h1>Run history</h1>
      <p>Tasks and workflow reports from this workspace.</p>
      <h2>Workflows</h2>
      {state.flows.length === 0 && <p>No workflow runs yet.</p>}
      {state.flows.map((f) => (
        <button
          className="record"
          key={f.id}
          onClick={() =>
            void api('flow', { id: f.id })
              .then(show)
              .catch((e) => notify(message(e)))
          }
        >
          <Workflow />
          {f.id.slice(0, 8)}
          <small>{when(f.started)}</small>
          <Status value={f.state} />
          <ChevronRight />
        </button>
      ))}
      <h2>Tasks & sessions</h2>
      {!state.tasks.length && <p>No tasks yet.</p>}
      {state.tasks.map((t) => (
        <button
          className="record"
          key={t.id}
          onClick={() => {
            update([])
            inspect(t.id)
          }}
        >
          <Bot />
          {who(state, t.agentId)} {t.step && ' · ' + t.step}
          <small>{when(t.started)}</small>
          <Status value={t.state} />
          <ChevronRight />
        </button>
      ))}
      {report && (
        <Modal wide title={'Workflow ' + report.id.slice(0, 8)} close={() => show(undefined)}>
          <div className="mini">
            <Graph nodes={report.results} layout={auto(report.results)} selected={selected} select={select} />
          </div>
          {selected && <pre>{report.results.find((r) => r.id === selected)?.output}</pre>}
          <Reports state={state} report={report} stop={() => void command('stop', report.id)} />
        </Modal>
      )}
      {picked && (
        <Modal title={'Task · ' + who(state, picked.agentId)} close={() => inspect('')}>
          <p>{task}</p>
            <p>{picked.usage ? picked.usage.input+' input · '+picked.usage.output+' output tokens' : 'Usage unknown'}</p>
          {events.map((e) => (
            <div key={e.seq} className="event">
              {when(e.at)} <Status value={e.state} /> {e.error}
            </div>
          ))}
          <h3>Model evidence</h3>
          {(['requested', 'configured', 'reported', 'verified'] as const).map((k) => (
            <p key={k}>
              {k} · {picked[k] ? [picked[k].model, picked[k].effort].filter(Boolean).join(' / ') : 'Unknown'}
            </p>
          ))}
          {state.active.includes(task) && (
            <button className="danger" onClick={() => command('cancel', task)}>
              Cancel task
            </button>
          )}
          {picked.hasSession && !picked.workflowId && picked.state === 'succeeded' &&
              state.agents.some(a => a.id === picked.agentId && a.revision === picked.agentRevision) && (
            <button className="primary" onClick={() => resume({ name: who(state, picked.agentId), resume: task })}>
              Resume in chat
            </button>
          )}
        </Modal>
      )}
    </section>
  )
}

function System({ state, notify, permissions }: Props & { permissions: boolean }) {
  const [git, load] = useState<Awaited<ReturnType<Actions['git']>>>()
  return (
    <section className="page stack">
      <h1>{permissions ? 'Permissions & approvals' : 'Workspace'}</h1>
      <article className="card">
        <h2>{state.workspace}</h2>
        <p>{state.path}</p>
        <p>To switch workspaces, stop Studio and launch npm run studio -- "absolute directory".</p>
      </article>
      {permissions ? (
        <>
          <article className="card">
            <h2>Memory access</h2>
            <p>{state.vault ?? 'No vault configured'}</p>
            <p>Granted readers · {state.readers.join(', ') || 'None'}</p>
            <p>
              Only the local user can approve an exact change in Memory. Note readers come from TALOS_READERS at launch.
              Project handover and remote grants are managed separately in Settings. Private notes stay local.
            </p>
          </article>
          <article className="card">
            <h2>Native permissions</h2>
            <p>
              Studio cannot grant native permission prompts. Native tools, hooks and existing access policies can
              still apply. Inspect the selected profile before connecting. No unattended approval queue is enabled.
            </p>
            <p>
              Review participants before each workflow. Its outputs and saved workflow instructions remain in
              plaintext in the local database.
            </p>
          </article>
        </>
      ) : (
        <>
          <article className="card">
            <div className="row">
              <h2>Git changes</h2>
              <button
                className="outline push"
                onClick={() =>
                  void api('git')
                    .then(load)
                    .catch((e) => notify(message(e)))
                }
              >
                Inspect changes
              </button>
            </div>
            <p>Read-only view. Diffs may contain sensitive text.</p>
            {git && (
              <>
                <pre>{git.status}</pre>
                <h3>Unstaged</h3>
                <pre>{git.diff || 'No tracked changes'}</pre>
                <h3>Staged</h3>
                <pre>{git.staged || 'No staged changes'}</pre>
              </>
            )}
          </article>
          <article className="card">
            <h2>Runtime diagnostics</h2>
            <p>
              Node {state.version} · {state.tasks.length} recorded tasks
            </p>
            <p>Loaded adapters · {state.adapters.join(', ')}</p>
            <p>Connection and quota depend on the native profile. Reported token counts appear in Runs when available.</p>
            {state.agents.map((a) => (
              <p key={a.id}>
                {a.name} · {a.provider} · {state.tasks.filter((t) => t.agentId === a.id).length} tasks
              </p>
            ))}
          </article>
        </>
      )}
    </section>
  )
}

function App() {
  const [state, set] = useState<State>()
  const [page, change] = useState<Page>('Workflows')
  const [collapsed, collapse] = useState(false)
  const [target, route] = useState<Destination>({ name: '' })
  const [modal, show] = useState('')
  const [toast, alert] = useState('')
  const [offline, fail] = useState('')
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const n = ++sequence.current
    try {
      const data = await api('state')
      if (n === sequence.current) {
        set(data)
        fail('')
      }
    } catch (e) {
      if (n === sequence.current) fail(message(e))
    }
  }, [])
  useEffect(() => {
    void refresh()
    const timer = setInterval(
      ()=>{if(!document.hidden)void refresh()},
      state?.active.length || state?.flows.some((f) => f.state === 'running') ? 900 : 3500,
    )
    const foreground=()=>{if(!document.hidden)void refresh()}
    document.addEventListener('visibilitychange',foreground)
    return () => {clearInterval(timer);document.removeEventListener('visibilitychange',foreground)}
  }, [refresh, state?.active.length, state?.flows[0]?.state])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => alert(''), 4800)
    return () => clearTimeout(timer)
  }, [toast])
  if (!state)
    return (
      <div className="empty">
        <h1>TALOS Studio</h1>
        {offline || 'Connecting to the local engine…'}
      </div>
    )
  const props = { state, refresh, notify: alert }
  const go = (page: Page) => {
    change(page)
    collapse(false)
  }
  const talk = (target: Destination) => {
    route(target)
    go('Chat')
  }
  const add = () => show('agent')
  const active = state.tasks.filter((t) => t.state === 'running' || t.state === 'queued').length
  return (
    <div className={'shell ' + (collapsed ? 'collapsed' : '')}>
      <aside className="side">
        <div className="brand">
          <svg viewBox="0 0 36 36" fill="currentColor" aria-hidden="true">
            <path d="M2 4h32v7H22v21h-8V11H2zM4 14h7v6zM32 14h-7v6z" />
          </svg>
          <div>
            TALOS<small>STUDIO</small>
          </div>
        </div>
        <button className="workspace" title={state.path} onClick={() => go('Workspace')}>
          <FolderGit2 />
          <span>{state.workspace}</span>
          <ChevronRight />
        </button>
        <nav>
          {navigation.map(([item, Icon], index) => (
            <div key={item}>
              {(index === 0 || index === 5) && <small>{index ? 'System' : 'Workspace'}</small>}
              <button title={item} className={page === item ? 'active' : ''} onClick={() => go(item)}>
                <Icon />
                <span>{item}</span>
                {item === 'Runs' && active > 0 && <b>{active}</b>}
              </button>
            </div>
          ))}
        </nav>
        <div className="sidefoot">
          <span className={offline ? 'light down' : 'light'} />
          <div>
            {offline ? 'Disconnected' : 'Local engine'}
            <small>Studio v{state.release}</small>
            <small title={state.repository}>@adwaith620/talos</small>
          </div>
        </div>
      </aside>
      <main>
        <header className="top">
          <button title="Toggle navigation" onClick={() => collapse(!collapsed)}>
            <PanelLeft />
          </button>
          <i />
          <strong>{page}</strong>
          <button className="push subtle" onClick={() => go('Runs')}>
            <Activity />
            {active} active {active === 1 ? 'task' : 'tasks'}
          </button>
          <i />
          <button title="Studio help" onClick={() => show('help')}>
            <CircleHelp />
          </button>
        </header>
        {offline && <div role="alert">{offline}</div>}
        <div className="surface" hidden={page !== 'Workflows'}>
          <Workflows {...props} visible={page === 'Workflows'} addAgent={add} />
        </div>
        <div className="surface" hidden={page !== 'Chat'}>
          <Chat {...props} target={target} route={route} add={add} />
        </div>
        {page === 'Agents' && <Agents {...props} add={add} talk={(name) => talk({ name })} />}
        {page === 'Runs' && <Runs {...props} resume={talk} />}
        {page === 'Settings' && <Settings {...props} />}
        {page === 'Memory' && <Memory {...props} />}
        {(page === 'Workspace' || page === 'Permissions') && (
          <System {...props} permissions={page === 'Permissions'} />
        )}
      </main>
      {!state.onboarded && <Setup {...props} go={go}/>}
      {modal === 'agent' && <Connect {...props} close={() => show('')} />}
      {modal === 'help' && (
        <Modal title="Studio guide" close={() => show('')}>
          <h3>1 · Register an agent</h3>
          <p>In Agents, discover models and register a name. Use the offline mock for a local walkthrough.</p>
          <h3>2 · Design your workflow</h3>
          <p>
            Choose a template or start blank from the workflow title. Drag steps to reposition them. Click a lower
            port and then another step to toggle a connection. Assign an agent to every step.
          </p>
          <h3>3 · Run and inspect</h3>
          <p>
            Confirm the plan. Open the execution timeline for messages and reports. Runs also shows earlier sessions.
            Chat text is temporary, but providers can retain native history.
          </p>
        </Modal>
      )}
      {toast && (
        <button role="status" className="toast" onClick={() => alert('')}>
          {toast}
          <X />
        </button>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
