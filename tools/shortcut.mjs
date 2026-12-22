import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isAbsolute, join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url)).slice(0, -1)
const cli = join(root, 'src', 'cli.ts')
const node = process.execPath
const [target, extra] = process.argv.slice(2)
if (
  !target ||
  !isAbsolute(target) ||
  extra !== undefined ||
  [root, node, target].some((p) => /[\x00-\x1f]/.test(p))
)
  throw Error('Provide the absolute path of a new shortcut directory.')
const save = (name, text) => writeFileSync(join(target, name), text, { flag: 'wx', mode: 0o700 })
if (process.platform === 'win32') {
  if ([root, node, target].some((p) => p.includes('%'))) throw Error('Use paths without environment placeholders.')
  mkdirSync(target, { mode: 0o700 })
  const shell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  execFileSync(
    shell,
    [
      '-NoProfile',
      '-NonInteractive',
      '-File',
      join(root, 'tools', 'tray.ps1'),
      '-Node',
      node,
      '-CreateIn',
      target,
    ],
    { windowsHide: true, stdio: 'inherit' },
  )
} else if (process.platform === 'darwin') {
  mkdirSync(target, { mode: 0o700 })
  const quote = (value) => "'" + value.replaceAll("'", "'\\''") + "'"
  save(
    'TALOS.command',
    '#!/bin/sh\ncd ' + quote(root) + ' || exit 1\nexec ' + quote(node) + ' ' + quote(cli) + ' desktop\n',
  )
} else if (process.platform === 'linux') {
  // Desktop Entry Exec has its own escaping rules. Refuse ambiguous paths.
  if ([root, node, target].some((p) => /["\\$`%]/.test(p))) throw Error('Unsupported desktop entry path.')
  mkdirSync(target, { mode: 0o700 })
  save(
    'TALOS.desktop',
    [
      '[Desktop Entry]',
      'Type=Application',
      'Version=1.0',
      'Name=TALOS Studio',
      'Comment=Local multi-agent orchestration',
      'Terminal=true',
      'Icon=utilities-terminal',
      'Path=' + root,
      'Exec="' + node + '" "' + cli + '" desktop',
      '',
    ].join('\n'),
  )
} else throw Error('Use npm run desktop on this platform.')
console.log('Created TALOS launchers in ' + target)
