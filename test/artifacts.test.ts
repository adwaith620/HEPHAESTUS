import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { checksums, releaseName, verifyArtifacts } from '../tools/artifacts.ts'

test('stable and candidate versions have distinct safe artifact names', () => {
  for (const version of ['0.7.0-rc.2', '0.8.0-rc.1', '0.7.0', '1.0.0']) {
    assert.equal(releaseName(version), 'hephaestus-' + version)
  }
  for (const version of ['0.7', 'v1.0.0', '00.1.0', '1.0.0-rc.0', '../1.0.0', '0.7.0-dev']) {
    assert.throws(() => releaseName(version))
  }
})

test('self-consistent hashes cannot substitute a different source tree or dependency inventory', () => {
  const name = releaseName('0.7.0')
  const source = Buffer.from('source')
  const inventory = Buffer.from('lockfile')
  function check(data = source, info = inventory, sums = checksums(name, gzipSync(data), info)) {
    const files = new Map([
      [name + '.tar.gz', gzipSync(data)],
      [name + '.inventory.json', info],
      [name + '.sha256', Buffer.from(sums)],
    ])
    verifyArtifacts(name, source, inventory, path => files.get(path)!)
  }
  check()
  assert.throws(() => check(Buffer.from('edited')), /Archive differs/)
  assert.throws(() => check(source, Buffer.from('edited')), /Inventory differs/)
  assert.throws(() => check(source, inventory, ''), /Checksum file mismatch/)
})
