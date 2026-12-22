import { useState } from 'react'
import type { Actions } from '../actions.ts'
import { api, message, type Props, type Page } from './api.ts'
import { Modal } from './common.tsx'

export function Setup({ state, refresh, notify, go }: Props & { go: (page: Page) => void }) {
  const [step, next] = useState(0)
  const [background, keep] = useState(state.background)
  const [report, display] = useState<Awaited<ReturnType<Actions['diagnostics']>>>()
  async function finish(page: Page) {
    try {
      await api('setup', { complete: true, background })
      await refresh()
      go(page)
    } catch (e) {
      notify(message(e))
    }
  }
  return (
    <Modal title="Welcome to TALOS" close={() => void finish('Workflows')}>
      <div className="stack">
        <strong>Many minds. One machine. · {step + 1} / 3</strong>
        {step === 0 && (
          <>
            <h2>Check this computer</h2>
            <p>
              {state.platform} · Node {state.version} · {state.workspace}
            </p>
            <p>
              Start with the offline mock or connect a native client. Credentials stay with the provider or your
              private launcher.
            </p>
            <p>
              Installation guides ·{' '}
              <a target="_blank" rel="noreferrer" href="https://developers.openai.com/codex/cli/">
                Codex
              </a>{' '}
              ·{' '}
              <a target="_blank" rel="noreferrer" href="https://antigravity.google/docs/cli/">
                Antigravity
              </a>
            </p>
            <button
              onClick={() =>
                api('diagnostics')
                  .then(display)
                  .catch((e) => notify(message(e)))
              }
            >
              Check installed tools
            </button>
            {report && (
              <p>
                {Object.entries(report.binariesFound)
                  .map(([name, ok]) => name + (ok ? ' found' : ' missing'))
                  .join(' · ')}
                . Sign-in is checked separately.
              </p>
            )}
          </>
        )}
        {step === 1 && (
          <>
            <h2>Choose memory and permissions</h2>
            <p>{state.vault ?? 'No vault selected. Memory is optional.'}</p>
            {!state.vault && state.localVault && (
              <button
                onClick={() =>
                  api('enableVault', { confirm: true })
                    .then(refresh)
                    .catch((e) => notify(message(e)))
                }
              >
                Create private local vault
              </button>
            )}
            <p>
              For an existing vault use talos setup with the absolute directory. Enable project tracking and choose
              handover readers in Settings. Personal changes always require approval.
            </p>
          </>
        )}
        {step === 2 && (
          <>
            <h2>Choose how to launch</h2>
            <label className="row">
              <input type="checkbox" checked={background} onChange={(e) => keep(e.target.checked)} />
              Keep the desktop launcher running in the background after closing the window
            </label>
            <p>
              Applies on the next desktop launch. Stop with talos stop. Remote access is optional and starts
              disabled.
            </p>
            <p>
              In Settings check a provider profile, then choose Agents to name an agent and select its model,
              effort and main role.
            </p>
          </>
        )}
        <div className="row">
          <button onClick={() => finish('Workflows')}>Skip setup</button>
          {step > 0 && <button onClick={() => next(step - 1)}>Back</button>}
          {step < 2 ? (
            <button className="primary" onClick={() => next(step + 1)}>
              Continue
            </button>
          ) : (
            <button className="primary" onClick={() => finish('Settings')}>
              Finish setup
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}
