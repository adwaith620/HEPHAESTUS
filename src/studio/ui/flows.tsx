import { useEffect, useState } from 'react'
import {
  Activity,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  CirclePlus,
  FilePlus2,
  GitFork,
  Users as UserRoundIcon,
  Play,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react'
import { api, message, type Props, type Report } from './api.ts'
import { AgentSelect, Modal, Status, when, who } from './common.tsx'
import type { Spec, Step } from '../../flow/model.ts'
import { Graph, title, type Layout } from './graph.tsx'

type Draft = { name: string; spec: Spec; layout: Layout }
import { roles } from '../../roles.ts'
function step(id: string, role: Step['role'], instruction: string, ...needs: string[]): Step {
  return { id, role, instruction, agent: '', needs }
}
function starter(): Draft {
  return {
    name: 'Research pipeline',
    layout: {},
    spec: {
      sharedMemory: false,
      concurrency: 2,
      timeoutSeconds: 1800,
      steps: [
        step(
          'plan-research',
          'planner',
          'Outline a research plan for comparing two local database options. Identify the main questions and evaluation criteria.',
        ),
        step(
          'gather-sources',
          'researcher',
          'Using the plan, list relevant sources to consult and the evidence needed. Flag gaps.',
          'plan-research',
        ),
        step(
          'analyze-options',
          'specialist',
          'Compare the two options against the proposed criteria. Identify trade-offs and uncertainties.',
          'plan-research',
        ),
        step(
          'write-report',
          'main',
          'Combine both findings into a short decision memo with a recommendation and open questions.',
          'gather-sources',
          'analyze-options',
        ),
      ],
    },
  }
}

export function Reports({ report, state, stop }: { report: Report; state: Props['state']; stop: () => void }) {
  const [tab, setTab] = useState('Timeline')
  const tasks = state.tasks.filter((t) => t.workflowId === report.id)
  const summary = report.consolidated
  return (
    <div className="reports">
      <div className="row">
        <Status value={report.state} />
        <span>
          {summary.completed} of {summary.total} completed
        </span>
        {report.error && <span>{report.error}</span>}
        {report.state === 'running' && (
          <button className="danger push" onClick={stop}>
            <Square /> Stop
          </button>
        )}
      </div>
      <div className="tabs">
        {['Timeline', 'Messages', 'Reports'].map((t) => (
          <button key={t} className={tab === t ? 'selected' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Timeline' &&
        tasks
          .slice()
          .reverse()
          .map((t) => (
            <div className="event" key={t.id}>
              <small>{when(t.started)}</small>
              <b>{t.step}</b> · {who(state, t.agentId)} <Status value={t.state} />
              {t.error}
            </div>
          ))}
      {tab === 'Messages' &&
        (report.messages.length ? (
          report.messages.map((m) => (
            <article key={m.seq}>
              <div className="row">
                <b>{who(state, m.sender)}</b>
                <ArrowRight />
                {who(state, m.recipient)} · {m.payload.type}
              </div>
              {Object.entries(m.payload)
                .filter(([k]) => k !== 'type')
                .map(([k, v]) => (
                  <pre key={k}>
                    {k} · {v}
                  </pre>
                ))}
            </article>
          ))
        ) : (
          <p>No messages routed yet.</p>
        ))}
      {tab === 'Reports' && (
        <>
          <h3>Consolidated report</h3>
          <p>
            {summary.consultations} consultations · {summary.reviews.length} reviews
            {report.agreement !== null && (report.agreement ? ' · Agreement' : ' · Disagreement')}
          </p>
          {summary.deliverables.map((d) => (
            <article key={d.step}>
              <b>{title(d.step)}</b>
              <pre>{d.output}</pre>
            </article>
          ))}
          <h3>Individual reports</h3>
          {report.results.map((r) => (
            <details key={r.id}>
              <summary>
                {title(r.id)} · {r.agent} · {r.state}
              </summary>
              <p>
                Check {r.check} {r.error} {r.reusedFrom && ' · Reused from previous run'}
              </p>
              {r.turns.map((t) => (
                <article key={t.taskId}>
                  <b>
                    {t.name} · {t.role}
                  </b>
                  <pre>{t.output ?? t.error}</pre>
                </article>
              ))}
            </details>
          ))}
        </>
      )}
    </div>
  )
}

export function Workflows({
  state,
  refresh,
  notify,
  addAgent,
  visible,
}: Props & { addAgent: () => void; visible: boolean }) {
  const [draft, set] = useState<Draft>(starter)
  const [selected, select] = useState('plan-research')
  const [modal, show] = useState('')
  const [dirty, mark] = useState(false)
  const [runId, run] = useState('')
  const [report, view] = useState<Report>()
  const [expanded, expand] = useState(false)
  const [busy, wait] = useState(false)
  const { spec, name, layout } = draft
  const { steps } = spec
  const picked = steps.find((s) => s.id === selected)
  const patch = (fields: Partial<Draft>) => {
    mark(true)
    set({ ...draft, ...fields })
  }
  function update(fields: Partial<Spec>, positions = layout) {
    patch({ spec: { ...spec, ...fields }, layout: positions })
  }
  function edit(fields: Partial<Step>) {
    update({ steps: steps.map((s) => (s.id === selected ? { ...s, ...fields } : s)) })
  }
  function load(next: Draft) {
    if (dirty && !confirm('Discard unsaved workflow edits?')) return
    set(next)
    mark(false)
    select(next.spec.steps[0]!.id)
    show('')
    run('')
    view(undefined)
    expand(false)
  }
  function rename(id: string) {
    if (id === selected) return
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(id) || steps.some((s) => s.id === id)) {
      notify('Use a unique step ID starting with a letter. Use hyphens for spaces.')
      return
    }
    const replace = (key: string) => (key === selected ? id : key)
    const positions = Object.fromEntries(Object.entries(layout).map(([k, v]) => [replace(k), v]))
    update({ steps: steps.map((s) => ({ ...s, id: replace(s.id), needs: s.needs.map(replace) })) }, positions)
    select(id)
  }
  function toggle(from: string, to: string) {
    const target = steps.find((s) => s.id === to)!
    const deleting = target.needs.includes(from)
    const visited = new Set<string>()
    function depends(id: string): boolean {
      if (visited.has(id)) return false
      visited.add(id)
      return id === to || Boolean(steps.find((s) => s.id === id)?.needs.some(depends))
    }
    if (!deleting && depends(from)) {
      notify('That connection would create a cycle.')
      return
    }
    update(
      {
        steps: steps.map((s) =>
          s === target ? { ...s, needs: deleting ? s.needs.filter((id) => id !== from) : [...s.needs, from] } : s,
        ),
      },
      {},
    )
  }
  function append() {
    let n = steps.length + 1
    while (steps.some((s) => s.id === 'step-' + n)) n++
    const next = step('step-' + n, 'worker', '', ...(picked ? [picked.id] : []))
    update({ steps: [...steps, next] }, {})
    select(next.id)
  }
  function remove() {
    const rest = steps
      .filter((s) => s.id !== selected)
      .map((s) => ({ ...s, needs: s.needs.filter((n) => n !== selected) }))
    update({ steps: rest }, {})
    select(rest[0]!.id)
  }
  function check(next: string) {
    const missing = steps.find((s) => !s.agent || !s.instruction.trim())
    if (missing) {
      select(missing.id)
      notify(
        !missing.agent
          ? 'Assign an agent to ' + title(missing.id) + ' first.'
          : 'Add an instruction for ' + title(missing.id) + '.',
      )
    } else show(next)
  }
  async function commit() {
    wait(true)
    try {
      if (modal === 'save') {
        await api('save', draft)
        mark(false)
        notify('Workflow saved in this workspace.')
      } else {
        const started = await api('run', { spec, ...(modal === 'retry' && { retry: runId }) })
        run(started.id)
        expand(true)
        select('')
      }
      show('')
      await refresh()
    } catch (e) {
      notify(message(e))
      show('')
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    if (!runId || !visible) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    async function read() {
      try {
        const data = await api('flow', { id: runId })
        if (stopped) return
        view(data)
        if (data.state === 'running') timer = setTimeout(read, 650)
      } catch (e) {
        if (!stopped) {
          notify(message(e))
          run('')
        }
      }
    }
    void read()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [runId, visible])
  const inspecting = !!runId
  const current = inspecting ? report?.results.find((r) => r.id === selected) : undefined
  return (
    <div className="workflow">
      <div className="toolbar">
        <button className="flow-name" onClick={() => show('open')}>
          {name}
          <ChevronDown />
        </button>
        {!inspecting && (
          <span className="draft">{dirty || !state.plans.some((p) => p.name === name) ? 'Draft' : 'Saved'}</span>
        )}
        <div className="row push">
          {inspecting ? (
            <>
              {report && ['failed', 'interrupted', 'cancelled'].includes(report.state) && (
                <button className="outline" onClick={() => show('retry')}>
                  <RotateCcw />
                  Retry
                </button>
              )}
              <button
                className="outline"
                onClick={() => {
                  run('')
                  view(undefined)
                  expand(false)
                  select(steps[0]!.id)
                }}
              >
                Edit workflow
              </button>
            </>
          ) : (
            <>
              <button title="Workflow settings" onClick={() => show('settings')}>
                <Settings2 />
              </button>
              <button className="outline" aria-label="Save workflow" onClick={() => check('save')}>
                <Save />
                <span>Save</span>
              </button>
              <button className="primary" onClick={() => check('run')}>
                <Play fill="currentColor" />
                Run workflow
              </button>
            </>
          )}
        </div>
      </div>
      <div className={'workbody ' + (picked ? 'with-inspector' : '')}>
        <div className="board">
          {!inspecting && (
            <button className="outline add-step" disabled={steps.length >= 32} onClick={append}>
              <Plus />
              Add step
            </button>
          )}
          <Graph
            key={steps.map((s) => s.id + ':' + s.needs.join()).join('|') + runId}
            nodes={inspecting && report ? report.results : steps}
            selected={selected}
            select={select}
            layout={layout}
            {...(!inspecting && { move: (next: Layout) => patch({ layout: next }), link: toggle })}
          />
          <div className={'drawer ' + (expanded ? 'expanded' : '')}>
            <button onClick={() => expand(!expanded)}>
              <Activity />
              Execution timeline
              <span className="push">{report ? <Status value={report.state} /> : 'No active run'}</span>
              {expanded ? <ChevronDown /> : <ChevronUp />}
            </button>
            {expanded &&
              (report ? (
                <Reports
                  state={state}
                  report={report}
                  stop={() => void api('stop', { id: runId }).catch((e) => notify(message(e)))}
                />
              ) : (
                <p className="pad">
                  {inspecting
                    ? 'Loading run…'
                    : 'Run this workflow to follow tasks, messages and reports. Open Runs for previous executions.'}
                </p>
              ))}
          </div>
        </div>
        {picked && (
          <aside className="inspector">
            <header>
              <SlidersHorizontal />
              <h2>Step settings</h2>
              <button className="push" title="Close step settings" onClick={() => select('')}>
                <X />
              </button>
            </header>
            <fieldset key={selected} disabled={inspecting}>
              {current && (
                <>
                  <Status value={current.state} />
                  <pre>{current.output ?? current.error}</pre>
                </>
              )}
              <label>
                Step name
                <input
                  defaultValue={title(picked.id)}
                  onBlur={(e) => {
                    const id = e.target.value.trim().toLowerCase().replace(/\s+/g, '-')
                    rename(id)
                    e.target.value = title(picked.id)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                />
              </label>
              <label>
                Role
                <select
                  value={picked.role}
                  onChange={(e) =>
                    edit({ role: e.target.value as Step['role'], advisor: undefined, consultations: undefined })
                  }
                >
                  {roles.map((r) => (
                    <option value={r} key={r}>
                      {title(r)}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <div className="row label">
                  Assigned agent
                  {!inspecting && (
                    <button className="text push" onClick={addAgent}>
                      <Plus />
                      New
                    </button>
                  )}
                </div>
                <AgentSelect
                  state={state}
                  label="Assigned agent"
                  value={picked.agent}
                  onChange={(agent) =>
                    edit({
                      agent,
                      role: state.agents.find(a=>a.name===agent)?.defaultRole ?? picked.role,
                      advisor:
                        (state.agents.find(a=>a.name===agent)?.defaultRole ?? picked.role) === 'reviewer'
                          ? undefined
                          : state.team.advisors.find((a) => a.worker === agent)?.advisor,
                      consultations: undefined,
                    })
                  }
                />
              </div>
              <label>
                Instructions
                <textarea
                  rows={5}
                  value={picked.instruction}
                  placeholder="Describe the task and expected output"
                  onChange={(e) => edit({ instruction: e.target.value })}
                />
              </label>
              <details>
                <summary>Required capabilities <span className="count">{picked.requires?.length??0}</span></summary>
                <label>One capability ID per line
                  <textarea defaultValue={picked.requires?.join('\n')} placeholder="runtime/sessions"
                    onChange={e=>{
                      const ids=e.target.value.split('\n').map(id=>id.trim()).filter(Boolean)
                      edit({requires:ids.length?ids:undefined})
                    }}/>
                </label>
                <p>Copy IDs from Settings. Only eligible agents can start this step.</p>
              </details>
              <details open={!!picked.advisor}>
                <summary>
                  <UserRoundIcon />
                  Advisor <span className="muted">Optional</span>
                </summary>
                {picked.role === 'reviewer' ? (
                  <p>Reviewers work independently.</p>
                ) : (
                  <>
                    <AgentSelect
                      state={state}
                      label="Advisor"
                      empty="No advisor"
                      exclude={picked.agent}
                      value={picked.advisor ?? ''}
                      onChange={(a) => edit({ advisor: a || undefined, consultations: undefined })}
                    />
                    {picked.advisor && (
                      <label>
                        Consultation limit
                        <input
                          type="number"
                          min="1"
                          max="8"
                          value={picked.consultations ?? 2}
                          onChange={(e) => edit({ consultations: +e.target.value })}
                        />
                      </label>
                    )}
                  </>
                )}
              </details>
              <details>
                <summary>
                  <GitFork />
                  Dependencies <span className="count">{picked.needs.length}</span>
                </summary>
                {steps
                  .filter((s) => s !== picked)
                  .map((s) => (
                    <label className="check" key={s.id}>
                      <input
                        type="checkbox"
                        checked={picked.needs.includes(s.id)}
                        onChange={() => toggle(s.id, picked.id)}
                      />
                      {title(s.id)}
                    </label>
                  ))}
              </details>
              {!inspecting && (
                <button className="danger" disabled={steps.length <= 1} onClick={remove}>
                  <Trash2 />
                  Remove step
                </button>
              )}
            </fieldset>
          </aside>
        )}
      </div>
      {modal && (
        <Modal
          close={() => show('')}
          title={
            modal === 'open'
              ? 'Workflows'
              : modal === 'settings'
                ? 'Workflow settings'
                : modal === 'save'
                  ? 'Save workflow'
                  : modal === 'retry'
                    ? 'Retry workflow'
                    : 'Run workflow'
          }
        >
          {modal === 'open' ? (
            <div className="stack">
              <button
                className="outline"
                onClick={() =>
                  load({
                    name: 'Untitled workflow',
                    layout: {},
                    spec: { ...starter().spec, steps: [step('step-1', 'worker', '')], concurrency: 1 },
                  })
                }
              >
                <FilePlus2 />
                New blank workflow
              </button>
              <button className="outline" onClick={() => load(starter())}>
                <CirclePlus />
                Research pipeline template
              </button>
              <h3>Saved in this workspace</h3>
              {!state.plans.length && <p>No saved workflows yet.</p>}
              {state.plans.map((p) => (
                <button className="outline" key={p.name} onClick={() => load(p)}>
                  {p.name} · {p.spec.steps.length} steps
                </button>
              ))}
            </div>
          ) : modal === 'settings' || modal === 'save' ? (
            <div className="stack">
              <label>
                Workflow name
                <input value={name} onChange={(e) => patch({ name: e.target.value })} maxLength={72} />
              </label>
              {modal === 'settings' ? (
                <>
                  <label>
                    Parallel slots (1–4)
                    <input
                      type="number"
                      min="1"
                      max="4"
                      value={spec.concurrency}
                      onChange={(e) => update({ concurrency: +e.target.value })}
                    />
                  </label>
                  <label>
                    Timeout in seconds
                    <input
                      type="number"
                      min="1"
                      max="86400"
                      value={spec.timeoutSeconds}
                      onChange={(e) => update({ timeoutSeconds: +e.target.value })}
                    />
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={spec.sharedMemory}
                      onChange={(e) => update({ sharedMemory: e.target.checked })}
                    />
                    Use shared memory for this team
                  </label>
                  <p>Every participant needs a memory grant. Parallel slots use separate temporary workspaces.</p>
                  <button className="primary" onClick={() => show('')}>
                    Done
                  </button>
                </>
              ) : (
                <>
                  <p>
                    This saves step instructions and layout in plaintext in local SQLite. A workflow with the same
                    name will be replaced.
                  </p>
                  <button className="primary" disabled={busy || !name.trim()} onClick={commit}>
                    Save locally
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="stack">
              <p>
                {spec.concurrency} parallel slots · {spec.timeoutSeconds}s timeout · Shared memory{' '}
                {spec.sharedMemory ? 'on' : 'off'}
              </p>
              {steps.map((s) => (
                <div key={s.id}>
                  <b>
                    {title(s.id)} · {s.agent}
                    {s.advisor && ' with ' + s.advisor}
                  </b>
                  {state.agents
                    .filter((a) => a.name === s.agent || a.name === s.advisor)
                    .map((a) => (
                      <p key={a.id}>
                        {a.name} · {a.adapter} / {a.provider} · {a.model} · {a.effort ?? 'Default effort'}
                      </p>
                    ))}
                  {s.advisor && <p>Up to {s.consultations ?? 2} consultations</p>}
                  <p>{s.instruction}</p>
                </div>
              ))}
              <p>
                Outputs are shared along connections and saved locally in plaintext. Live providers may use quota.
              </p>
              <button className="primary" disabled={busy} onClick={commit}>
                <Play />
                Confirm run
              </button>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
