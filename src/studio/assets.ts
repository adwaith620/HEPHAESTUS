import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync, lstatSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<title>TALOS Studio</title><link rel="stylesheet" href="/app.css">' +
  '<script defer src="/app.js"></script></head><body><div id="root"></div></body></html>'

async function bundle() {
  const { build, stop } = await import('esbuild')
  const result = await build({
    absWorkingDir: fileURLToPath(new URL('../../', import.meta.url)),
    entryPoints: ['src/studio/ui/app.tsx'],
    bundle: true,
    minify: true,
    write: false,
    outfile: 'app.js',
    loader: { '.woff2': 'dataurl' },
    jsx: 'automatic',
    platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'silent',
  }).finally(() => stop())
  const files = new Map<string, [string, string]>([['/', ['text/html', html]]])
  for (const file of result.outputFiles) {
    if (file.path.endsWith('.js')) files.set('/app.js', ['text/javascript', file.text])
    if (file.path.endsWith('.css')) files.set('/app.css', ['text/css', file.text])
  }
  return files
}

const root = fileURLToPath(new URL('../../', import.meta.url))
function path() {
  const digest = createHash('sha256')
  const files = [
    'package-lock.json',
    'src/studio/assets.ts',
    'src/contract.ts',
    'src/roles.ts',
    'src/brain/intent.ts',
    ...readdirSync(join(root, 'src/studio/ui'))
      .sort()
      .map((name) => 'src/studio/ui/' + name),
  ]
  for (const file of files) digest.update(file).update(readFileSync(join(root, file)))
  return join(root, 'node_modules', '.talos-' + digest.digest('hex') + '.json')
}

let compiling: ReturnType<typeof bundle> | undefined
function compile() {
  return (compiling ??= bundle().finally(() => {
    compiling = undefined
  }))
}

// This directory is trusted installed code. Only setup writes a bundle.
export async function prepareStudio() {
  const compiled = await compile()
  writeFileSync(path(), JSON.stringify([...compiled]), { flag: 'wx' })
}

export async function assets() {
  let files: Awaited<ReturnType<typeof bundle>>
  try {
    const file = path(),
      stat = lstatSync(file)
    if (!stat.isFile() || stat.size > 4 * 1024 * 1024 || stat.nlink !== 1) throw Error()
    files = new Map(JSON.parse(readFileSync(file, 'utf8')))
    if (!['/', '/app.js', '/app.css'].every((k) => typeof files.get(k)?.[1] === 'string')) throw Error()
  } catch {
    files = await compile()
  }
  return new Map(
    [...files].map(([key, [type, text]]) => [key, { type, text, gzip: gzipSync(text, { level: 2 }) }]),
  )
}
