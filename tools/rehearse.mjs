import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const npm = process.env.npm_execpath
assert(npm && isAbsolute(npm), 'Use npm run release:rehearse')
const base = 'hephaestus-' + JSON.parse(readFileSync('package.json', 'utf8')).version
const options = { stdio: 'inherit', windowsHide: true }
const build = () => {
  execFileSync(process.execPath, ['tools/release.mjs'], options)
  const sums = readFileSync(join('dist', base + '.sha256'), 'utf8')
  assert.equal(sums, ['.tar.gz', '.inventory.json'].map(ext => {
    const hash = createHash('sha256').update(readFileSync(join('dist', base + ext))).digest('hex')
    return hash + '  ' + base + ext + '\n'
  }).join(''))
  return sums
}
assert.equal(build(), build(), 'Repeated builds differ')
execFileSync(process.execPath, ['tools/release.mjs', '--verify'], options)
const dir = mkdtempSync(join(tmpdir(), 'heph-rc-'))
try {
  execFileSync('tar', ['-xzf', join('dist', base + '.tar.gz'), '-C', dir], options)
  for (const task of ['setup', 'release:check', 'verify']) {
    execFileSync(process.execPath, [npm, 'run', task], { ...options, cwd: join(dir, base) })
  }
  console.log('Repeated builds, extraction, clean installation and verification passed.')
} finally { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }) }
