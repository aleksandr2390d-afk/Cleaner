import { isAbsolute, normalize } from 'node:path'
import { defaults, type Preferences } from '../shared/model.js'

/** Drive-relative, UNC and device paths must not reach filesystem handlers. */
export function isLocalPath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 32767 || value.includes('\0')) return false
  if (!isAbsolute(value) || normalize(value) !== value) return false
  return process.platform !== 'win32' || /^[a-z]:\\[^:]*$/i.test(value)
}

export function authorizedPath(value: unknown, grants: ReadonlySet<string>): string {
  if (!isLocalPath(value) || !grants.has(value)) throw new Error('UNAUTHORIZED_PATH')
  return value
}

export function validatePreferences(value: unknown, grants?: ReadonlySet<string>): Preferences {
  if (
    !value ||
    typeof value !== 'object' ||
    Object.getPrototypeOf(value) !== Object.prototype ||
    Object.keys(value).length !== Object.keys(defaults).length ||
    !Object.keys(defaults).every((key) => Object.hasOwn(value, key))
  ) {
    throw new Error('INVALID_PREFERENCES')
  }
  const { language, theme, defaultFolder, minSizeMB, includeHidden } = value as Record<string, unknown>
  if (
    (language !== 'en' && language !== 'ru') ||
    (theme !== 'dark' && theme !== 'light' && theme !== 'system') ||
    (defaultFolder !== null &&
      (!isLocalPath(defaultFolder) || (grants && !grants.has(defaultFolder)))) ||
    typeof minSizeMB !== 'number' ||
    !Number.isInteger(minSizeMB) ||
    minSizeMB < 1 ||
    minSizeMB > 1048576 ||
    typeof includeHidden !== 'boolean'
  ) {
    throw new Error('INVALID_PREFERENCES')
  }
  return { language, theme, defaultFolder, minSizeMB, includeHidden }
}

export function validateRequest(
  trustedMainFrame: boolean,
  source: string,
  appUrl: string,
  args: unknown[],
  arity: number,
): void {
  if (!trustedMainFrame || source.split('#', 1)[0] !== appUrl || args.length !== arity) {
    throw new Error('INVALID_REQUEST')
  }
}
