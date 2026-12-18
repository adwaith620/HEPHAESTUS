import type { Adapter, Execution } from '../../src/contract.ts'

// Only this test helper maps an offline registration to a scripted peer.
export function fixtureAdapter(adapter: Adapter, provider: string): Adapter {
  const bind = (run: Execution) => ({ ...run, agent: { ...run.agent, provider } })
  return {
    key: 'mock',
    discover: (_, ...args) => adapter.discover(provider, ...args),
    execute: (run) => adapter.execute(bind(run)),
    ...(adapter.executeConnected && {
      executeConnected: (ctx) =>
        adapter.executeConnected!({
          ...ctx,
          agent: { ...ctx.agent, provider },
          prepare: (info) => bind(ctx.prepare(info)),
        }),
    }),
  }
}
