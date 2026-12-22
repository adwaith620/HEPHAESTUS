import { AsyncLocalStorage } from 'node:async_hooks'
export const accountContext = new AsyncLocalStorage<{
  id: string
  identity?: string | undefined
  values: Record<string, string>
}>()
// Dynamic reads preserve SDK callers that change their environment between runs.
// No copy into process.env or child environments. A new prefix wins even when empty.
export const env = new Proxy({} as NodeJS.ProcessEnv, {
  get(_, key: string) {
    if (typeof key !== 'string') return
    return (
      accountContext.getStore()?.values[key] ??
      process.env[key] ??
      (key.startsWith('TALOS_') ? process.env['HEPHAESTUS_' + key.slice(6)] : undefined)
    )
  },
})
