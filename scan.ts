import { promises as nodeFs } from 'node:fs'
import { isAbsolute, join, parse, relative, resolve, sep } from 'node:path'
import type { ScanItem, ScanProgress, ScanResult } from '../shared/model.js'

// Electron's patched fs treats ASAR archives as directories. Count the archive
// itself (and never inspect its contents) when browsing storage.
const { lstat, opendir, realpath } = process.versions.electron
  ? (require('original-fs') as typeof import('node:fs')).promises
  : nodeFs

const BATCH_SIZE = 16
const MAX_ITEMS = 50_000
const windowsSystemNames = new Set([
  'windows',
  'windows.old',
  'program files',
  'program files (x86)',
  'programdata',
  'recovery',
  'system volume information',
  '$recycle.bin',
  '$winreagent',
  'boot',
  'efi',
  'pagefile.sys',
  'hiberfil.sys',
  'swapfile.sys',
])
const unixSystemNames = new Set([
  'system',
  'library',
  'private',
  'bin',
  'sbin',
  'dev',
  'usr',
  'etc',
  'proc',
  'sys',
  'var',
  'cores',
  '.spotlight-v100',
  '.fseventsd',
  '.trashes',
])

function isProtected(path: string): boolean {
  const [top, , mountedTop] = path.slice(parse(path).root.length).toLowerCase().split(sep, 3)
  if (process.platform === 'win32') return path.startsWith('\\\\') || windowsSystemNames.has(top ?? '')
  // A second macOS installation may be mounted under /Volumes/<name>/.
  return unixSystemNames.has((top === 'volumes' ? mountedTop : top) ?? '')
}

function isFileSystemError(error: unknown): boolean {
  return error instanceof Error && 'syscall' in error && 'code' in error
}

// Check each directory again when it reaches the head of the queue. A directory
// may have been replaced by a link since its parent was read.
async function checkDirectory(path: string, visited: Set<string>) {
  const info = await lstat(path, { bigint: true })
  if (!info.isDirectory() || relative(path, await realpath(path)) !== '') return false
  const key = `${info.dev}:${info.ino}`
  if (info.ino !== 0n && visited.has(key)) return false
  visited.add(key)
  return true
}

async function inspect(path: string): Promise<ScanItem | null> {
  try {
    const info = await lstat(path)
    if (!info.isFile() && !info.isDirectory()) return null
    return {
      path,
      size: info.isFile() ? info.size : 0,
      modified: info.mtimeMs,
      kind: info.isFile() ? 'file' : 'folder',
    }
  } catch (error) {
    if (!isFileSystemError(error)) throw error
    return null
  }
}

type PendingFolder = { folder: ScanItem; parent?: ScanItem }

/** Read metadata only. Sizes are logical file lengths, not disk allocation. */
export async function scanFolder(
  root: string,
  options: { includeHidden: boolean; minSizeMB: number; maxItems?: number },
  signal: AbortSignal,
  progress: (value: ScanProgress) => void,
): Promise<ScanResult> {
  signal.throwIfAborted()
  if (!isAbsolute(root) || isProtected(resolve(root))) throw new Error('INVALID_ROOT')
  root = resolve(root)
  const items: ScanItem[] = []
  const queue: PendingFolder[] = [{ folder: { kind: 'folder', path: root, size: 0, modified: 0 } }]
  const visited = new Set<string>()
  const counts: ScanProgress = { files: 0, folders: 0, bytes: 0, skipped: 0 }
  const minBytes = options.minSizeMB * 1024 ** 2
  const limit = Math.min(options.maxItems ?? MAX_ITEMS, MAX_ITEMS)
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('INVALID_LIMIT')
  let largeCount = 0
  let truncated = false
  let lastReport = 0

  function report(force = false) {
    const now = Date.now()
    if (force || now - lastReport >= 100) {
      lastReport = now
      progress({ ...counts })
    }
    signal.throwIfAborted()
  }

  async function indexBatch(paths: string[], parent: ScanItem) {
    const entries = await Promise.all(paths.map(inspect))
    for (const item of entries) {
      if (!item) {
        counts.skipped++
      } else if (items.length >= limit) {
        truncated = true
        break
      } else {
        items.push(item)
        if (item.kind === 'folder') {
          counts.folders++
          queue.push({ folder: item, parent })
        } else {
          counts.files++
          counts.bytes += item.size
          parent.size += item.size
          if (item.size >= minBytes) largeCount++
        }
      }
    }
    report()
  }

  report(true)
  // One open directory handle at a time, even in a deeply nested tree.
  for (const { folder } of queue) {
    if (truncated) break
    report()
    try {
      if (!(await checkDirectory(folder.path, visited))) {
        if (folder.path === root) throw new Error('INVALID_ROOT')
        counts.skipped++
        continue
      }
      const directory = await opendir(folder.path)
      const batch: string[] = []
      for await (const entry of directory) {
        signal.throwIfAborted()
        const path = join(folder.path, entry.name)
        if (
          entry.isSymbolicLink() ||
          (!options.includeHidden && entry.name.startsWith('.')) ||
          isProtected(path)
        ) {
          counts.skipped++
          report()
          continue
        }
        batch.push(path)
        if (batch.length === BATCH_SIZE) {
          await indexBatch(batch, folder)
          batch.length = 0
          if (truncated) break
        }
      }
      if (batch.length) await indexBatch(batch, folder)
    } catch (error) {
      signal.throwIfAborted()
      if (folder.path === root || !isFileSystemError(error)) throw error
      counts.skipped++
    }
  }

  // Children always follow their parent, so propagate their totals in reverse.
  for (const { folder, parent } of queue.reverse()) {
    if (parent) parent.size += folder.size
  }
  report(true)
  return {
    ...counts,
    root,
    items,
    truncated,
    finishedAt: Date.now(),
    largeCount,
    minSizeMB: options.minSizeMB,
  }
}
