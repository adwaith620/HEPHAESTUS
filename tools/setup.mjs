import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'

const [major, minor] = process.versions.node.split('.').map(Number)
if (!((major === 24 && minor >= 12) || (major === 26 && minor >= 4))) {
  throw Error('Use Node 24.12+ or 26.4+ within those major versions.')
}
const npm = process.env.npm_execpath
if (!npm || !isAbsolute(npm)) throw Error('Use npm run setup from the package directory.')
const cwd = fileURLToPath(new URL('..', import.meta.url))
const install = spawnSync(process.execPath, [npm, 'ci', '--include=dev', '--ignore-scripts', '--no-audit', '--no-fund'], {
  cwd, stdio: 'inherit', windowsHide: true,
})
if (install.status !== 0) throw Error('Locked installation failed.')
const home = mkdtempSync(join(tmpdir(), 'talos-install-'))
try {
  const env = { ...process.env, TALOS_HOME: home, TALOS_VAULT: '', TALOS_READERS: '' }
  function cli(...args) {
    const child = spawnSync(process.execPath, ['src/cli.ts', ...args], { cwd, encoding: 'utf8', env, windowsHide: true })
    if (child.status !== 0) throw Error('CLI installation check failed.')
    return JSON.parse(child.stdout)
  }
  cli('register', 'examples/atlas.json')
  if (cli('run', 'Atlas', 'installation check').task.state !== 'succeeded' || cli('doctor').schema !== 2) {
    throw Error('State or dispatch check failed.')
  }
  await import('esbuild').then(({ transformSync }) => transformSync('const ok: boolean = true', { loader: 'ts' }))
  await (await import('../src/studio/assets.ts')).prepareStudio()
  console.log('Installation verified in a disposable registry. Start with npm run studio.')
} finally { rmSync(home, { recursive: true, force: true, maxRetries: 3 }) }
