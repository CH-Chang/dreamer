import { createGateway, type Gateway } from '@dreamer/core'
import { importSigningKey, signRequest } from '@dreamer/core/signing'
import type { APIRequestContext, APIResponse } from '@playwright/test'
import { credentialPrefix, emailOf } from './names'

export interface Member {
  name: string
  email: string
  gateway: Gateway
  sign(method: string, path: string, body?: string): Promise<Record<string, string>>
  get(path: string): Promise<APIResponse>
  post(path: string, input?: unknown): Promise<APIResponse>
}

export async function startSession(request: APIRequestContext, name: string, options: object = {}) {
  const { nonce } = await (await request.get('/api/session/nonce')).json()
  return request.post('/api/session', {
    data: { provider: 'google', credential: credentialPrefix + name, nonce, bearer: true, ...options },
  })
}

export function createMember(
  request: APIRequestContext,
  name: string,
  { token, signingKey }: { token: string; signingKey: string },
): Member {
  const sign = async (method: string, path: string, body = '') => {
    const signed = {
      method,
      path: `/api/${path}`,
      date: new Date().toISOString(),
      nonce: crypto.randomUUID(),
      body: new TextEncoder().encode(body),
    }
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Date': signed.date,
      'X-Nonce': signed.nonce,
      'X-Signature': await signRequest(await importSigningKey(signingKey), signed),
    }
  }

  const post = async (path: string, input: unknown = {}) => {
    const body = JSON.stringify(input)
    return request.post(`/api/${path}`, { data: Buffer.from(body), headers: await sign('POST', path, body) })
  }

  return {
    name,
    email: emailOf(name),
    sign,
    post,
    get: async (path) => request.get(`/api/${path}`, { headers: await sign('GET', path) }),
    gateway: createGateway(async (group, method, args) => {
      const response = await post(`${group}/${method}`, args)
      const answer = await response.json()
      if (!response.ok()) throw new Error(`${response.status()} ${answer.message}`)
      return answer
    }),
  }
}

export async function registerMember(request: APIRequestContext, name: string): Promise<Member> {
  const response = await startSession(request, name, { acceptedTerms: true, handle: name })
  if (!response.ok()) throw new Error(`Sign in responded with ${response.status()}`)
  return createMember(request, name, await response.json())
}
