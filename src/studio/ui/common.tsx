import { useEffect, useRef, type ReactNode } from 'react'
import { X, Bot, ChevronDown, CircleCheck, CircleX, LoaderCircle } from 'lucide-react'
import type { State } from './api.ts'

export function Modal({
  title,
  children,
  close,
  wide,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const box = ref.current!
    box.showModal()
    return () => box.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      <div className="modal-content">{children}</div>
    </dialog>
  )
}

export function Status({ value }: { value: string }) {
  return (
    <span className={'status ' + value}>
      {value === 'succeeded' ? (
        <CircleCheck />
      ) : value === 'running' || value === 'queued' ? (
        <LoaderCircle className="spin" />
      ) : value === 'failed' ? (
        <CircleX />
      ) : null}
      {value}
    </span>
  )
}

export function AgentSelect({
  state,
  value,
  onChange,
  empty = 'Select an agent',
  exclude,
  label,
}: {
  state: State
  value: string
  onChange: (value: string) => void
  empty?: string
  exclude?: string
  label: string
}) {
  return (
    <div className="select">
      <Bot />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty}</option>
        {state.agents
          .filter((a) => a.name !== exclude)
          .map((a) => (
            <option key={a.id}>{a.name}</option>
          ))}
      </select>
      <ChevronDown />
    </div>
  )
}

export const when = (time: string) =>
  new Date(time).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
export const who = (state: State, id: string) => state.agents.find((a) => a.id === id)?.name ?? (id === 'engine' ? 'Engine' : 'Inactive · ' + id.slice(0, 8))
