import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { chromium, type Page } from 'playwright-core'
import { Store } from '../src/store.ts'
import { mock } from '../src/mock.ts'
import { codex } from '../src/native/codex.ts'
import { serveStudio } from '../src/studio/server.ts'

const live = process.env.HEPHAESTUS_LIVE === 'studio-codex'
const code = randomBytes(6).toString('hex')

async function register(page: Page, name: string, adapter: string) {
  const prefix = 'LIVE_' + adapter.toUpperCase()
  const model = process.env[prefix + '_MODEL']
  const effort = process.env[prefix + '_EFFORT']
  if (live) assert.ok(model && effort, 'Supply exact live model and effort for ' + adapter)
  await page.getByRole('button', { name: 'New agent', exact: true }).click()
  await page.getByLabel('Agent name').fill(name)
  await page.getByLabel('Harness').selectOption(adapter)
  await page.getByRole('button', { name: 'Discover models' }).click()
  if (live) {
    await page.getByRole('combobox', { name: 'Model', exact: true }).selectOption(model!)
    await page.getByLabel('Reasoning effort').selectOption(effort!)
  }
  await page.getByRole('button', { name: 'Register agent' }).click()
  await page.locator('dialog').waitFor({ state: 'detached' })
  await page.getByRole('heading', { name, exact: true }).waitFor()
}

test('Studio browser · ' + (live ? 'live native agents' : 'offline mock'), { timeout: live ? 540000 : 90000 }, async t => {
  const previous = process.cwd()
  const work = mkdtempSync(join(tmpdir(), 'studio-work-'))
  const vault = mkdtempSync(join(tmpdir(), 'studio-vault-'))
  if (live) process.env.HEPHAESTUS_VAULT = vault
  else delete process.env.HEPHAESTUS_VAULT
  process.env.HEPHAESTUS_READERS = 'Atlas'
  process.chdir(work)
  const store = new Store(':memory:')
  t.after(() => {
    store.close()
    process.chdir(previous)
    for (const dir of [work, vault]) rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const browser = await chromium.launch({ channel: process.env.STUDIO_BROWSER ?? 'msedge', headless: true })
  const studio = await serveStudio(store, live ? [codex()] : [mock], join(vault, 'StudioVault'))
  try {
    const page = await browser.newPage({ viewport: { width: 1320, height: 850 } })
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.name))
    page.setDefaultTimeout(live ? 90000 : 8000)
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const nav = (name: string) => page.locator('nav').getByTitle(name).click()
    await page.goto(studio.link)
    await button('Run workflow').waitFor()
    await page.getByText('adwaith620/HEPHAESTUS', { exact: true }).waitFor()
    assert.ok(!page.url().includes('#'))
    assert.equal(await page.locator('.node').count(), 4)
    await nav('Agents')
    if (!live) {
      await button('Catalogue').click()
      const find = page.getByRole('searchbox')
      await find.fill('no-such-integration')
      await page.getByText('No matching integrations.').waitFor()
      await find.fill('FreeLLMAPI')
      assert.ok(await button('Disabled').first().isDisabled())
      await find.fill('')
      await page.getByLabel('Category',{exact:true}).selectOption('Offline')
      await button('Connect').click()
      await page.locator('dialog').getByText(/verified permitted/).waitFor()
      await button('Close').click()
      t.diagnostic('Catalogue search, policy, empty state, category filter and connection wizard checked')
    }
    await register(page, 'Atlas', live ? 'codex' : 'mock')
    await register(page, 'Forge', live ? 'codex' : 'mock')
    if (!live) {
      await button('Edit').first().click()
      await button('Discover models').click()
      await page.locator('summary').filter({hasText:'Identity, role and access'}).click()
      await page.getByLabel('Display name').fill('Atlas Prime')
      await button('Save changes').click()
      await page.getByRole('heading',{name:'Atlas Prime'}).waitFor()
      await button('Duplicate').first().click()
      await page.getByLabel('Agent name').fill('Spare')
      await button('Discover models').click()
      await button('Register agent').click()
      const spare = page.locator('article').filter({has:page.getByRole('heading',{name:'Spare'})})
      page.once('dialog', d=>void d.accept())
      await spare.getByRole('button',{name:'Retire'}).click()
      await spare.waitFor({state:'detached'})
      t.diagnostic('Agent edit, duplicate and retirement checked')
    }
    await page.getByLabel('Main agent', { exact: true }).selectOption('Atlas')
    await button('Save team settings').click()
    await page.locator('.cards .draft').waitFor()
    t.diagnostic('Registry and main agent saved')
    await nav('Memory')
    if (!live) {
      page.once('dialog', dialog => void dialog.accept())
      await button('Use local vault').click()
    }
    await page.getByLabel('Note ID').fill('cobalt')
    await page.getByLabel('Scope').selectOption('global')
    await page.getByLabel('Markdown').fill('The cobalt reference code is ' + code + '.')
    await button('Review change').click()
    await page.locator('dialog').getByText('Cancel').click()
    await page.locator('dialog').waitFor({ state: 'detached' })
    assert.equal(await page.locator('.notelist .active').count(), 0)
    await button('Review change').click()
    await button('Approve change').click()
    await button('History').click()
    await page.getByText('Revision 1', { exact: false }).first().waitFor()
    if (!live) {
      await page.getByLabel('Markdown').fill('Replacement')
      await button('Review change').click()
      await button('Approve change').click()
      await page.getByText('Saved revision 2.').waitFor()
      await button('History').click()
      await page.locator('summary').filter({ hasText: 'Revision 1' }).click()
      await button('Restore revision 1').click()
      await button('Approve change').click()
      await page.getByText('Saved revision 3.').waitFor()
      assert.ok((await page.getByLabel('Markdown').inputValue()).includes(code))
    }
    t.diagnostic('Memory rejected, then approved and read from history')
    await nav('Chat')
    await page.getByLabel('Message', { exact: true }).fill('@Atlas Use no tools. Reply with only the cobalt reference code in plain text.')
    await button('Send message').click()
    await page.locator('.exchange .status.succeeded, .exchange .status.failed').waitFor({ timeout: 180000 })
    assert.equal(store.tasks().at(-1)?.state, 'succeeded', store.tasks().at(-1)?.error ?? 'chat failed')
    const reply = (await page.locator('.exchange pre').last().innerText()).trim()
    assert.ok(live ? reply === code : reply.startsWith('Mock receipt'))
    t.diagnostic('Mention routed and chat reply checked')
    await nav('Workflows')
    await button('Research pipeline').click()
    await button('New blank workflow').click()
    await page.getByLabel('Assigned agent').selectOption('Forge')
    await page.getByLabel('Instructions').fill('Use no tools. Return only the plain text code ' + code)
    await button('Add step').click()
    await page.getByLabel('Assigned agent').selectOption('Atlas')
    await page.getByLabel('Instructions').fill('Use no tools. Return only the code in your dependency output. No punctuation.')
    await button('Save workflow').click()
    await button('Save locally').click()
    await page.locator('dialog').waitFor({ state: 'detached' })
    await button('Run workflow').click()
    await button('Confirm run').click()
    await page.locator('.reports .status.succeeded, .reports .status.failed').first().waitFor({ timeout: 240000 })
    const flow = store.flow(store.flows()[0]!.id)
    if (flow.state === 'running') await page.locator('.reports > .row .status.running').waitFor({ state: 'detached', timeout: 240000 })
    const end = store.flow(flow.id)
    assert.equal(end.state, 'succeeded', end.error ?? 'workflow failed')
    assert.equal(end.messages.length, 2)
    if (live) assert.ok(end.results.every(step => step.output?.trim() === code), 'Incorrect handoff')
    await button('Reports').click()
    await page.getByText('Consolidated report').waitFor()
    await page.reload()
    await nav('Runs')
    await page.locator('.record').first().click()
    await button('Messages').click()
    await page.locator('dialog article').first().waitFor()
    assert.equal(await page.locator('dialog article').count(), 2)
    await button('Close').click()
    await page.setViewportSize({ width: 390, height: 815 })
    await page.getByTitle('Toggle navigation').click()
    await nav('Workflows')
    await button('Run workflow').waitFor()
    assert.deepEqual(errors, [])
    t.diagnostic('Two-step handoff, consolidated report, replay and mobile navigation checked')
  } finally { await browser.close(); await studio.close() }
})
