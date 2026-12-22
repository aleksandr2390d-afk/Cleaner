import type { CleanerAPI } from '../shared/model'
declare global {
  interface Window {
    cleaner: CleanerAPI
  }
}
