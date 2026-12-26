import type { AppOptions } from './app'

export const APP_PACKAGE = 'app.dreamer.journal'

export type Origins = Pick<AppOptions, 'publicOrigins' | 'allowedOrigins' | 'androidCertificates'>

// The origins that may use the passkeys of this server.
export const passkeyOrigins = ({ publicOrigins, allowedOrigins }: Omit<Origins, 'androidCertificates'>) => [
  ...publicOrigins,
  ...allowedOrigins.filter((origin) => origin.startsWith('https://') && new URL(origin).hostname !== 'localhost'),
]

const documents: Record<string, (origins: Origins) => unknown> = {
  '/.well-known/assetlinks.json': ({ androidCertificates }) =>
    androidCertificates.map((certificate) => ({
      relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
      target: {
        namespace: 'android_app',
        package_name: APP_PACKAGE,
        sha256_cert_fingerprints: [certificate.toUpperCase().replace(/..(?=.)/g, '$&:')],
      },
    })),
  '/.well-known/webauthn': (origins) => ({
    origins: passkeyOrigins(origins).filter((origin) => origin.startsWith('https://')),
  }),
}

export const readWellKnown = (pathname: string, origins: Origins): Response | null =>
  Object.hasOwn(documents, pathname)
    ? Response.json(documents[pathname](origins), {
        headers: { 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' },
      })
    : null
