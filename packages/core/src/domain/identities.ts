import { sha256Hex } from '../signing'

export interface VerifiedIdentity {
  subject: string
  // Null unless the provider has verified the address.
  email: string | null
  name: string
  photoUrl: string | null
}

export const pendingSubject = (email: string) => `pending:${email.toLowerCase()}`

export const deletedSubject = async (provider: string, subject: string) =>
  `deleted:${await sha256Hex(`${provider}:${subject}`)}`
