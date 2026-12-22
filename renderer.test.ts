import assert from 'node:assert/strict'
import { test } from 'node:test'
import { groupSizes, category, parentOf, nameOf, join, formatters, extension } from '../src/files'
import { translator } from '../src/i18n/messages'
import type { ScanItem } from '../shared/model'

test('file paths preserve volume roots and platform-specific characters', () => {
  for (const root of ['C:\\', 'D:\\Видео', '/', '/Users/me', '/Volumes/Data']) {
    const file = join(root, 'hello world.txt')
    assert.equal(parentOf(file), root)
    assert.equal(nameOf(file), 'hello world.txt')
  }
  assert.equal(nameOf('/a/name\\part.png'), 'name\\part.png')
  assert.equal(parentOf('/a/name\\part.png'), '/a')
  assert.equal(extension('/a.b/.profile'), '')
  assert.equal(category('C:\\a.b\\book.PdF'), 'docs')
  assert.equal(category('/hi.jpg/other'), 'other')
})
test('size matches exclude folders, singletons and empty files', () => {
  const item = (path: string, size: number, kind: ScanItem['kind'] = 'file') => ({
    path,
    size,
    kind,
    modified: 0,
  })
  const a = item('/a', 100),
    b = item('/b', 100)
  assert.deepEqual(
    groupSizes([a, b, item('/c', 0), item('/d', 0), item('/e', 100, 'folder'), item('/f', 103)]),
    [[100, [a, b]]],
  )
})
test('byte labels and locales use binary units', () => {
  const en = formatters(translator('en'), 'en')
  const ru = formatters(translator('ru'), 'ru')
  assert.equal(en.bytes(0), '0 B')
  assert.equal(en.bytes(1023), '1,023 B')
  assert.equal(en.bytes(1024 ** 3), '1 GiB')
  assert.equal(ru.bytes(1572864), '1,5 МиБ')
})
