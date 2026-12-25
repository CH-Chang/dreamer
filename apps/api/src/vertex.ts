import type { User, VertexCall } from '@dreamer/core'
import { ApiError } from './errors'
import type { ServiceAccount } from './service-account'

const adminReasons: Record<number, (model: string) => string> = {
  403: (model) => `專案沒有使用模型 ${model} 的權限，請檢查 Vertex AI API 與服務帳戶，或在管理頁改選其他模型`,
  404: (model) => `模型 ${model} 已停用或不開放給此專案，請在管理頁改選其他模型`,
}

export const createVertexClient =
  ({ getAccessToken }: ServiceAccount, fetcher: typeof fetch) =>
  async ({ model, url, body }: VertexCall, { role }: User, missing?: ApiError): Promise<Response> => {
    let reason: string | undefined
    try {
      const response = await fetcher(url, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await getAccessToken()}` },
        body: body ? JSON.stringify(body) : undefined,
      })
      if (response.ok) return response
      await response.body?.cancel()
      console.error(`Vertex responded with ${response.status} for ${model}`)
      if (response.status === 404 && missing) throw missing
      if (role === 'admin') reason = adminReasons[response.status]?.(model)
    } catch (error) {
      if (error === missing) throw error
      console.error('Vertex request failed', error)
    }
    throw new ApiError(502, reason ?? 'AI 服務暫時無法使用，請稍後再試')
  }
