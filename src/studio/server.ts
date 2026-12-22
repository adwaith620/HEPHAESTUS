import { randomBytes, timingSafeEqual } from 'node:crypto'
import { once } from 'node:events'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { assets } from './assets.ts'
import { ZodError } from 'zod'
import { Fault, safeCode, type Adapter } from '../contract.ts'
import type { Store } from '../store.ts'
import { createRuntime, type Actions } from './actions.ts'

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

export async function serveStudio(store: Store, adapters: Adapter[], localVault?: string, control?:{key:string,stop:()=>void,open?:(link:string)=>void}) {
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
    if(control && req.method==='POST' && path==='/control'){
      const provided=Buffer.from(req.headers.authorization??''), secret=Buffer.from('Bearer ' + control.key)
      if(req.headers.origin || provided.length!==secret.length || !timingSafeEqual(provided,secret))return deny(403)
      let action=''
      try{for await(const chunk of req){action+=chunk;if(action.length>10)return deny(400)}}catch{return deny(400)}
      if(!['status','stop','open'].includes(action))return deny(400)
      res.end('ok',()=>{
        if(action==='stop')control.stop()
        if(action==='open')control.open?.('http://'+host+'/#'+token)
      })
      return
    }
    const asset = files.get(path)
    if (req.method === 'GET' && asset) {
      const compressed=req.headers['accept-encoding']?.split(',').some(v=>v.trim()==='gzip')
      res.writeHead(200, { 'content-type': asset.type + '; charset=utf-8',vary:'Accept-Encoding',
        ...(compressed&&{'content-encoding':'gzip'}) })
      res.end(compressed?asset.gzip:asset.text)
      return
    }
    if (req.method !== 'POST' || !path.startsWith('/api/')) return deny(404)
    const supplied = Buffer.from(req.headers.authorization ?? '')
    if (req.headers.origin !== 'http://' + host || supplied.length !== expected.length || !timingSafeEqual(supplied, expected) ||
        req.headers['content-type'] !== 'application/json' ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return deny(403)
    const action = path.slice(5)
    const limited = ['register', 'discover', 'git', 'edit', 'probe', 'refreshRegistry','inspectProfile'].includes(action)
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
        if(action==='shutdown' && control && data && typeof data==='object' && 'confirm' in data && data.confirm===true){
          res.end('true',control.stop);return
        }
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
