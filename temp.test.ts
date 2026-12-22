import assert from 'node:assert/strict'
import {
  link,
  mkdir,
  mkdtemp,
  opendir,
  readFile,
  realpath,
  rm,
  symlink,
  utimes,
  writeFile,
} from 'node:fs/promises'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { approvedTempRoot, expandProfileAlias, previewEntries } from '../electron/temp.js'

// Never pass an OS temp directory to the inspector. Only the test directory is opened.
async function fixture(t: TestContext) {
  const workspace = await realpath(process.cwd())
  const prefix = join(workspace, '.cleaner-temp-test-')
  const root = await mkdtemp(prefix)
  t.after(async () => {
    assert.ok((await realpath(root)).startsWith(prefix))
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  return root
}

async function oldFile(root: string, name: string) {
  const path = join(root, name)
  const past = new Date(Date.now() - 8 * 86400000)
  await writeFile(path, 'test')
  await utimes(path, past, past)
  return path
}

test('Windows location must agree with the OS account, local application data and temp directory', () => {
  const home = 'C:\\Users\\Test'
  const local = home + '\\AppData\\Local'
  const allowed = local + '\\Temp'
  assert.equal(approvedTempRoot('win32', allowed.toUpperCase(), home, local), allowed)
  for (const candidate of [
    'C:\\Temp',
    home + '\\Downloads',
    allowed + '\\Cache',
    local + '\\..\\Local\\Temp',
  ]) {
    assert.throws(() => approvedTempRoot('win32', candidate, home, local))
  }
  assert.throws(() => approvedTempRoot('win32', allowed, home))
  assert.throws(() => approvedTempRoot('win32', allowed, 'D:\\Other', local))
  const unc = '\\\\host\\share'
  assert.throws(() =>
    approvedTempRoot('win32', unc + '\\AppData\\Local\\Temp', unc, unc + '\\AppData\\Local'),
  )
})

test('Windows short profile alias must resolve to the current account', async () => {
  const home = 'C:\\Users\\Тест'
  const suffix = '\\AppData\\Local\\Temp'
  const short = 'C:\\Users\\ABCD~1' + suffix
  assert.equal(await expandProfileAlias(short, home, async () => home), home + suffix)
  assert.equal(await expandProfileAlias(short, home, async () => 'C:\\Users\\Other'), short)
  const bad = 'Z:\\Users\\ABCD~1' + suffix
  assert.equal(await expandProfileAlias(bad, home, async () => assert.fail()), bad)
})

test('macOS allows only the per-user folders pattern and its standard /var alias', () => {
  const alias = '/var/folders/9h/abcdefghijklmno_012345678/T'
  const root = '/private' + alias
  assert.equal(approvedTempRoot('darwin', alias + '/', ''), root)
  assert.equal(approvedTempRoot('darwin', root, ''), root)
  for (const candidate of [
    '/var/tmp',
    '/tmp',
    '/var/folders/xx/short/T',
    root + '/other',
    root + '/../T',
  ]) {
    assert.throws(() => approvedTempRoot('darwin', candidate, ''))
  }
  assert.throws(() => approvedTempRoot('linux', root, ''))
})

test('temporary review lists only old, direct, single-link regular files of the exact name pattern', async (t) => {
  const root = await fixture(t)
  const first = await oldFile(root, 'tmpA1b.tmp')
  const second = await oldFile(root, 'TMP0000fF12.TMP')
  for (const name of ['photo.jpg', 'tmp12.tmp', 'tmp123456789.tmp', 'tmpGe9.tmp', 'tmpfff.tmp.pdf']) {
    await oldFile(root, name)
  }
  await writeFile(join(root, 'tmp123.tmp'), 'new')
  const nested = join(root, 'tmpEEE.tmp')
  await mkdir(nested)
  await oldFile(nested, 'tmpabc.tmp')
  const preview = await previewEntries(await opendir(root))
  assert.equal(preview.root, root)
  assert.equal(preview.truncated, false)
  assert.equal(preview.skipped, 7)
  assert.deepEqual(preview.items.map((item) => item.path).sort(), [first, second].sort())
  assert.ok(
    preview.items.every(
      (item) =>
        item.kind === 'file' && item.size === 4 && preview.checkedAt - item.modified >= 7 * 86400000,
    ),
  )
  assert.equal(await readFile(first, 'utf8'), 'test')
  assert.equal((await previewEntries(await opendir(root), -99)).items.length, 0)
})

test('the inspector skips hard links and never descends into matching directory links', async (t) => {
  const root = await fixture(t)
  const child = join(root, 'child')
  await mkdir(child)
  await oldFile(child, 'tmpABC.tmp')
  const original = await oldFile(root, 'tmpDEF.tmp')
  try {
    await link(original, join(root, 'tmpA45.tmp'))
    await symlink(child, join(root, 'tmp111.tmp'), process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EPERM') {
      t.skip('Link creation is disabled in this environment')
      return
    }
    throw error
  }
  const preview = await previewEntries(await opendir(root))
  assert.equal(preview.skipped, 4)
  assert.deepEqual(preview.items, [])
})

test('the 2,000 entry budget counts ignored names and marks an incomplete preview', async (t) => {
  const root = await fixture(t)
  for (let i = 0; i < 2000; i += 16) {
    await Promise.all(Array.from({ length: 16 }, (_, j) => writeFile(join(root, String(i + j)), '')))
  }
  assert.equal((await previewEntries(await opendir(root))).truncated, false)
  await writeFile(join(root, 'extra'), '')
  const preview = await previewEntries(await opendir(root))
  assert.equal(preview.truncated, true)
  assert.equal(preview.skipped, 2000)
  assert.deepEqual(preview.items, [])
})
