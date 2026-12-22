import type { ScanItem } from '../shared/model'
import type { T } from './i18n/messages'

export function formatters(t: T, locale: string) {
  const num = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const stamp = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })
  const units = ['b', 'kb', 'mb', 'gb', 'tb', 'pb'] as const
  return {
    num: num.format,
    stamp: stamp.format,
    time: time.format,
    bytes(value: number) {
      const level = Math.min(units.length - 1, Math.floor(Math.log2(Math.max(1, value)) / 10))
      return num.format(value / 1024 ** level) + ' ' + t(units[level])
    },
  }
}

export const sep = (path: string) => (path.startsWith('/') ? '/' : '\\')
export const join = (root: string, name: string) =>
  root + (root.endsWith(sep(root)) ? '' : sep(root)) + name
export const nameOf = (path: string) => path.slice(path.lastIndexOf(sep(path)) + 1)
export function parentOf(path: string) {
  const i = path.lastIndexOf(sep(path))
  return path.slice(0, i === 0 || (i === 2 && path[1] === ':') ? i + 1 : i)
}
export function extension(path: string) {
  const name = nameOf(path)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}
const categories = {
  media: ['avi', 'mp4', 'mkv', 'mov', 'webm', 'flv', 'wmv', 'mpeg', 'mpg', 'm4v'],
  audio: ['mp3', 'aac', 'wav', 'ogg', 'm4a', 'flac', 'opus', 'aiff'],
  images: [
    'png',
    'jpg',
    'jpeg',
    'gif',
    'bmp',
    'tif',
    'tiff',
    'heic',
    'webp',
    'avif',
    'psd',
    'svg',
    'raw',
  ],
  docs: ['pdf', 'doc', 'docx', 'md', 'txt', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'odt', 'rtf', 'epub'],
  archives: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
}
export const types = [...(Object.keys(categories) as (keyof typeof categories)[]), 'other'] as const
const byExt = new Map(
  Object.entries(categories).flatMap(([key, exts]) =>
    exts.map((ext) => [ext, key as keyof typeof categories] as const),
  ),
)
export const category = (path: string) => byExt.get(extension(path)) ?? 'other'

export function groupSizes(items: ScanItem[]) {
  const groups = new Map<number, ScanItem[]>()
  for (const item of items) {
    if (item.kind !== 'file' || !item.size) continue
    const list = groups.get(item.size)
    if (list) list.push(item)
    else groups.set(item.size, [item])
  }
  return [...groups.entries()].filter(([, list]) => list.length > 1).sort(([a], [b]) => b - a)
}
