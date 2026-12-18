import { randomBytes, timingSafeEqual } from 'node:crypto'
import { once } from 'node:events'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { ZodError } from 'zod'
import { Fault, safeCode, type Adapter } from '../contract.ts'
import type { Store } from '../store.ts'
import { createRuntime, type Actions } from './actions.ts'

const html = '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<title>Hephaestus Studio</title><link rel="stylesheet" href="/app.css">' +
  '<script defer src="/app.js"></script></head><body><div id="root"></div></body></html>'

async function assets() {
  const result = await build({
    absWorkingDir: fileURLToPath(new URL('../../', import.meta.url)),
    entryPoints: ['src/studio/ui/app.tsx'], bundle: true, minify: true, write: false,
    outfile: 'app.js', loader: { '.woff2': 'dataurl' }, jsx: 'automatic', platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent',
  })
  const files = new Map<string, [string, string]>([['/', ['text/html', html]]])
  for (const file of result.outputFiles) {
    if (file.path.endsWith('.js')) files.set('/app.js', ['text/javascript', file.text])
    if (file.path.endsWith('.css')) files.set('/app.css', ['text/css', file.text])
  }
  return files
}

async function body(req: IncomingMessage) {
  let size = 0
  const chunks: Buffer[] = []
  for await (const part of req) {
    size += part.length
    if (size > 1024 * 1024) throw new Fault('INVALID_CONFIG')
    chunks.push(part)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
}

export async function serveStudio(store: Store, adapters: Adapter[], localVault?: string) {
  const files = await assets()
  const runtime = createRuntime(store, adapters, localVault)
  const token = randomBytes(32).toString('hex')
  const expected = Buffer.from('Bearer ' + token)
  let host = ''
  let busy = 0
  const active = new Set<Promise<void>>()
  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
    const task = handle(req, res)
    active.add(task)
    void task.finally(() => active.delete(task))
  })

  async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; font-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    const deny = (status: number) => { res.writeHead(status); res.end() }
    const path = req.url ?? ''
    if (req.headers.host !== host || !host) return deny(403)
    const asset = files.get(path)
    if (req.method === 'GET' && asset) {
      res.writeHead(200, { 'content-type': asset[0] + '; charset=utf-8' })
      res.end(asset[1])
      return
    }
    if (req.method !== 'POST' || !path.startsWith('/api/')) return deny(404)
    const supplied = Buffer.from(req.headers.authorization ?? '')
    if (req.headers.origin !== 'http://' + host || supplied.length !== expected.length || !timingSafeEqual(supplied, expected) ||
        req.headers['content-type'] !== 'application/json' ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return deny(403)
    const action = path.slice(5)
    const limited = ['register', 'discover', 'git', 'edit', 'probe', 'refreshRegistry'].includes(action)
    if (limited && busy >= 3) return deny(429)
    if (limited) busy++
    try {
      const data = await body(req)
      runtime.check()
      if (action === 'chat') {
        const disconnect = new AbortController()
        res.on('close', () => disconnect.abort())
        res.setHeader('Content-Type', 'application/x-ndjson')
        await runtime.chat(data, packet => {
          if (!res.destroyed) res.write(JSON.stringify(packet) + '\n')
        }, disconnect.signal)
        res.end()
      } else {
        if (!Object.hasOwn(runtime.actions, action)) return deny(404)
        const result = await runtime.actions[action as keyof Actions](data)
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(result))
      }
    } catch (error) {
      const code = error instanceof ZodError || error instanceof SyntaxError ? 'INVALID_CONFIG' : safeCode(error, 'STORE_ERROR')
      if (!res.headersSent) res.writeHead(400, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: code }) + '\n')
    } finally { if (limited) busy-- }
  }

  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Fault('INVALID_CONFIG')
  host = '127.0.0.1:' + address.port
  return {
    link: 'http://' + host + '/#' + token,
    async close() {
      runtime.stop()
      const closed = new Promise<void>(resolve => server.close(() => resolve()))
      server.closeAllConnections()
      await closed
      await Promise.allSettled([...active])
      await runtime.close()
    },
  }
}
