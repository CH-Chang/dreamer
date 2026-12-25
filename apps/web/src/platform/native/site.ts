import { isNative } from '.'

declare global {
  interface ImportMetaEnv {
    readonly VITE_SITE_URL?: string
  }
}

// Inside the app the page itself lives on localhost, which nobody else can open.
export const siteOrigin = isNative ? new URL(import.meta.env.VITE_SITE_URL || location.origin).origin : location.origin
