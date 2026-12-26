import { createHash, createSign, generateKeyPairSync, randomBytes, type KeyObject } from 'node:crypto'
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server'

export interface Forgery {
  origin?: string
  rpId?: string
  challenge?: string
  type?: string
  isVerified?: boolean
  counter?: number
  userHandle?: string
  signedBy?: string
}

interface Credential {
  key: KeyObject
  rpId: string
  userHandle: string
  counter: number
}

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest()

function head(type: number, length: number) {
  if (length < 24) return Buffer.from([(type << 5) | length])
  return Buffer.from(length < 256 ? [(type << 5) | 24, length] : [(type << 5) | 25, length >> 8, length & 255])
}

type Cbor = number | string | Buffer | Map<number | string, Cbor>

function encode(value: Cbor): Buffer {
  if (typeof value === 'number') return value < 0 ? head(1, -1 - value) : head(0, value)
  if (typeof value === 'string') return Buffer.concat([head(3, Buffer.byteLength(value)), Buffer.from(value)])
  if (Buffer.isBuffer(value)) return Buffer.concat([head(2, value.length), value])
  return Buffer.concat([head(5, value.size), ...[...value].flatMap(([key, item]) => [encode(key), encode(item)])])
}

// Answers like a phone or a security key that has already seen the finger of its owner.
export function createAuthenticator(origin: string) {
  const credentials = new Map<string, Credential>()

  const dataOf = (credential: Credential, { rpId = credential.rpId, isVerified = true, counter }: Forgery, added?: Buffer) => {
    const count = Buffer.alloc(4)
    count.writeUInt32BE(counter ?? credential.counter)
    const flags = 0x01 | (isVerified ? 0x04 : 0) | (added ? 0x40 : 0)
    return Buffer.concat([sha256(rpId), Buffer.from([flags]), count, added ?? Buffer.alloc(0)])
  }

  const clientData = (type: string, challenge: string, forgery: Forgery) =>
    Buffer.from(
      JSON.stringify({
        type: forgery.type ?? type,
        challenge: forgery.challenge ?? challenge,
        origin: forgery.origin ?? origin,
        crossOrigin: false,
      }),
    )

  return {
    create(options: PublicKeyCredentialCreationOptionsJSON, forgery: Forgery = {}): RegistrationResponseJSON {
      const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
      const { x, y } = publicKey.export({ format: 'jwk' })
      const rawId = randomBytes(32)
      const id = rawId.toString('base64url')
      const credential = { key: privateKey, rpId: options.rp.id!, userHandle: options.user.id, counter: 0 }
      credentials.set(id, credential)
      const cose = new Map<number | string, Cbor>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(x!, 'base64url')],
        [-3, Buffer.from(y!, 'base64url')],
      ])
      const added = Buffer.concat([Buffer.alloc(16), Buffer.from([0, rawId.length]), rawId, encode(cose)])
      const attestation = new Map<number | string, Cbor>([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', dataOf(credential, forgery, added)],
      ])
      return {
        id,
        rawId: id,
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON: clientData('webauthn.create', options.challenge, forgery).toString('base64url'),
          attestationObject: encode(attestation).toString('base64url'),
          transports: ['internal'],
        },
      }
    },

    get(options: PublicKeyCredentialRequestOptionsJSON, forgery: Forgery = {}): AuthenticationResponseJSON {
      const id = options.allowCredentials?.find((allowed) => credentials.has(allowed.id))?.id ?? [...credentials.keys()].at(-1)!
      const credential = credentials.get(id)!
      credential.counter++
      const authenticatorData = dataOf(credential, forgery)
      const clientDataJSON = clientData('webauthn.get', options.challenge, forgery)
      const signature = createSign('sha256')
        .update(Buffer.concat([authenticatorData, sha256(clientDataJSON)]))
        .sign(credentials.get(forgery.signedBy ?? id)!.key)
      return {
        id,
        rawId: id,
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON: clientDataJSON.toString('base64url'),
          authenticatorData: authenticatorData.toString('base64url'),
          signature: signature.toString('base64url'),
          userHandle: forgery.userHandle ?? credential.userHandle,
        },
      }
    },
  }
}
