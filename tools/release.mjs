import { execFileSync } from 'node:child_process'
import { artifactReader, checksums, releaseName, verifyArtifacts } from './artifacts.ts'
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { confidential } from '../src/privacy.ts'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const read = path => readFileSync(path, 'utf8')
const pkg = JSON.parse(read('package.json'))
const lock = JSON.parse(read('package-lock.json'))
const check = (ok, reason) => { if (!ok) throw Error(reason) }
const name = releaseName(pkg.version)
check(pkg.private === true && pkg.name === '@adwaith620/talos' && pkg.license === 'Apache-2.0', 'Review release metadata.')
check(pkg.repository === 'github:adwaith620/TALOS' && lock.name === pkg.name &&
  lock.packages[''].name === pkg.name, 'Repository or lockfile identity mismatch.')
const args = process.argv.slice(2)
const [mode, directory = 'dist'] = args
check(args.length === 0 || (mode === '--check' && args.length === 1) ||
  (mode === '--verify' && args.length <= 2 && directory), 'Unknown release mode or extra arguments.')
check(lock.version === pkg.version && lock.packages[''].version === pkg.version, 'Lockfile version mismatch.')
check(pkg.bin.talos === 'src/cli.ts' && pkg.bin.hephaestus === pkg.bin.talos &&
  JSON.stringify(pkg.bin) === JSON.stringify(lock.packages[''].bin), 'CLI entry points differ.')
const packaging = new Set(['.github/workflows/windows-installer.yml',
  ...['build.ps1', 'version.ps1', 'smoke.ps1', 'icon.ps1', 'launcher.cpp', 'launcher.rc', 'setup.iss', 'getting-started.txt']
    .map(file => 'packaging/windows/' + file)])
for (const file of [...packaging, 'TALOS.cmd', 'talos', 'src/cli.ts', 'tools/shortcut.mjs', 'tools/tray.ps1', 'docs/TALOS.md'])
  check(read(file).length, 'Missing ' + file)
for (const path of ['README.md', 'LICENSE', 'SECURITY.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'docs/release.md',
  'docs/audit.md', 'docs/performance.md', 'THIRD_PARTY_NOTICES.md']) check(read(path).length, 'Missing ' + path)
check(read('CHANGELOG.md').split(/\r?\n/).find(line => line.startsWith('## '))?.split(' · ')[0] === '## ' + pkg.version, 'Update the changelog.')
const licenses = new Set(['MIT', 'Apache-2.0', 'OFL-1.1', 'ISC'])
const components = Object.entries(lock.packages).filter(([path]) => path).map(([path, item]) => {
  check(licenses.has(item.license), 'Review license for ' + path)
  check(new URL(item.resolved).origin === 'https://registry.npmjs.org' &&
    /^sha512-[A-Za-z0-9+/]+=*$/.test(item.integrity), 'Review source or hash for ' + path)
  return { path, version: item.version, license: item.license, source: item.resolved,
    integrity: item.integrity, development: !!item.dev, optional: !!item.optional }
})
console.log('Release metadata and ' + components.length + ' locked component records checked.')
if (mode === '--check') process.exit(0)

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true })
check(!git('status', '--porcelain').trim(), 'Prepare from a clean checkout.')
const commit = git('rev-parse', 'HEAD').trim()
const entries = git('ls-tree', '-r', '-z', commit).split('\0').filter(Boolean)
for (const bin of ['talos', pkg.bin.talos])
  check(entries.some(entry => entry.startsWith('100755 blob ') && entry.endsWith('\t' + bin)), 'Expected executable ' + bin)
for (const entry of entries) {
  const [mode, path] = entry.split('\t')
  check(/^100(644|755) blob /.test(mode) &&
    (packaging.has(path) || /^(?:[A-Za-z_]+\.md|LICENSE|TALOS\.cmd|talos|tools\/tray\.ps1|package(?:-lock)?\.json|tsconfig\.json|\.gitignore|\.gitattributes|\.github\/workflows\/ci\.yml|docs\/[\w-]+\.(?:md|png)|examples\/[\w-]+\.json|(?:src|tools|test)\/[\w./-]+\.(?:ts|tsx|mjs|css))$/.test(path)),
    'Review unexpected path in release tree.')
  if (!path.endsWith('.png')) {
    const text = git('show', commit + ':' + path)
    check(!confidential(text) && !/127\.0\.0\.1:\d+\/#[a-f0-9]{64}/i.test(text), 'Review potential secret in ' + path)
  }
}
const prefix = '--prefix=' + name + '/'
const expected = Buffer.from(JSON.stringify({ repository: pkg.repository, version: pkg.version, commit, components }, null, 2) + '\n')
if (mode === '--verify') {
  const tar = execFileSync('git', ['archive', '--format=tar', prefix, commit], {
    windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  })
  verifyArtifacts(name, tar, expected, artifactReader(directory))
  console.log('Verified archive, inventory and checksums against ' + commit)
  process.exit(0)
}
mkdirSync('dist', { recursive: true })
const artifact = artifactReader('dist')
const archive = name + '.tar.gz'
const inventory = name + '.inventory.json'
for (const file of [archive, inventory, name + '.sha256']) {
  const stat = lstatSync(join('dist', file), { throwIfNoEntry: false })
  check(!stat || stat.isFile() && stat.nlink === 1, 'Unsafe release destination: ' + file)
}
git('archive', '--format=tar.gz', prefix, '--output=' + join('dist', archive), commit)
writeFileSync(join('dist', inventory), expected)
const hashes = checksums(name, artifact(archive), artifact(inventory))
writeFileSync(join('dist', name + '.sha256'), hashes)
console.log(commit + '\n' + hashes)
