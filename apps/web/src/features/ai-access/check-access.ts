import { GEMINI_API, isGcpProject, modelsFor, projectCheckCall, type ModelKind } from '@dreamer/core'
import { AiError, callAi } from '../../app/ai-client'
import { authorize, vertexScope } from '../../app/google-access'

export interface Finding {
  kind: ModelKind
  state: 'ready' | 'billing' | 'missing'
}

const kinds: ModelKind[] = ['text', 'comic', 'video']

// Listing the models is free, and tells nothing about billing.
export async function checkKey(key: string): Promise<Finding[]> {
  if (!/^[!-~]{20,}$/.test(key)) {
    throw new AiError(400, { message: '這不像完整的金鑰，請到 Google AI Studio 重新複製整串。', page: 'keys' })
  }
  const response = await callAi({ url: `${GEMINI_API}/models?pageSize=1000` }, undefined, key)
  const { models = [] }: { models?: { name: string }[] } = await response.json()
  const listed = new Set(models.map(({ name }) => name.replace('models/', '')))
  return kinds.map((kind) => {
    const isListed = modelsFor(kind, true).some(({ id }) => listed.has(id))
    return { kind, state: !isListed ? 'missing' : kind === 'text' ? 'ready' : 'billing' }
  })
}

export async function checkProject(project: string): Promise<Finding[]> {
  if (!isGcpProject(project)) {
    throw new AiError(400, { message: '專案 ID 的格式不正確。它不是專案名稱，也不是編號。', page: 'projectId' })
  }
  await authorize(vertexScope)
  await callAi(projectCheckCall(project))
  return kinds.map((kind) => ({ kind, state: 'ready' }))
}
