import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { join, parse } from 'node:path'
import { test, type TestContext } from 'node:test'
import { scanFolder } from '../electron/scan.js'
import type { ScanProgress } from '../shared/model.js'

const options = { includeHidden: false, minSizeMB: 1 }
const scan = (root: string, includeHidden = false) =>
  scanFolder(root, { ...options, includeHidden }, new AbortController().signal, () => {})

async function fixture(t: TestContext) {
  const workspace = await realpath(process.cwd())
  const folder = await mkdtemp(join(workspace, 'cleaner-scan-test-'))
  t.after(() => rm(folder, { recursive: true, force: true, maxRetries: 3 }))
  return folder
}

test('aggregates children once, reports progress, and counts files at the threshold', async (t) => {
  const root = await fixture(t)
  const child = join(root, 'Фото')
  const leaf = join(child, 'archives')
  const empty = join(root, 'empty')
  const large = join(leaf, 'image.raw')
  await mkdir(leaf, { recursive: true })
  await mkdir(empty)
  await writeFile(large, Buffer.alloc(1024 ** 2))
  await writeFile(join(child, 'a.txt'), 'abc')
  await writeFile(join(root, 'b.txt'), 'text')
  await writeFile(join(root, 'zero'), '')

  const progress: ScanProgress[] = []
  const result = await scanFolder(root, options, new AbortController().signal, (p) => progress.push(p))
  assert.equal(result.root, root)
  assert.equal(result.truncated, false)
  assert.equal(result.files, 4)
  assert.equal(result.folders, 3)
  assert.equal(result.largeCount, 1)
  assert.equal(result.bytes, 1024 ** 2 + 7)
  assert.equal(result.items.length, 7)
  const byPath = new Map(result.items.map((item) => [item.path, item]))
  assert.equal(byPath.get(child)?.kind, 'folder')
  assert.equal(byPath.get(child)?.size, 1024 ** 2 + 3)
  assert.equal(byPath.get(leaf)?.size, 1024 ** 2)
  assert.equal(byPath.get(empty)?.size, 0)
  assert.equal(byPath.get(large)?.kind, 'file')
  assert.ok((byPath.get(large)?.modified ?? 0) > 0)
  assert.deepEqual(progress[0], { files: 0, folders: 0, bytes: 0, skipped: 0 })
  assert.deepEqual(progress.at(-1), { files: 4, folders: 3, bytes: result.bytes, skipped: 0 })
  assert.equal(await readFile(join(child, 'a.txt'), 'utf8'), 'abc')
})

test('dotfile preference includes or excludes entire dot directories across batches', async (t) => {
  const root = await fixture(t)
  await mkdir(join(root, '.metadata'))
  await writeFile(join(root, '.metadata', 'hidden'), 'secret')
  await writeFile(join(root, '.config'), 'key')
  for (let i = 0; i < 35; i++) await writeFile(join(root, String(i)), 'x')
  const filtered = await scan(root)
  assert.equal(filtered.skipped, 2)
  assert.equal(filtered.files, 35)
  assert.equal(filtered.bytes, 35)
  const all = await scan(root, true)
  assert.equal(all.files, 37)
  assert.equal(all.bytes, 44)
  assert.equal(all.skipped, 0)
})

test('does not traverse loops, linked roots or linked ancestors', async (t) => {
  const root = await fixture(t)
  const child = join(root, 'child')
  const loop = join(child, 'loop')
  await mkdir(child)
  try {
    await symlink(root, loop, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EPERM') {
      t.skip('Link creation is disabled in this environment')
      return
    }
    throw error
  }
  const result = await scan(root, true)
  assert.equal(result.skipped, 1)
  assert.equal(result.items.length, 1)
  await assert.rejects(scan(loop), /INVALID_ROOT/)
  await assert.rejects(scan(join(loop, 'child')), /INVALID_ROOT/)
})

test('rejects missing roots, files, relative paths and known protected roots', async (t) => {
  const root = await fixture(t)
  const file = join(root, 'note')
  await writeFile(file, 'a')
  await assert.rejects(scan(join(root, 'unavailable')), { code: 'ENOENT' })
  await assert.rejects(scan(file), /INVALID_ROOT/)
  await assert.rejects(scan('.'), /INVALID_ROOT/)
  const blocked = process.platform === 'win32' ? join(parse(root).root, 'Windows') : '/System'
  await assert.rejects(scan(blocked), /INVALID_ROOT/)
})

test('cancellation rejects without returning partial results', async (t) => {
  const root = await fixture(t)
  const controller = new AbortController()
  const pending = scanFolder(root, options, controller.signal, () => {})
  controller.abort()
  await assert.rejects(pending, {
    name: 'AbortError',
  })
  await assert.rejects(
    scanFolder(root, options, controller.signal, () => assert.fail()),
    {
      name: 'AbortError',
    },
  )
})

test('marks a partial scan only when a further entry exceeds the budget', async (t) => {
  const root = await fixture(t)
  await writeFile(join(root, 'a'), 'a')
  await writeFile(join(root, 'b'), 'b')
  const limited = () =>
    scanFolder(root, { ...options, maxItems: 2 }, new AbortController().signal, () => {})
  assert.equal((await limited()).truncated, false)
  await writeFile(join(root, 'c'), 'c')
  const result = await limited()
  assert.equal(result.truncated, true)
  assert.equal(result.files, 2)
  assert.equal(result.bytes, 2)
  assert.equal(result.items.length, 2)
})
