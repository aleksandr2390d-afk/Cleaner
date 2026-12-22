import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import test from 'node:test'
import {
  authorizedPath,
  isLocalPath,
  validatePreferences,
  validateRequest,
} from '../electron/validate.js'
import { defaults } from '../shared/model.js'

test('IPC accepts only the trusted main frame and exact argument count', () => {
  const app = 'file:///path/to/index.html'
  validateRequest(true, app, app, [], 0)
  validateRequest(true, app + '#settings', app, ['en'], 1)
  assert.throws(() => validateRequest(false, app, app, [], 0))
  assert.throws(() => validateRequest(true, app + '.bak', app, [], 0))
  assert.throws(() => validateRequest(true, 'https://other.invalid/', app, [], 0))
  assert.throws(() => validateRequest(true, app, app, [], 1))
  assert.throws(() => validateRequest(true, app, app, ['extra'], 0))
})

test('scan and reveal require an exact main-process grant', () => {
  const folder = resolve('selected')
  const granted = new Set([folder])
  assert.equal(authorizedPath(folder, granted), folder)
  for (const invalid of [
    null,
    {},
    false,
    [folder],
    '../relative',
    'file:///tmp',
    folder + '\0',
    join(folder, 'child'),
    resolve('sibling'),
    resolve('..'),
  ]) {
    assert.throws(() => authorizedPath(invalid, granted))
  }
  if (process.platform === 'win32') {
    assert.equal(isLocalPath('\\\\server\\share\\folder'), false)
    assert.equal(isLocalPath('C:relative'), false)
    assert.equal(isLocalPath('C:\\file:stream'), false)
    assert.equal(isLocalPath('\\\\?\\C:\\folder'), false)
  }
})

test('preference changes cannot authorize a new scan location', () => {
  const folder = resolve('selected')
  const value = { ...defaults, defaultFolder: folder }
  assert.throws(() => validatePreferences(value, new Set()))
  assert.deepEqual(validatePreferences(value, new Set([folder])), value)
  assert.throws(() => validatePreferences({ ...defaults, defaultFolder: 'relative/path' }))
})

test('settings validation requires the full schema and rejects out-of-range values', () => {
  for (const minSizeMB of [1, 1048576]) {
    const prefs = { ...defaults, minSizeMB, language: 'ru', theme: 'system', includeHidden: true }
    assert.deepEqual(validatePreferences(prefs), prefs)
  }
  for (const invalid of [
    null,
    [],
    {},
    Object.create(defaults),
    { ...defaults, newKey: 3 },
    { ...defaults, language: 'xx' },
    { ...defaults, theme: {} },
    { ...defaults, includeHidden: 0 },
    ...[0, -1, 1048577, 1.1, '1', NaN, Infinity].map((minSizeMB) => ({ ...defaults, minSizeMB })),
  ]) {
    assert.throws(() => validatePreferences(invalid))
  }
})
