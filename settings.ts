import { randomUUID } from 'node:crypto'
import { lstat, mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { defaults, type Preferences } from '../shared/model.js'
import { validatePreferences } from './validate.js'

/** A bad file stays in place until the user explicitly changes a setting. */
export async function loadSettings(directory: string) {
  const file = join(directory, 'preferences.json')
  try {
    const info = await lstat(file)
    if (!info.isFile() || info.size > 256 * 1024) throw new Error('INVALID_SETTINGS_FILE')
    const preferences = validatePreferences(JSON.parse(await readFile(file, 'utf8')))
    return { preferences, settingsWarning: false }
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT'
    return { preferences: { ...defaults }, settingsWarning: !missing }
  }
}

export async function writeSettings(directory: string, value: Preferences): Promise<void> {
  const content = JSON.stringify(validatePreferences(value), null, 2)
  await mkdir(directory, { recursive: true })
  const temporary = join(directory, `preferences-${randomUUID()}.tmp`)
  const file = await open(temporary, 'wx', 0o600)
  try {
    try {
      await file.writeFile(content)
      await file.sync()
    } finally {
      await file.close()
    }
    await rename(temporary, join(directory, 'preferences.json'))
  } catch (error) {
    try {
      await unlink(temporary)
    } catch (cleanupError) {
      if ((cleanupError as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.warn('Could not remove incomplete preferences file')
      }
    }
    throw error
  }
}
