import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { loadSettings, writeSettings } from '../electron/settings.js'
import { defaults, type Preferences } from '../shared/model.js'

async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'cleaner-settings-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return directory
}

test('first launch uses defaults and does not create preferences until the user saves', async (t) => {
  const directory = await fixture(t)
  assert.deepEqual(await loadSettings(directory), { preferences: defaults, settingsWarning: false })
  assert.deepEqual(await readdir(directory), [])
})

test('preferences survive restart and an atomic replacement', async (t) => {
  const directory = await fixture(t)
  const value: Preferences = { ...defaults, language: 'ru', theme: 'light', defaultFolder: directory }
  await writeSettings(directory, defaults)
  await writeSettings(directory, value)
  assert.deepEqual(await loadSettings(directory), { preferences: value, settingsWarning: false })
  assert.deepEqual(await readdir(directory), ['preferences.json'])
  await assert.rejects(writeSettings(directory, { ...value, minSizeMB: -1 }))
  assert.deepEqual((await loadSettings(directory)).preferences, value)
})

test('invalid saved data produces an explicit warning and remains intact', async (t) => {
  const directory = await fixture(t)
  const path = join(directory, 'preferences.json')
  for (const text of ['{', '{"language":"ru"}', 'x'.repeat(262145)]) {
    await writeFile(path, text)
    assert.deepEqual(await loadSettings(directory), { preferences: defaults, settingsWarning: true })
    assert.equal(await readFile(path, 'utf8'), text)
  }
})

test('failed replacement removes only the incomplete temporary settings file', async (t) => {
  const directory = await fixture(t)
  await mkdir(join(directory, 'preferences.json'))
  await assert.rejects(writeSettings(directory, defaults))
  assert.deepEqual(await readdir(directory), ['preferences.json'])
  assert.equal((await loadSettings(directory)).settingsWarning, true)
})
