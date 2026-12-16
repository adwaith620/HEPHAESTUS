import { useEffect, useRef, useState, type PointerEvent } from 'react'
import {
  Bot,
  Search,
  ChartNoAxesCombined,
  ClipboardList,
  FileText,
  ShieldCheck,
  CodeXml,
  Plus,
  Minus,
  Maximize,
  Network,
  GripVertical,
  Ellipsis,
  Link2,
  UserRound,
} from 'lucide-react'
import type { Step } from '../../flow/model.ts'
import { Status } from './common.tsx'

export type Point = { x: number; y: number }
export type Layout = Record<string, Point>
export type Node = {
  id: string
  role: Step['role']
  agent: string
  needs: string[]
  advisor?: string | null | undefined
  state?: string
}
export const title = (id: string) => (id[0]?.toUpperCase() ?? '') + id.slice(1).replace(/[-_]/g, ' ')
const w = 230,
  h = 96
const gap = 48

export function auto(nodes: Node[]): Layout {
  const levels = new Map<string, number>()
  function place(node: Node, path = new Set<string>()): number {
    if (path.has(node.id)) return 0
    if (levels.has(node.id)) return levels.get(node.id)!
    const depth = Math.max(
      0,
      ...nodes
        .filter((n) => node.needs.includes(n.id))
        .map((parent) => 1 + place(parent, new Set([...path, node.id]))),
    )
    levels.set(node.id, depth)
    return depth
  }
  nodes.forEach((node) => place(node))
  const result: Layout = {}
  for (const level of new Set(levels.values())) {
    const row = nodes.filter((n) => levels.get(n.id) === level)
    row.forEach((node, index) => {
      result[node.id] = { x: (index - (row.length - 1) / 2) * (w + gap), y: level * (h + 68) }
    })
  }
  return result
}

export function Glyph({ role }: { role: string }) {
  const Icon =
    role === 'planner'
      ? ClipboardList
      : role === 'researcher'
        ? Search
        : role === 'reviewer' || role === 'tester'
          ? ShieldCheck
          : role === 'developer'
            ? CodeXml
            : role === 'specialist' || role === 'auditor'
              ? ChartNoAxesCombined
              : role === 'main'
                ? FileText
                : Bot
  return (
    <span className={'glyph ' + role}>
      <Icon />
    </span>
  )
}

export function Graph({
  nodes,
  selected,
  select,
  layout,
  move,
  link,
}: {
  nodes: Node[]
  selected: string
  select: (id: string) => void
  layout: Layout
  move?: (layout: Layout) => void
  link?: (from: string, to: string) => void
}) {
  const canvas = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 600, height: 550 })
  const [zoom, setZoom] = useState<number | null>(null)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [source, setSource] = useState('')
  const [ghost, setGhost] = useState<{ id: string; point: Point } | null>(null)
  const drag = useRef<{ id: string; start: Point; origin: Point; moved: boolean } | null>(null)
  useEffect(() => {
    const ob = new ResizeObserver(([entry]) => entry && setSize(entry.contentRect))
    ob.observe(canvas.current!)
    return () => ob.disconnect()
  }, [])
  const positions = { ...auto(nodes), ...layout }
  const points = nodes.map((n) => positions[n.id]!)
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y)
  const left = Math.min(...xs),
    top = Math.min(...ys)
  const width = Math.max(...xs) - left + w,
    height = Math.max(...ys) - top + h
  const fit = Math.max(0.05, Math.min(1, (size.width - 60) / width, (size.height - 100) / height))
  const scale = zoom ?? fit
  const offset = {
    x: (size.width - width * scale) / 2 - left * scale + pan.x,
    y: (size.height - height * scale) / 2 - top * scale + pan.y - 8,
  }
  if (ghost) positions[ghost.id] = ghost.point
  function reset() {
    setZoom(null)
    setPan({ x: 0, y: 0 })
    setSource('')
  }
  function begin(e: PointerEvent, id: string) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, .zoom')) return
    e.stopPropagation()
    drag.current = { id, start: { x: e.clientX, y: e.clientY }, origin: id ? positions[id]! : pan, moved: false }
    canvas.current!.setPointerCapture(e.pointerId)
  }
  function update(e: PointerEvent) {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.start.x,
      dy = e.clientY - d.start.y
    if (Math.abs(dx) + Math.abs(dy) < 4 && !d.moved) return
    d.moved = true
    if (d.id && move) setGhost({ id: d.id, point: { x: d.origin.x + dx / scale, y: d.origin.y + dy / scale } })
    if (!d.id) setPan({ x: d.origin.x + dx, y: d.origin.y + dy })
  }
  function pick(id: string) {
    if (source && source !== id) link?.(source, id)
    setSource('')
    select(id)
  }
  function end() {
    const d = drag.current
    if (ghost && d?.moved) {
      const next = nodes.map((n) => positions[n.id]!)
      const x = (Math.min(...next.map((p) => p.x)) + Math.max(...next.map((p) => p.x)) + w) / 2
      const y = (Math.min(...next.map((p) => p.y)) + Math.max(...next.map((p) => p.y)) + h) / 2
      setZoom(scale)
      setPan({ x: offset.x + x * scale - size.width / 2, y: offset.y + y * scale - size.height / 2 + 8 })
      move?.(positions)
    } else if (d?.id) pick(d.id)
    else setSource('')
    setGhost(null)
    drag.current = null
  }
  return (
    <div
      ref={canvas}
      className="canvas"
      onPointerDown={(e) => begin(e, '')}
      onPointerMove={update}
      onPointerUp={end}
      onPointerCancel={() => {
        drag.current = null
        setGhost(null)
      }}
    >
      <div
        className="world"
        style={{ transform: 'translate(' + offset.x + 'px,' + offset.y + 'px) scale(' + scale + ')' }}
      >
        <svg className="wires" aria-hidden="true">
          {nodes.flatMap((node) =>
            node.needs.map((dep) => {
              const a = positions[dep],
                b = positions[node.id]
              if (!a || !b) return null
              const x = a.x + w / 2,
                y = a.y + h,
                tx = b.x + w / 2,
                ty = b.y
              const dy = Math.max(30, (ty - y) * 0.55)
              const between = points.filter((p) => p.y > y && p.y + h < ty)
              const skip = between.some((p) => p.x < Math.max(x, tx) && p.x + w > Math.min(x, tx))
              const edge = Math.max(...between.map((p) => p.x + w)) + 24
              const path = skip
                ? `M${x} ${y} C${x} ${y + 40} ${edge} ${y} ${edge} ${y + 60} V${ty - 60} C${edge} ${ty} ${tx} ${ty - 40} ${tx} ${ty}`
                : `M${x} ${y} C${x} ${y + dy}, ${tx} ${ty - dy}, ${tx} ${ty}`
              return <path key={dep + '>' + node.id} d={path} className={node.state === 'running' ? 'current' : ''} />
            }),
          )}
        </svg>
        {nodes.map((node) => {
          const p = positions[node.id]!
          return (
            <div
              key={node.id}
              className={'node ' + (selected === node.id ? 'chosen ' : '') + (source === node.id ? 'source' : '')}
              role="button"
              tabIndex={0}
              aria-label={'Step ' + title(node.id)}
              aria-pressed={selected === node.id}
              onPointerDown={(e) => begin(e, node.id)}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && ['Enter', ' '].includes(e.key)) pick(node.id)
              }}
              style={{ width: w, height: h, left: p.x, top: p.y }}
            >
              {node.needs.length > 0 && <span className="port in" />}
              <div className="node-top">
                <Glyph role={node.role} />
                <div>
                  <strong>{title(node.id)}</strong>
                  <small>{title(node.role)}</small>
                </div>
                {move && <GripVertical className="grip" />}
              </div>
              <div className="node-foot">
                <UserRound />
                {node.agent || 'Unassigned'}
                {node.state ? (
                  <Status value={node.state} />
                ) : node.advisor ? (
                  <span title={node.advisor}>
                    <Link2 /> {node.advisor}
                  </span>
                ) : (
                  <button aria-label={'Configure ' + node.id} onClick={() => pick(node.id)}>
                    <Ellipsis />
                  </button>
                )}
              </div>
              {link ? (
                <button
                  className="port out"
                  title="Connect to another step"
                  aria-label={'Connect ' + node.id}
                  onClick={() => setSource(source === node.id ? '' : node.id)}
                />
              ) : (
                nodes.some((n) => n.needs.includes(node.id)) && <span className="port out" />
              )}
            </div>
          )
        })}
      </div>
      {source && (
        <button className="hint" onClick={() => setSource('')}>
          Choose a destination or cancel
        </button>
      )}
      <div className="zoom">
        <button title="Zoom out" onClick={() => setZoom(Math.max(0.05, scale / 1.2))}>
          <Minus />
        </button>
        <button title="Reset zoom" onClick={() => setZoom(1)}>
          {Math.round(scale * 100)}%
        </button>
        <button title="Zoom in" onClick={() => setZoom(Math.min(2, scale * 1.2))}>
          <Plus />
        </button>
        <i />
        <button title="Fit to view" onClick={reset}>
          <Maximize />
        </button>
        {move && (
          <button
            title="Auto layout"
            onClick={() => {
              move({})
              reset()
            }}
          >
            <Network />
          </button>
        )}
      </div>
      <span className="map-count">
        {nodes.length} steps · {nodes.reduce((sum, n) => sum + n.needs.length, 0)} links
      </span>
    </div>
  )
}
