import { useEffect, useRef, useState } from 'react'
import { ArrowUp, AtSign, Bot, MessagesSquare, Plus, Square } from 'lucide-react'
import { api, message, stream, type Props } from './api.ts'
import { Status } from './common.tsx'

type Turn = {
  name: string
  prompt: string
  output: string
  id?: string
  state: string
  error?: string
  session?: boolean
}
export type Destination = { name: string; resume?: string }

export function Chat({
  state,
  refresh,
  notify,
  target,
  route,
  add,
}: Props & {
  target: Destination
  route: (target: Destination) => void
  add: () => void
}) {
  const [turns, set] = useState<Turn[]>([])
  const [prompt, write] = useState('')
  const [busy, wait] = useState(false)
  const [mention, list] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const sessions = useRef(new Map<string, string>())
  const sessionKey = (name: string) => {
    const item = state.agents.find(a => a.name === name)
    return item?.id + '-' + item?.revision
  }
  const agent = target.name ? state.agents.find(a => a.name === target.name)?.name : state.team.main || state.agents[0]?.name
  const history = turns.filter((t) => !target.name || target.name === t.name)
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest' })
  }, [turns, target])
  useEffect(() => {
    if (target.resume) sessions.current.set(sessionKey(target.name), target.resume)
  }, [target])
  function select(name: string) {
    route({ name })
    list(false)
  }
  async function send() {
    if (busy || !prompt.trim()) return
    const match = /^@([\w-]+)(?:\s+|$)/.exec(prompt.trim())
    const name = match ? state.agents.find((a) => a.name.toLowerCase() === match[1]!.toLowerCase())?.name : agent
    if (!name) {
      notify('Choose a registered agent.')
      return
    }
    const text = prompt
      .trim()
      .slice(match?.[0].length ?? 0)
      .trim()
    if (!text) {
      notify('Add a message after the mention.')
      return
    }
    const resume = sessions.current.get(sessionKey(name))
    if (target.name && target.name !== name) select(name)
    list(false)
    write('')
    wait(true)
    const index = turns.length
    const item: Turn = { name, prompt: text, output: '', state: 'sending' }
    set([...turns, item])
    function update(fields: Partial<Turn>) {
      Object.assign(item, fields)
      set((prev) => prev.map((t, i) => (i === index ? { ...item } : t)))
    }
    try {
      await stream({ name, prompt: text, resume }, (packet) => {
        if ('id' in packet) update({ id: packet.id, state: 'queued' })
        else if ('text' in packet) update({ output: item.output + packet.text, state: 'running' })
        else {
          const { output, task } = packet.result
          if (task.state === 'succeeded' && task.hasSession) sessions.current.set(sessionKey(name), task.id)
          update({
            state: task.state,
            output: output ?? '',
            ...(task.error && { error: message(Error(task.error)) }),
          })
        }
      })
      await refresh()
    } catch (e) {
      update({ state: 'failed', error: message(e), output: '' })
    } finally {
      wait(false)
      input.current?.focus()
    }
  }
  const active = turns.at(-1)
  return (
    <div className="chat">
      <div className="chatlist">
        <button className={!target.name ? 'active' : ''} onClick={() => select('')}>
          <MessagesSquare />
          Unified chat
        </button>
        {state.agents.map((a) => (
          <button className={target.name === a.name ? 'active' : ''} key={a.id} onClick={() => select(a.name)}>
            <Bot />
            {a.name}
          </button>
        ))}
        <button onClick={add}>
          <Plus />
          New agent
        </button>
      </div>
      <div className="thread">
        <header>
          <h2>{target.name || 'Unified chat'}</h2>
          <button
            className="push outline"
            disabled={busy || !agent}
            onClick={() => {
              if (target.name) sessions.current.delete(sessionKey(target.name))
              else sessions.current.clear()
              set(turns.filter((t) => target.name && t.name !== target.name))
              select(target.name)
            }}
          >
            <Plus />
            New session
          </button>
        </header>
        <div className="scroll">
          {!history.length && (
            <div className="empty">
              <MessagesSquare />
              <h2>{agent ? 'Start a conversation' : 'Connect an agent to chat'}</h2>
              <p>
                {agent
                  ? 'Start with @name to route a message to one agent. Only that agent receives your message.'
                  : 'Add a native harness, an API profile or the offline mock.'}
              </p>
              {!agent && (
                <button className="primary" onClick={add}>
                  <Plus />
                  New agent
                </button>
              )}
            </div>
          )}
          {history.map((t, i) => (
            <div key={i} className="exchange">
              <pre className="mine">{t.prompt}</pre>
              <div className="row">
                <Bot />
                <b>{t.name}</b>
                <Status
                  value={
                    state.tasks.find((item) => item.id === t.id && state.active.includes(item.id))?.state ?? t.state
                  }
                />
              </div>
              <pre>{t.error ?? t.output}</pre>
            </div>
          ))}
          <div ref={bottom} />
        </div>
        <div className="compose">
          {mention && (
            <div className="choices">
              {state.agents.map((a) => (
                <button
                  key={a.id}
                  onClick={() => {
                    write('@' + a.name + ' ' + prompt.replace(/^@[\w-]*\s*/, ''))
                    list(false)
                    input.current?.focus()
                  }}
                >
                  @{a.name}
                </button>
              ))}
            </div>
          )}
          <textarea
            ref={input}
            aria-label="Message"
            placeholder={agent ? 'Message ' + agent + ' or @mention an agent' : 'Choose an agent first'}
            value={prompt}
            onChange={(e) => {
              write(e.target.value)
              list(/^@[\w-]*$/.test(e.target.value))
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void send()
              }
            }}
          />
          <div className="row">
            <button title="Mention an agent" onClick={() => list(!mention)}>
              <AtSign />
            </button>
            <small>
              {agent && sessions.current.has(sessionKey(agent)) ? 'Continuing session' : 'New turn'} · Providers may retain
              chat history
            </small>
            {busy ? (
              <button
                className="danger push"
                disabled={!active?.id}
                onClick={() => void api('cancel', { id: active?.id }).catch((e) => notify(message(e)))}
              >
                <Square />
                Stop
              </button>
            ) : (
              <button
                className="primary push"
                aria-label="Send message"
                disabled={!agent || !prompt.trim()}
                onClick={send}
              >
                <ArrowUp />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
