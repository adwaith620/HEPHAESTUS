import { useEffect, useState } from 'react'
import { Bot, Boxes, Cable, Cpu, RefreshCw, Search, ShieldAlert } from 'lucide-react'
import { api, message } from './api.ts'
import type { Actions } from '../actions.ts'

type Index = ReturnType<Actions['catalogue']>
export type Profile = Index['profiles'][number]
const format = (text: string) => text.replaceAll('_', ' ').toLowerCase()

export function useCatalogue() {
  const [index, set] = useState<Index>()
  const [error, fail] = useState('')
  useEffect(() => {
    let active = true
    api('catalogue')
      .then((data) => {
        if (active) set(data)
      })
      .catch((e) => {
        if (active) fail(message(e))
      })
    return () => {
      active = false
    }
  }, [])
  return { index, error }
}

export function Policy({ item }: { item: Profile }) {
  return (
    <div className="policy">
      <strong>
        {format(item.classification)} · {format(item.maturity)}
      </strong>
      <p>
        {item.mechanism} · {item.auth} · {item.plan}
      </p>
      <p>{item.restrictions}</p>
      <p>
        {item.installed} · {item.runtime} · {item.modes.join(' / ') || 'Discovery only'}
      </p>
      {item.detail && <p>{item.detail}</p>}
      {item.reason && <p className="hold">{format(item.reason)}</p>}
      <details>
        <summary>Review and setup</summary>
        <p>
          {item.uses}. {item.uncertainty}
        </p>
        <p>
          Reviewed {item.reviewed} · {item.expires ? 'Expires ' + item.expires : 'Offline'}
        </p>
        <p>{item.controls.join(' · ')}. Authentication stays in the native client or launcher.</p>
        {item.classification === 'VERIFIED_CONDITIONAL' && (
          <p>
            After review, set HEPHAESTUS_PERMITS in the launcher for{' '}
            {item.modes.map((m) => [item.adapter, item.provider, item.auth, m].join('/')).join(', ')}.
          </p>
        )}
        <p>
          Interface features ·{' '}
          {Object.entries(item.features)
            .filter(([, v]) => v === 'supported' || v === 'configured')
            .map(([k]) => k)
            .join(', ') || 'Unknown'}
          . Discover to check model-specific settings.
        </p>
        <p>Client platforms · Windows, Linux, macOS. Check vendor availability for this runtime.</p>
        <a href={item.docs} target="_blank" rel="noreferrer">
          Official interface
        </a>{' '}
        ·{' '}
        <a href={item.terms} target="_blank" rel="noreferrer">
          Policy reference
        </a>
      </details>
    </div>
  )
}

export function Catalogue({ connect }: { connect: (profile: Profile) => void }) {
  const { index, error } = useCatalogue()
  const [query, search] = useState('')
  const [category, filter] = useState('All')
  const [busy, set] = useState(false)
  const [failure, fail] = useState('')
  const [cache, update] = useState<Index['registry']>()
  const registry = cache ?? index?.registry
  const matches = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase())
  const profiles = index?.profiles.filter(
    (p) =>
      (category === 'All' ||
        category === p.category ||
        (category === 'ACP' && p.mechanism === 'ACP') ||
        (category === 'Custom' && ['custom', 'private'].includes(p.provider))) &&
      matches([p.display, p.provider, p.adapter, p.mechanism, p.auth, p.classification].join(' ')),
  )
  const external = ['All', 'ACP'].includes(category)
    ? registry?.agents.filter((a) => matches(a.name + ' ' + a.id + ' ' + a.description))
    : []
  async function sync() {
    set(true)
    fail('')
    try {
      update(await api('refreshRegistry'))
    } catch (e) {
      fail(message(e))
    } finally {
      set(false)
    }
  }
  return (
    <>
      <div className="catalog-tools">
        <label>
          <span>
            <Search size={16} /> Search integrations
          </span>
          <input
            placeholder="Agent, provider or protocol"
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <label>
          Category
          <select aria-label="Category" value={category} onChange={(e) => filter(e.target.value)}>
            {['All', 'Native', 'General purpose', 'API', 'Local', 'ACP', 'Community', 'Custom', 'Offline'].map(
              (c) => (
                <option key={c}>{c}</option>
              ),
            )}
          </select>
        </label>
        <button className="outline" disabled={busy} onClick={sync}>
          <RefreshCw />
          {busy ? 'Fetching…' : 'Refresh ACP registry'}
        </button>
      </div>
      <p role="status">
        {error ||
          failure ||
          (!index
            ? 'Loading catalogue…'
            : registry
              ? 'ACP registry ' + registry.version + ' · ' + new Date(registry.fetched).toLocaleString()
              : 'No cached ACP registry. Refresh reads public metadata only.')}
      </p>
      {profiles && !profiles.length && !external?.length && <div className="empty">No matching integrations.</div>}
      <div className="cards integrations">
        {profiles?.map((item) => (
          <article key={item.adapter + item.provider + item.auth} className="card">
            <div className="row">
              <span className="glyph">
                {!item.modes.length ? <ShieldAlert /> : item.adapter === 'managed' ? <Cpu /> : <Bot />}
              </span>
              <h2>{item.display}</h2>
            </div>
            <Policy item={item} />
            <div className="row">
              <small>{item.configured} registered</small>
              <button className="outline push" disabled={!item.active} onClick={() => connect(item)}>
                <Cable />
                {item.active ? 'Connect' : 'Disabled'}
              </button>
            </div>
          </article>
        ))}
        {external?.map((item) => (
          <article key={item.id} className="card">
            <div className="row">
              <span className="glyph">
                <Boxes />
              </span>
              <h2>{item.name}</h2>
            </div>
            <p>ACP registry · {item.version}</p>
            <p>{item.description}</p>
            <p>
              {item.distribution.join(', ')} · {item.systems.join(', ') || 'OS unknown'}
            </p>
            <p>Discovered · pending review · {item.installed} · auth unknown</p>
            {item.repository && (
              <a href={item.repository} target="_blank" rel="noreferrer">
                Registry project link
              </a>
            )}
          </article>
        ))}
      </div>
    </>
  )
}
