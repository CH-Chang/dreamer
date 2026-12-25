import type { User, VertexCall } from '@dreamer/core'
import { AccessRequiredError, NoticeError, RequestError } from '../shared/errors'
import { forgetToken, requireToken, vertexScope } from './google-access'

export function customProject({ custom_gcp_project_id: project }: User): string {
  if (!project) throw new NoticeError('請先在設定填寫你的 GCP 專案')
  return project
}

export async function callVertex({ url, body }: VertexCall, signal?: AbortSignal): Promise<Response> {
  const token = requireToken(vertexScope)
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  }).catch((error) => {
    if (signal?.aborted) throw error
    throw new RequestError(0, '無法連線到 Vertex AI，請檢查網路後重試')
  })
  if (response.ok) return response
  if (response.status === 401) {
    void forgetToken(token)
    throw new AccessRequiredError()
  }
  const answer = await response.json().catch(() => null)
  throw new RequestError(response.status, `你的 GCP 專案回應錯誤：${answer?.error?.message ?? response.status}`)
}
