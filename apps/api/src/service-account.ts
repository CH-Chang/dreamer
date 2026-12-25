import { importPKCS8, SignJWT } from 'jose'
import { z } from 'zod'

const tokenUrl = 'https://oauth2.googleapis.com/token'
const scope = ['cloud-platform', 'drive.readonly', 'spreadsheets']
  .map((name) => `https://www.googleapis.com/auth/${name}`)
  .join(' ')
const accountSchema = z.object({ client_email: z.string(), private_key: z.string() })
const tokenSchema = z.object({ access_token: z.string(), expires_in: z.number() })

export interface ServiceAccount {
  email: string
  getAccessToken(rejected?: string): Promise<string>
}

export function createServiceAccount(json: string, fetcher: typeof fetch, now: () => Date): ServiceAccount {
  const account = accountSchema.parse(JSON.parse(json))
  let token = ''
  let expiresAt = 0

  return {
    email: account.client_email,

    async getAccessToken(rejected) {
      const time = now().getTime()
      if (time < expiresAt && token !== rejected) return token
      const issuedAt = Math.floor(time / 1000)
      const assertion = await new SignJWT({ scope })
        .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
        .setIssuer(account.client_email)
        .setAudience(tokenUrl)
        .setIssuedAt(issuedAt)
        .setExpirationTime(issuedAt + 3600)
        .sign(await importPKCS8(account.private_key, 'RS256'))
      const response = await fetcher(tokenUrl, {
        method: 'POST',
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
      })
      if (!response.ok) throw new Error(`Google token endpoint responded with ${response.status}`)
      const issued = tokenSchema.parse(await response.json())
      token = issued.access_token
      expiresAt = time + (issued.expires_in - 60) * 1000
      return token
    },
  }
}
