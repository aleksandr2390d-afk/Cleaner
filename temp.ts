import { promises as nodeFs, type Dir } from 'node:fs'
import { tmpdir, userInfo } from 'node:os'
import { join, relative, win32 } from 'node:path'
import type { TempPreview } from '../shared/model.js'

const { lstat, opendir, realpath } = process.versions.electron
  ? (require('original-fs') as typeof import('node:fs')).promises
  : nodeFs
const maxEntries = 2_000
const minAge = 7 * 24 * 60 * 60 * 1000
const tempName = /^tmp[0-9a-f]{3,8}\.tmp$/i

// OS environment overrides alone are insufficient to establish a safe location.
export function approvedTempRoot(
  platform: NodeJS.Platform,
  candidate: string,
  home: string,
  local?: string,
) {
  if (platform === 'win32' && /^[a-z]:\\[^:]+$/i.test(home) && win32.normalize(home) === home) {
    const appData = win32.join(home, 'AppData', 'Local')
    const root = win32.join(appData, 'Temp')
    if (
      local?.toLowerCase() === appData.toLowerCase() &&
      candidate.toLowerCase() === root.toLowerCase()
    ) {
      return root
    }
  }
  if (platform === 'darwin') {
    const root = candidate.replace(/^\/var\//, '/private/var/').replace(/\/$/, '')
    if (/^\/private\/var\/folders\/[a-zA-Z0-9_-]{2}\/[a-zA-Z0-9_-]{20,64}\/T$/.test(root)) return root
  }
  throw new Error('UNKNOWN_TEMP_LOCATION')
}

/** Consume a single open directory handle. Never open a file or descend into a subdirectory. */
export async function previewEntries(directory: Dir, uid?: number): Promise<TempPreview> {
  const root = directory.path
  const checkedAt = Date.now()
  const items: TempPreview['items'] = []
  let skipped = 0
  let truncated = false
  for await (const entry of directory) {
    if (items.length + skipped >= maxEntries) {
      truncated = true
      break
    }
    if (!entry.isFile() || !tempName.test(entry.name)) {
      skipped++
      continue
    }
    const path = join(root, entry.name)
    try {
      // One outstanding metadata read at a time. Recheck type after reading the directory entry.
      const info = await lstat(path)
      if (
        info.isFile() &&
        info.nlink === 1 &&
        info.mtimeMs <= checkedAt - minAge &&
        (uid === undefined || info.uid === uid)
      ) {
        items.push({ path, kind: 'file', size: info.size, modified: info.mtimeMs })
      } else {
        skipped++
      }
    } catch (error) {
      if (!(error instanceof Error && 'syscall' in error && 'code' in error)) throw error
      skipped++
    }
  }
  return { root, items, skipped, truncated, checkedAt }
}

// On Windows a profile with a non-ASCII name often appears as an 8.3 alias
// in TEMP. Resolve only that profile segment and require the same home path.
export async function expandProfileAlias(
  candidate: string,
  home: string,
  expand: (value: string) => Promise<string> = realpath,
) {
  const profile = win32.dirname(win32.dirname(win32.dirname(candidate)))
  if (
    !/^[a-z]:\\/i.test(home) ||
    !/^[^\\/]{1,6}~[0-9]+$/i.test(win32.basename(profile)) ||
    win32.dirname(profile).toLowerCase() !== win32.dirname(home).toLowerCase() ||
    win32.join(profile, 'AppData', 'Local', 'Temp').toLowerCase() !== candidate.toLowerCase()
  ) {
    return candidate
  }
  const actual = await expand(profile)
  return actual.toLowerCase() === home.toLowerCase()
    ? win32.join(home, 'AppData', 'Local', 'Temp')
    : candidate
}

/** Only this zero-argument entry point is used by the desktop process. */
export async function inspectTemp(): Promise<TempPreview | null> {
  const user = userInfo()
  const candidate =
    process.platform === 'win32' ? await expandProfileAlias(tmpdir(), user.homedir) : tmpdir()
  let root: string
  try {
    root = approvedTempRoot(process.platform, candidate, user.homedir, process.env.LOCALAPPDATA)
  } catch (error) {
    if (error instanceof Error && error.message === 'UNKNOWN_TEMP_LOCATION') return null
    throw error
  }
  const uid = process.platform === 'darwin' ? user.uid : undefined
  const info = await lstat(root)
  if (
    !info.isDirectory() ||
    (uid !== undefined && info.uid !== uid) ||
    relative(root, await realpath(root))
  ) {
    throw new Error('INVALID_TEMP_DIRECTORY')
  }
  const preview = await previewEntries(await opendir(root), uid)
  const after = await lstat(root)
  if (!after.isDirectory() || info.dev !== after.dev || info.ino !== after.ino) {
    throw new Error('TEMP_DIRECTORY_CHANGED')
  }
  return preview
}
