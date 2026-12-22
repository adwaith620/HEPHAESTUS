import { lstatSync } from 'node:fs'
import { Fault } from './contract.ts'

// Recognizable credential formats are a last line of defense, never a general DLP guarantee.
const credential = /\b[a-f0-9-]{36}\.[a-z0-9_-]{43}(?![a-z0-9_-])|-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:sk-|gh[pousr]_|github_pat_|npm_)[\w-]{20,}|\b(?:Bearer|Basic)\s+\S{12,}|\b(?:[\w-]*api[_-]?key|password|access_token|auth_token)["']?\s*[:=]\s*["']?[^\s"',;]{8,}|https?:\/\/[^\s/@]+:[^\s/@]+@/i

export const confidential = (text: string) => credential.test(text)
export const redact = (text: string) => text
  .replace(/-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z ]+ )?PRIVATE KEY-----|$)/gi, '[redacted]')
  .replace(new RegExp(credential.source, 'gi'), '[redacted]')

export function databaseFiles(file: string) {
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    const stat = lstatSync(file + suffix, { throwIfNoEntry: false })
    if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Fault('UNSAFE_PATH')
  }
}

// Hold only suffixes that could complete the selected credential in a later
// text frame. Do not expose a reflected bearer through streamed model output.
export function protectReply(key: string | undefined, send?: (text: string) => void) {
  let held = ''
  function check(value: unknown) {
    if (key && JSON.stringify(value)?.includes(key)) throw new Fault('INVALID_RESPONSE')
  }
  function write(text: string) {
    if (!send) return
    if (!key) return send(text)
    const next = held + text
    if (next.includes(key)) throw new Fault('INVALID_RESPONSE')
    let n = Math.min(next.length, key.length - 1)
    while (n && !next.endsWith(key.slice(0,n))) n--
    held = next.slice(next.length - n)
    if (next.length > n) send(next.slice(0,next.length - n))
  }
  function finish() {
    if (held) send?.(held)
    held = ''
  }
  return {check,write,finish}
}
