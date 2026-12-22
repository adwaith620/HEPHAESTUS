import { chromium } from 'playwright-core'
import { fork } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir, cpus } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
if (process.argv[2]) {
  const { Store } = await import('../src/store.ts')
  const { serveStudio } = await import('../src/studio/server.ts')
  const { mock } = await import('../src/mock.ts')
  const t = performance.now(),
    s = new Store(join(process.argv[2], 'core.sqlite')),
    db = performance.now() - t
  const service = await serveStudio(s, [mock])
  process.send({ url: service.link, db })
  process.once('message', async () => {
    const cpu = process.cpuUsage()
    setTimeout(async () => {
      process.send({ cpu: process.cpuUsage(cpu), rss: process.memoryUsage().rss })
      await service.close()
      s.close()
      process.disconnect()
    }, 2000)
  })
} else {
  const b = await chromium.launch({ channel: process.env.STUDIO_BROWSER ?? 'msedge', headless: true }),
    dir = mkdtempSync(join(tmpdir(), 'perf-'))
  console.log(cpus()[0].model)
  try {
    for (let i = 0; i < 3; i++) {
      const p = await b.newPage(),
        t = performance.now(),
        c = fork(import.meta.filename, [dir], {
          windowsHide: true,
          env: { ...process.env, TALOS_VAULT: '', TALOS_READERS: '' },
        })
      const [{ url, db }] = await once(c, 'message'),
        ready = performance.now()
      await p.goto(url)
      await p.locator('.node').first().waitFor({ timeout: 5000 })
      const interactive = performance.now() - t,
        bytes = await p.evaluate(() =>
          performance.getEntriesByType('resource').reduce((a, r) => a + r.encodedBodySize, 0),
        )
      c.send('sample')
      const [stats] = await once(c, 'message'),
        stop = performance.now()
      await once(c, 'exit')
      console.log(
        JSON.stringify({ db, ready: ready - t, interactive, bytes, ...stats, stop: performance.now() - stop }),
      )
      await p.close()
    }
  } finally {
    await b.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}
