import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'

export function releaseName(version: string) {
  if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-rc\.[1-9]\d*)?$/.test(version)) {
    throw Error('Expected a stable or release candidate version.')
  }
  return 'hephaestus-' + version
}

export function checksums(name: string, archive: Buffer, inventory: Buffer) {
  const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
  return digest(archive) + '  ' + name + '.tar.gz\n' +
    digest(inventory) + '  ' + name + '.inventory.json\n'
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
