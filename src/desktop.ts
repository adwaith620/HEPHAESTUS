import { fork, spawn } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { writeFileSync, unlinkSync } from 'node:fs'
import { readText } from './brain/files.ts'
import { z } from 'zod'
import { Fault, type Adapter } from './contract.ts'
import type { Store } from './store.ts'

const service = z.strictObject({
  pid: z.int().positive(),
  port: z.int().min(1024).max(65535),
  key: z.string().regex(/^[a-f0-9]{64}$/),
})
const record = (home: string) => join(home, 'studio-control.json')
export async function control(home: string, stop = false, reopen = false) {
  const text = readText(record(home))
  if (!text) return { running: false }
  const s = service.parse(JSON.parse(text))
  try {
    process.kill(s.pid, 0)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ESRCH') return { running: false, stale: true }
    throw new Fault('PERMISSION_DENIED')
  }
  const res = await fetch('http://127.0.0.1:' + s.port + '/control', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + s.key },
    redirect: 'error',
    body: stop ? 'stop' : reopen ? 'open' : 'status',
    signal: AbortSignal.timeout(3000),
  })
  if (!res.ok) throw new Fault('ENDPOINT_UNAVAILABLE')
  return { running: true, pid: s.pid, stopping: stop }
}

function open(link: string) {
  if (!/^http:\/\/127\.0\.0\.1:\d+\/#\w{64}$/.test(link)) throw new Fault('INVALID_CONFIG')
  const [cmd, ...args] =
    process.platform === 'win32'
      ? [join(process.env.SystemRoot!, 'System32', 'rundll32.exe'), 'url.dll,FileProtocolHandler', link]
      : [process.platform === 'darwin' ? '/usr/bin/open' : 'xdg-open', link]
  const child = spawn(cmd!, args, {
    windowsHide: true,
    stdio: 'ignore',
    shell: false,
    env: Object.fromEntries(
      Object.entries(process.env).filter(([k]) =>
        /^(PATH|HOME|DISPLAY|WAYLAND_DISPLAY|XDG_RUNTIME_DIR|DBUS_SESSION_BUS_ADDRESS|SystemRoot|USERPROFILE|LOCALAPPDATA|APPDATA|TEMP)$/i.test(
          k,
        ),
      ),
    ),
  })
  child.on('error', () => console.error('Use the printed private link.'))
  child.unref()
}
export async function background(work: string | undefined, browser: boolean) {
  const child = fork(new URL('./cli.ts', import.meta.url), ['studio', ...(work ? [work] : [])], {
    detached: true,
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  })
  const response = await Promise.race([
    once(child, 'message'),
    once(child, 'exit').then(() => {
      throw new Fault('ENDPOINT_UNAVAILABLE')
    }),
  ])
  const link = z.string().parse(response[0])
  child.disconnect()
  child.unref()
  if (browser) open(link)
  console.log('TALOS Studio is running in the background. Stop with talos stop.\n' + link)
}

export async function launch(
  home: string,
  store: Store,
  adapters: Adapter[],
  browser: boolean,
  announce: (message: string) => void = console.log,
) {
  const { serveStudio } = await import('./studio/server.ts')
  const prior = await control(home, false, browser)
  if (prior.running) {
    if (browser) return announce('Reopened the running TALOS Studio workspace.')
    throw new Fault('SESSION_BUSY')
  }
  const path = record(home)
  if (prior.stale) unlinkSync(path)
  const key = randomBytes(32).toString('hex')
  const stopped = Promise.withResolvers<void>()
  const stop = () => stopped.resolve()
  const studio = await serveStudio(store, adapters, join(home, 'StudioVault'), { key, stop, open })
  const data = JSON.stringify({ port: Number(new URL(studio.link).port), pid: process.pid, key })
  try {
    writeFileSync(path, data, { mode: 0o600, flag: 'wx' })
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
    if (process.send) process.send(studio.link)
    else announce('Open this private Studio link in your browser (Ctrl+C to stop)\n' + studio.link)
    if (browser) open(studio.link)
    await stopped.promise
  } finally {
    await studio.close()
    if (readText(path) === data) unlinkSync(path)
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  }
}
