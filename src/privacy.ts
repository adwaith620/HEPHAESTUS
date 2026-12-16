import { lstatSync } from 'node:fs'
import { Fault } from './contract.ts'

// Recognizable credential formats are a last line of defense, never a general DLP guarantee.
const credential = /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:sk-|gh[pousr]_|github_pat_|npm_)[\w-]{20,}|\b(?:Bearer|Basic)\s+\S{12,}|\b(?:[\w-]*api[_-]?key|password|access_token|auth_token)["']?\s*[:=]\s*["']?[^\s"',;]{8,}|https?:\/\/[^\s/@]+:[^\s/@]+@/i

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
