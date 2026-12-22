import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from 'playwright'

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)))
const output =
  process.env.CLEANER_SHOTS ||
  (basename(dirname(root)) === 'outputs' ? resolve(root, '../../work/ui') : join(root, 'test-results'))
const pages = ['overview', 'analyzer', 'duplicates', 'large', 'temp', 'organizer', 'settings']
const faults = []
const titles = new Map()
const fixtureNames = ['Studio notes.txt', 'Образец.md']
const largeName = 'Field recording.wav'
const nestedName = join('Archive', 'log.txt')
const files = new Map([
  [fixtureNames[0], Buffer.from('Sample content')],
  [fixtureNames[1], Buffer.from('Other contents')], // Same size, different bytes.
  [largeName, Buffer.alloc(1024 * 1024, 17)],
  [nestedName, Buffer.from('Nested file')],
])

async function openProfile(profile, test) {
  const packaged = process.env.CLEANER_EXECUTABLE
  const instance = await electron.launch({
    cwd: root,
    executablePath: packaged || undefined,
    args: [`--user-data-dir=${profile}`, ...(packaged ? [] : ['.'])],
    env: { ...process.env, CLEANER_DEV: '0', TMP: profile, TEMP: profile, TMPDIR: profile },
    timeout: 30_000,
  })
  const capture = (message) => {
    if (message.type() === 'error') faults.push(message.text())
  }
  try {
    const context = instance.context()
    instance.on('console', capture)
    context.on('console', capture)
    context.on('weberror', (err) => faults.push(err.error().stack))
    context.on('request', (request) => {
      if (!/^(file|data|blob):/.test(request.url())) faults.push(`External request: ${request.url()}`)
    })
    const page = await instance.firstWindow()
    page.setDefaultTimeout(5_000)
    page.on('crash', () => faults.push('Renderer crashed'))
    page.on('websocket', (socket) => faults.push(`WebSocket: ${socket.url()}`))
    const profileInUse = await instance.evaluate(({ app }) => app.getPath('userData'))
    assert.equal(await realpath(profileInUse), await realpath(profile), 'Profile isolation failed')
    await page.getByTestId('nav-overview').waitFor()
    assert.equal(await instance.evaluate(({ app }) => app.isPackaged), Boolean(packaged))
    assert.match(page.url(), /^file:/)
    assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
    await test(instance, page)
    for (const error of await page.pageErrors()) faults.push(error.message)
  } finally {
    await instance.close()
    if (faults.length) console.error(faults)
  }
  assert.deepEqual(faults, [])
}

async function resize(instance, page, width, height) {
  await instance.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      BrowserWindow.getAllWindows()[0].setContentSize(w, h)
    },
    [width, height],
  )
  await page.waitForFunction(
    ([w, h]) => Math.abs(window.innerWidth - w) <= 1 && Math.abs(window.innerHeight - h) <= 1,
    [width, height],
  )
}

async function capturePage(page, name) {
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll('html, body, main, nav, aside, [role="dialog"]')]
      .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
      .map((el) => [el.tagName, el.scrollWidth, el.clientWidth]),
  )
  assert.deepEqual(
    overflow,
    [],
    `Horizontal overflow on ${name} (element, scroll width, visible width): ${JSON.stringify(overflow)}`,
  )
}

async function visitAll(page, language) {
  const headings = new Set()
  for (const id of pages) {
    await page.getByTestId('nav-' + id).click()
    const heading = page.locator('main h1')
    await heading.waitFor()
    await capturePage(page, `${id}-${language}`)
    if (id === 'overview') {
      const { scrollHeight, clientHeight } = await page
        .locator('main')
        .evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }))
      assert(
        scrollHeight <= clientHeight + 1,
        `Overview (${language}) overflows vertically: ${scrollHeight} > ${clientHeight}`,
      )
    }
    const title = (await heading.innerText()).trim()
    assert(title && !headings.has(title), `Missing or repeated heading on ${id}`)
    headings.add(title)
    if (language === 'en') titles.set(id, title)
    else assert.notEqual(title, titles.get(id), `Untranslated heading on ${id}`)
  }
}

async function verifyScan(instance, page, fixture) {
  // Only replace the native picker. Keep the preload, IPC, directory reads and UI intact.
  await instance.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
  }, fixture)
  await page.getByTestId('nav-overview').click()
  await page.getByTitle('Privacy', { exact: true }).click()
  const privacy = page.getByRole('dialog', { name: 'Privacy' })
  await privacy.waitFor()
  await capturePage(page, 'privacy')
  await page.keyboard.press('Escape')
  await privacy.waitFor({ state: 'hidden' })
  await page.getByTestId('scan').click()
  await page.getByTestId('choose-and-scan').waitFor()
  await capturePage(page, 'choose-folder')
  await page.getByTestId('choose-and-scan').click()
  await page.getByTestId('last-scan').filter({ hasText: /\d/ }).waitFor()
  await capturePage(page, 'overview-results')
  assert.equal(await page.locator('.progress').count(), 0, 'Progress remained visible after scan')
  assert(await page.getByTestId('scan').isEnabled(), 'Scan stayed disabled after completion')
  assert.equal(await page.getByRole('alert').count(), 0)
}

async function verifyAnalyzer(page) {
  await page.getByTestId('nav-analyzer').click()
  const names = page.locator('.fileName > div > :first-child')
  for (const name of fixtureNames) await page.getByText(name, { exact: true }).waitFor()
  await capturePage(page, 'analyzer-results')
  assert.equal(await names.first().innerText(), largeName)
  await page.getByTitle('Change size order').click()
  assert.equal(await names.last().innerText(), largeName)
  await page.getByRole('button', { name: 'Archive', exact: true }).click()
  assert.deepEqual(await names.allInnerTexts(), ['log.txt'])
  const up = page.getByRole('button', { name: 'Go up one level' })
  await up.click()
  assert(await up.isDisabled())
  assert.equal(await names.count(), fixtureNames.length + 2)
  await page.getByLabel('Search all files and folders').fill('LOG.TXT')
  assert.deepEqual(await names.allInnerTexts(), ['log.txt'])
  await page.getByRole('button', { name: 'Clear filter' }).click()
  assert.equal(await names.count(), fixtureNames.length + 2)
}

async function verifyGroups(page) {
  await page.getByTestId('nav-duplicates').click()
  await page.getByText(/Equal size alone cannot confirm/).waitFor()
  const group = page.locator('details')
  assert.equal(await group.count(), 1)
  await group.locator('summary').click()
  assert.deepEqual((await group.locator('.groupRow b').allInnerTexts()).sort(), [...fixtureNames].sort())
  await capturePage(page, 'duplicates-results')
}

async function verifyLarge(page) {
  await page.getByTestId('nav-large').click()
  const empty = page.getByText('No matching items', { exact: true })
  await empty.waitFor()
  const threshold = page.getByRole('spinbutton')
  await threshold.fill('1')
  await threshold.press('Enter')
  const recording = page.getByText(largeName, { exact: true })
  await recording.waitFor()
  assert.equal(await page.locator('.fileName').count(), 1)
  await page.getByText('1 MiB', { exact: true }).last().waitFor()
  const type = page.getByRole('combobox', { name: 'File type' })
  await type.selectOption('images')
  await empty.waitFor()
  await type.selectOption('audio')
  await recording.waitFor()
  const directory = page.getByLabel('Filter by folder path')
  await directory.fill('absent-subfolder')
  await empty.waitFor()
  await directory.fill('sample folder')
  await recording.waitFor()
  const name = page.getByLabel('Search by name')
  await name.fill('DOES NOT MATCH')
  await empty.waitFor()
  await name.fill('Field')
  await recording.waitFor()
  await capturePage(page, 'large-results')
}

async function verifyOrganizer(page, fixture) {
  await page.getByTestId('nav-organizer').click()
  const proposals = page.locator('.proposal')
  assert.equal(await proposals.count(), files.size - 1, 'Only top-level files belong in the plan')
  const target = (folder) => page.getByText(join(fixture, folder, largeName), { exact: true })
  await target('Audio').waitFor()
  await page.getByRole('button', { name: 'Extension', exact: true }).click()
  await target('WAV').waitFor()
  await capturePage(page, 'organizer-results')
  await page.getByRole('button', { name: 'Category', exact: true }).click()
  await target('Audio').waitFor()
  assert(await page.getByTestId('scan').isEnabled())
}

await mkdir(output, { recursive: true })
// A macOS system temp directory can resolve to a protected location. Use this checkout instead.
const sandbox = await mkdtemp(join(root, '.cleaner-e2e-'))
try {
  const profile = join(sandbox, 'profile')
  const fixture = join(sandbox, 'Sample folder')
  await mkdir(profile)
  await mkdir(join(fixture, 'Archive'), { recursive: true })
  for (const [name, content] of files) await writeFile(join(fixture, name), content)
  await openProfile(profile, async (instance, page) => {
    await page.locator('html[lang="en"][data-theme="dark"]').waitFor()
    await resize(instance, page, 1280, 830)
    await visitAll(page, 'en')
    await page.getByTestId('lang-ru').click()
    await page.locator('html[lang="ru"]').waitFor()
    await resize(instance, page, 900, 650)
    await visitAll(page, 'ru')
    await page.getByTestId('theme-light').click()
    await page.locator('html[data-theme="light"]').waitFor()
    await page.getByTestId('nav-overview').click()
    await capturePage(page, 'overview-light-ru')
  })
  await openProfile(profile, async (instance, page) => {
    await page.locator('html[lang="ru"][data-theme="light"]').waitFor()
    await page.getByTestId('nav-settings').click()
    await page.getByTestId('lang-en').click()
    await page.locator('html[lang="en"]').waitFor()
    await page.getByTestId('theme-dark').click()
    await page.locator('html[data-theme="dark"]').waitFor()
    await resize(instance, page, 1280, 830)
    await verifyScan(instance, page, fixture)
    await verifyAnalyzer(page)
    await verifyGroups(page)
    await verifyLarge(page)
    await verifyOrganizer(page, fixture)
    await page.getByTestId('nav-temp').click()
    await page.getByRole('button', { name: 'Inspect temp folder' }).click()
    await page.getByText(/Cannot verify or open the standard temporary folder/).waitFor()
    assert.equal(await page.getByRole('checkbox').count(), 0)
    assert.equal(await page.getByRole('alert').count(), 0)
  })
  assert.deepEqual(
    (await readdir(fixture, { recursive: true })).sort(),
    ['Archive', ...files.keys()].sort(),
  )
  for (const [name, content] of files)
    assert((await readFile(join(fixture, name))).equals(content), `Changed file: ${name}`)
  console.log(
    `Passed Electron navigation, localization, layout, persistence, privacy, real scan, analyzer, size groups, large-file filters and read-only previews. Screenshots in ${output}`,
  )
} finally {
  await rm(sandbox, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
}
