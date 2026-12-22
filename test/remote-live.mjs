import { remote } from '../src/remote.ts'
import { Core } from '../src/core.ts'
import { Store } from '../src/store.ts'
import { managed } from '../src/providers/managed.ts'
import { projects } from '../src/projects.ts'
import { Vault } from '../src/brain/vault.ts'
import { randomUUID, randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { createRequire } from 'node:module'
import { project } from '../src/brain/model.ts'
import { isAbsolute } from 'node:path'
const model = process.env.LIVE_WORKER_MODEL
const rootSdk = process.env.TALOS_TEST_SDK
if (
  !['remote-local', 'remote-oauth'].includes(process.env.TALOS_LIVE) ||
  !model ||
  !rootSdk ||
  !isAbsolute(rootSdk)
)
  throw Error('Select remote-local, a local model and a trusted test SDK installation.')
process.env.TALOS_VAULT = ''
// Insulate the disposable loopback test from any deployed listener configuration.
process.env.TALOS_MCP_OAUTH = ''
process.env.TALOS_MCP_INTROSPECTION_BASIC = ''
process.env.TALOS_MCP_PORT = '0'
const sdk = createRequire(join(rootSdk, 'package.json'))
const { Client } = sdk('@modelcontextprotocol/sdk/client/index.js')
const { StreamableHTTPClientTransport } = sdk('@modelcontextprotocol/sdk/client/streamableHttp.js')
const store = new Store(':memory:'),
  adapters = [managed()],
  core = new Core(store, adapters)
const root = mkdtempSync(join(tmpdir(), 'talos-test-')),
  vault = new Vault(root),
  g = remote(store, adapters, () => vault)
let client, lab
try {
  if (process.env.TALOS_LIVE === 'remote-oauth') lab = await (await import('./oauth-live.mjs')).oauthLab(root)
  const [first, next] = await Promise.all(
    ['Atlas', 'Scout'].map((name) =>
      core.register({ name, model, adapter: 'managed', provider: 'llamacpp', tools: 'off' }),
    ),
  )
  const secret = randomBytes(5).toString('hex')
  const p = projects(store)
  p.configure(
    {
      name: 'Disposable',
      objective: 'Project code is ' + secret,
      readers: [next.id],
      enabled: true,
      reports: true,
    },
    root,
  )
  const url = await g.enable({ confirm: true })
  await vault.change(
    { action: 'put', id: 'reference', note: { body: 'Synthetic sample', category: 'project', scope: project() } },
    async () => true,
  )
  const grant = g.register({
    label: 'SDK',
    agents: ['Atlas', 'Scout'],
    scopes: ['discover', 'context', 'run', 'reports', 'cancel', 'memory-request', 'memory-read'],
    notes: [{ id: 'reference', revision: 1 }],
    minutes: 4,
    confirm: true,
  })
  const auth = lab ? await lab.connect(url) : { url, token: grant.token }
  async function connect() {
    const transport = new StreamableHTTPClientTransport(new URL(auth.url), {
      requestInit: { headers: { Authorization: 'Bearer ' + auth.token } },
    })
    client = new Client({ name: 'local-sdk', version: '1.0.0' })
    await client.connect(transport)
  }
  await connect()
  const tools = await client.listTools()
  console.log('Official SDK tools', tools.tools.length)
  const call = async (name, args = {}) => {
    const result = await client.callTool({ name, arguments: args })
    if (result.isError) throw Error('Tool rejected: ' + name)
    return JSON.parse(result.content[0].text)
  }
  assert.equal((await call('list_agents')).length, 2)
  assert.equal((await call('list_projects'))[0].name, 'Disposable')
  assert.equal((await call('read_memory', { id: 'reference' })).text, 'Synthetic sample')
  assert.equal((await call('search_memory', { query: 'synthetic' }))[0].revision, 1)
  assert.ok((await call('get_available_roles')).includes('advisor'))
  assert.equal((await call('get_agent_capabilities', { agent: 'Atlas' })).tools, false)
  const task = async (agent, instruction, expected, disconnect) => {
    const job = await call('assign_task', { nonce: randomUUID(), agent, instruction })
    if (disconnect) {
      await client.close()
      await connect()
    }
    let state
    for (let i = 0; i < 80; i++) {
      await wait(400)
      state = (await call('get_task_status', job)).state
      if (!['queued', 'running'].includes(state)) break
    }
    assert.equal(state, 'succeeded')
    const report = (await call('get_agent_report', job)).report
    assert.equal(report.trim(), expected)
    assert.equal((await call('get_project_checkpoint')).last.agent, agent)
    console.log('Verified job status, report and checkpoint', agent)
    return job
  }
  const job = await task(first.name, 'Reply only with the plain text word Ready', 'Ready', true)
  const follow = await call('send_instruction', {
    ...job,
    nonce: randomUUID(),
    instruction: 'Repeat your last answer exactly.',
  })
  for (let i = 0; i < 35; i++) {
    await wait(400)
    if ((await call('get_task_status', follow)).state === 'succeeded') break
  }
  assert.equal((await call('get_agent_report', follow)).report.trim(), 'Ready')
  assert.ok(p.handover(next).includes('Atlas'))
  await task(
    next.name,
    'From the approved project objective, reply with only the exact project code. No quotes or formatting.',
    secret,
    false,
  )
  // Exercise a real dependent workflow when both local modes are authorized.
  if (process.env.TALOS_PERMITS?.split(',').includes('managed/llamacpp/local/workflow')) {
    const job = await call('start_workflow', {
      nonce: randomUUID(),
      steps: [
        { id: 'draft', agent: first.name, instruction: 'Return only the word Copper.' },
        {
          id: 'copy',
          agent: next.name,
          needs: ['draft'],
          instruction: 'Copy the draft output exactly. Return only that word.',
        },
      ],
    })
    await client.close()
    await connect()
    for (let i = 0; i < 35; i++) {
      await wait(1000)
      const { state } = await call('get_task_status', job)
      if (!['queued', 'running'].includes(state)) break
    }
    const report = await call('get_workflow_report', job)
    assert.equal(report.state, 'succeeded')
    assert.equal(report.completed, 2)
    assert.deepEqual(
      report.reports.map((r) => r.output.trim()),
      ['Copper', 'Copper'],
    )
    console.log('Two-step workflow, disconnect and dependent reports passed')
  }
  const proposal = await call('request_memory_update', {
    nonce: randomUUID(),
    id: 'demo',
    body: 'Use the test convention.',
  })
  const id = proposal.id
  assert.equal(vault.history('demo').length, 0)
  const preview = g.review({ id })
  assert.match(preview.preview.after, /Use the test convention/)
  await g.decide({ id, approve: true, stamp: preview.stamp })
  assert.equal(vault.history('demo').length, 1)
  await assert.rejects(call('request_memory_deletion', { nonce: randomUUID(), id: 'demo', approved: true }))
  if (lab) await auth.revoke()
  g.revoke({ id: grant.id })
  await assert.rejects(call('list_agents'))
  console.log('Reconnect, follow-up, handover, controlled memory and revocation passed')
} finally {
  try {
    await client?.close()
  } finally {
    try {
      await g.disable()
    } finally {
      await lab?.close()
    }
  }
  vault.close()
  store.close()
  rmSync(root, { recursive: true, force: true })
}
