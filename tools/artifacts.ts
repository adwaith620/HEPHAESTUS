import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

export function releaseName(version: string) {
  if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:rc|beta)\.[1-9]\d*)?$/.test(version)) {
    throw Error('Expected a stable, beta or release candidate version.')
  }
  return 'talos-' + version
}

export function checksums(name: string, archive: Buffer, inventory: Buffer) {
  const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
  return digest(archive) + '  ' + name + '.tar.gz\n' +
    digest(inventory) + '  ' + name + '.inventory.json\n'
}

// Downloads are untrusted even when the checkout is trusted. Check each input
// before buffering it. The decompressed archive has a separate exact limit.
export function artifactReader(directory: string) {
  if (!lstatSync(directory).isDirectory()) throw Error('Expected a local artifact directory.')
  return (file: string) => {
    const path = join(directory, file)
    const stat = lstatSync(path)
    const max = file.endsWith('.sha256') ? 1024 : file.endsWith('.json') ? 4 * 1024 * 1024 : 64 * 1024 * 1024
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > max) throw Error('Unsafe artifact: ' + file)
    return readFileSync(path)
  }
}

export function verifyArtifacts(name: string, tar: Buffer, expected: Buffer, read: (path: string) => Buffer) {
  const archive = read(name + '.tar.gz')
  const inventory = read(name + '.inventory.json')
  if (!read(name + '.sha256').equals(Buffer.from(checksums(name, archive, inventory)))) {
    throw Error('Checksum file mismatch.')
  }
  if (!inventory.equals(expected)) throw Error('Inventory differs from the commit and lockfile.')
  if (!gunzipSync(archive, { maxOutputLength: tar.length }).equals(tar)) {
    throw Error('Archive differs from the checked out commit.')
  }
}
