import { createHash } from 'node:crypto'
import { closeSync, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs'
import { basename, isAbsolute } from 'node:path'
import { Fault } from '../contract.ts'

export function verifyBinary(file: string, sha256: string, allowed: string[]) {
  if (
    !isAbsolute(file) ||
    !/^[a-f0-9]{64}$/.test(sha256) ||
    !allowed.includes(
      basename(file)
        .replace(/\.exe$/i, '')
        .toLowerCase(),
    ) ||
    (process.platform === 'win32' && !/\.exe$/i.test(file))
  )
    throw new Fault('INVALID_CONFIG')
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile() || stat.nlink !== 1 || stat.size > 512 * 1024 * 1024) throw new Fault('UNSAFE_PATH')
  const fd = openSync(file, 'r')
  try {
    const info = fstatSync(fd)
    if (stat.dev !== info.dev || stat.ino !== info.ino) throw new Fault('UNSAFE_PATH')
    const digest = createHash('sha256')
    const buf = Buffer.alloc(64 * 1024)
    let remaining = stat.size
    while (remaining) {
      const n = readSync(fd, buf, 0, Math.min(buf.length, remaining), null)
      if (!n) throw new Fault('INTEGRITY_FAILED')
      remaining -= n
      digest.update(buf.subarray(0, n))
    }
    if (digest.digest('hex') !== sha256 || fstatSync(fd).size !== stat.size) throw new Fault('INTEGRITY_FAILED')
    return realpathSync.native(file)
  } finally {
    closeSync(fd)
  }
}
