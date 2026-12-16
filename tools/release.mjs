import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { confidential } from '../src/privacy.ts'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const read = path => readFileSync(path, 'utf8')
const pkg = JSON.parse(read('package.json'))
const lock = JSON.parse(read('package-lock.json'))
const check = (ok, reason) => { if (!ok) throw Error(reason) }
check(pkg.private && pkg.license === 'Apache-2.0' && /^0\.\d+\.\d+-rc\.\d+$/.test(pkg.version), 'Review release metadata.')
check(lock.version === pkg.version && lock.packages[''].version === pkg.version, 'Lockfile version mismatch.')
for (const path of ['README.md', 'LICENSE', 'SECURITY.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'docs/release.md',
  'docs/audit.md', 'docs/performance.md', 'THIRD_PARTY_NOTICES.md']) check(read(path).length, 'Missing ' + path)
check(read('CHANGELOG.md').includes(pkg.version), 'Update the changelog.')
const licenses = new Set(['MIT', 'Apache-2.0', 'OFL-1.1', 'ISC'])
const components = Object.entries(lock.packages).filter(([path]) => path).map(([path, item]) => {
  check(licenses.has(item.license), 'Review license for ' + path)
  check(new URL(item.resolved).origin === 'https://registry.npmjs.org' &&
    /^sha512-[A-Za-z0-9+/]+=*$/.test(item.integrity), 'Review source or hash for ' + path)
  return { path, version: item.version, license: item.license, source: item.resolved,
    integrity: item.integrity, development: !!item.dev, optional: !!item.optional }
})
console.log('Release metadata and ' + components.length + ' locked component records checked.')
if (process.argv[2] === '--check') process.exit(0)

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true })
check(!git('status', '--porcelain').trim(), 'Prepare from a clean checkout.')
const commit = git('rev-parse', 'HEAD').trim()
const entries = git('ls-tree', '-r', '-z', commit).split('\0').filter(Boolean)
for (const entry of entries) {
  const [mode, path] = entry.split('\t')
  check(/^100(644|755) blob /.test(mode) &&
    /^(?:[A-Za-z_]+\.md|LICENSE|package(?:-lock)?\.json|tsconfig\.json|\.gitignore|\.gitattributes|\.github\/workflows\/ci\.yml|docs\/[\w-]+\.(?:md|png)|examples\/[\w-]+\.json|(?:src|tools|test)\/[\w./-]+\.(?:ts|tsx|mjs|css))$/.test(path),
    'Review unexpected path in release tree.')
  if (!path.endsWith('.png')) {
    const text = git('show', commit + ':' + path)
    check(!confidential(text) && !/127\.0\.0\.1:\d+\/#[a-f0-9]{64}/i.test(text), 'Review potential secret in ' + path)
  }
}
const name = 'hephaestus-' + pkg.version
mkdirSync('dist', { recursive: true })
const archive = name + '.tar.gz'
const inventory = name + '.inventory.json'
git('archive', '--format=tar.gz', '--prefix=' + name + '/', '--output=' + join('dist', archive), commit)
writeFileSync(join('dist', inventory), JSON.stringify({ version: pkg.version, commit, components }, null, 2) + '\n')
const digest = path => createHash('sha256').update(readFileSync(join('dist', path))).digest('hex')
const hashes = [archive, inventory].map(file => digest(file) + '  ' + file).join('\n') + '\n'
writeFileSync(join('dist', name + '.sha256'), hashes)
console.log(commit + '\n' + hashes)
