// Contract for a future entitlement provider. No license is issued in this build.
export type Plan = 'free' | 'pro' | 'lifetime'
export type Capability =
  'analyzer' | 'large' | 'duplicates' | 'organizer' | 'reports' | 'advancedCleaning'
export interface Entitlements {
  plan: Plan
  permits(feature: Capability): boolean
}
export interface LicenseProvider {
  read(): Promise<Entitlements>
}
