import { env } from '../config.ts'
import { spawnSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { accessSync, constants, lstatSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Fault } from '../contract.ts'

export type Launch = { identity?: string, file: string, args: string[], env?: Record<string, string>, startupMs?: number }

export function resolveNative(name: 'codex' | 'agy' | 'claude' | 'hermes' | 'git' | 'kiro-cli' | 'copilot' | 'opencode'): string {
  const override = env['TALOS_' + name.toUpperCase()]
  const filename = process.platform === 'win32' ? name + '.exe' : name
  const dirs = (process.env.PATH ?? '').split(delimiter).filter(isAbsolute)
  if (name === 'agy') dirs.push(join(homedir(), '.gemini', 'bin'))
  for (const file of override !== undefined ? [override] : dirs.map(dir => join(dir, filename))) {
    if (!isAbsolute(file) || (process.platform === 'win32' && !/\.exe$/i.test(file))) continue
    // Windows App Execution Aliases may deny stat even though CreateProcess accepts them.
    try {
      if (name === 'hermes' && process.platform === 'win32' && process.env.LOCALAPPDATA &&
          file === join(process.env.LOCALAPPDATA, 'Microsoft', 'WindowsApps', filename) &&
          lstatSync(file, { throwIfNoEntry: false })) return file
      accessSync(file, constants.X_OK)
      if (statSync(file).isFile()) return file
    } catch { /* Try the next absolute PATH entry. */ }
  }
  throw new Fault('NATIVE_MISSING')
}

function environment(launch: Launch) {
  // Session credentials stay in the native harness. Do not forward unrelated API keys.
  const allowed = /^(path|pathext|home|userprofile|username|user|systemroot|windir|comspec|appdata|localappdata|programfiles(?:\(x86\))?|programdata|temp|tmp|tmpdir|lang|lc_all|shell|xdg_(config|cache|data|runtime)_home|xdg_runtime_dir|codex_home|https?_proxy|no_proxy|ssl_cert_file)$/i
  return Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    allowed.test(name) && !(launch.identity && /^(codex_home|https?_proxy|no_proxy|ssl_cert_file)$/i.test(name))))
}

export function nativeError(error: unknown) {
  if (error instanceof Fault) return error
  const info = error instanceof Error ? error.message : JSON.stringify(error)
  if (error instanceof Error && 'code' in error && error.code === -32000) return new Fault('AUTH_REQUIRED')
  if (/quota|usage.?limit|rate.?limit|resource.exhausted|credits? exhausted|\b429\b/i.test(info ?? '')) return new Fault('QUOTA_EXHAUSTED')
  if (/unauth|auth(?:entication)? required|sign.in|log.in|\b401\b|-32000/i.test(info ?? '')) return new Fault('AUTH_REQUIRED')
  if (/permission denied|forbidden|\b403\b/i.test(info ?? '')) return new Fault('PERMISSION_DENIED')
  if (/modelNotFound/i.test(info ?? '')) return new Fault('UNSUPPORTED_MODEL')
  return new Fault('ADAPTER_FAILED')
}

export interface NativeProcess {
  child: ChildProcessWithoutNullStreams
  ready: (interrupt: () => void | Promise<void>) => void
  fail: (error: Fault) => void
}

// One process per operation. The deadline covers negotiation only, never generation.
let active = 0
export async function withNative<T>(launch: Launch, signal: AbortSignal,
  run: (context: NativeProcess) => Promise<T>, cwd?: string) {
  if (active >= 8) throw new Fault('RESOURCE_LIMIT')
  if (cwd && (!isAbsolute(cwd) || !lstatSync(cwd).isDirectory())) throw new Fault('UNSAFE_PATH')
  active++
  try { return await operate(launch,signal,run,cwd) }
  finally { active-- }
}

async function operate<T>(launch: Launch, signal: AbortSignal,
  run: (context: NativeProcess) => Promise<T>, cwd?: string): Promise<T> {
  signal.throwIfAborted()
  const child = spawn(launch.file, launch.args, {
    cwd, detached: process.platform !== 'win32', shell: false, windowsHide: true, env: { ...environment(launch), ...launch.env }, stdio: 'pipe',
  })
  const closed = new Promise<void>(resolve => child.once('close', () => resolve()))
  const failure = Promise.withResolvers<never>()
  const fail = failure.reject
  child.stderr.resume()
  child.on('error', () => fail(new Fault('NATIVE_MISSING')))
  child.stdin.on('error', () => fail(new Fault('NATIVE_EXITED')))
  child.stdout.on('error', () => fail(new Fault('NATIVE_EXITED')))
  let received = 0
  child.stdout.on('data', (chunk: Buffer) => {
    if ((received += chunk.length) > 64 * 1024 * 1024) {
      fail(new Fault('RESOURCE_LIMIT'))
      child.stdout.destroy()
    }
  })
  child.stdout.once('end', () => fail(new Fault('NATIVE_EXITED')))
  child.once('close', () => fail(new Fault('NATIVE_EXITED')))
  const startup = setTimeout(() => fail(new Fault('STARTUP_TIMEOUT')), launch.startupMs ?? 45000)
  let interrupt: (() => void | Promise<void>) | undefined
  const ready = (cancel: () => void | Promise<void>) => {
    signal.throwIfAborted()
    clearTimeout(startup)
    interrupt = cancel
  }
  const abort = () => fail(new Fault('INCOMPLETE_TURN'))
  signal.addEventListener('abort', abort, { once: true })
  try {
    return await Promise.race([failure.promise, run({ child, ready, fail })])
  } catch (error) {
    if (interrupt) {
      // Flush the protocol cancellation before closing stdin, even on a slow pipe.
      await Promise.race([interrupt(), delay(500, undefined, { ref: false })]).catch(() => {})
    }
    throw nativeError(error)
  } finally {
    signal.removeEventListener('abort', abort)
    clearTimeout(startup)
    child.stdin.end()
    const wait = () => Promise.race([closed, delay(1500, undefined, { ref: false })])
    await wait()
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      if (process.platform === 'win32' && process.env.SystemRoot) {
        spawnSync(join(process.env.SystemRoot, 'System32', 'taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'],
          { windowsHide: true, timeout: 2500, stdio: 'ignore' })
      } else if (process.platform !== 'win32') {
        try { process.kill(-child.pid, 'SIGKILL') } catch { /* Already exited. */ }
      }
      child.kill('SIGKILL')
      await wait()
    }
    child.stdout.destroy()
    child.stderr.destroy()
  }
}
