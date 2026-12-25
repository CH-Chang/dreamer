import { GEMINI_API, type VertexCall } from '@dreamer/core'
import { AccessRequiredError, RequestError } from '../shared/errors'
import { useAiKey } from '../stores/ai-key'
import { forgetToken, requireToken, vertexScope } from './google-access'
import { googlePages } from './google-pages'

export interface Remedy {
  message: string
  page?: keyof typeof googlePages
}

export class AiError extends RequestError {
  constructor(
    status: number,
    readonly remedy: Remedy,
  ) {
    super(status, remedy.message)
  }
}

type Problem = Remedy & { sign: RegExp }

const keyProblems: Problem[] = [
  {
    sign: /API_KEY_\w+_BLOCKED/,
    message: '這把金鑰設了使用限制，不能在這裡使用。請建立一把新的金鑰。',
    page: 'keys',
  },
  { sign: /leaked/i, message: 'Google 停用了這把金鑰，因為它可能已經外流。請建立一把新的金鑰。', page: 'keys' },
  {
    sign: /FREE_TIER_VERIFICATION_REQUIRED/,
    message: 'Google 要先驗證你的專案，才能使用免費額度。請在專案頁完成驗證。',
    page: 'projects',
  },
  {
    sign: /API_KEY_INVALID|^401/,
    message: 'Google 不認得這把金鑰。請重新複製整串。剛建立的金鑰最多要等一分鐘才能使用。',
    page: 'keys',
  },
  { sign: /^402/, message: '預付的額度用完了，請先加值。', page: 'credits' },
  { sign: /location is not supported/i, message: '你所在的地區還不能使用 Gemini API。' },
  { sign: /BILLING_DISABLED|FAILED_PRECONDITION/i, message: '這個功能需要帳單，請先替專案開啟。', page: 'projects' },
  { sign: /^403/, message: '這個專案目前不能使用，可能需要驗證或處理帳單。', page: 'projects' },
  { sign: /^404/, message: '這把金鑰不能使用目前的模型，請在設定換一個。' },
  { sign: /^429/, message: '額度用完了，請稍後再試。漫畫和影片沒有免費額度，需要先開啟帳單。', page: 'projects' },
  { sign: /^4/, message: 'Google 沒有接受這次的內容，請調整後再試。' },
  { sign: /^/, message: 'Google 暫時無法使用，請稍後再試。' },
]

const projectProblems: Problem[] = [
  {
    sign: /SERVICE_DISABLED/,
    message: '專案還沒啟用 Agent Platform API。剛啟用的話，請等幾分鐘再試。',
    page: 'projectApi',
  },
  { sign: /BILLING_DISABLED/, message: '專案還沒連結帳單帳戶。', page: 'projectBilling' },
  {
    sign: /IAM_PERMISSION_DENIED|USER_PROJECT_DENIED|CONSUMER_INVALID|RESOURCE_PROJECT_INVALID/,
    message: '找不到這個專案，或你的帳號沒有權限。請檢查專案 ID 和登入的帳號。',
    page: 'projectId',
  },
]

interface GoogleAnswer {
  error?: { code?: number | string; status?: string; message?: string; details?: { reason?: string }[] }
}

function explain(status: number, { error = {} }: GoogleAnswer, hasKey: boolean): Remedy {
  const facts = [status, error.code, error.status, error.message, ...(error.details ?? []).map(({ reason }) => reason)]
  const problem = (hasKey ? keyProblems : projectProblems).find(({ sign }) => sign.test(facts.join(' ')))
  return problem ?? { message: `你的 GCP 專案回應錯誤：${error.message ?? status}` }
}

export async function callAi(
  { url, body }: Pick<VertexCall, 'url' | 'body'>,
  signal?: AbortSignal,
  key = useAiKey.getState().key,
): Promise<Response> {
  const hasKey = url.startsWith(`${GEMINI_API}/`)
  const token = hasKey ? null : requireToken(vertexScope)
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : { 'x-goog-api-key': key ?? '' }),
    },
    body: body ? JSON.stringify(body) : undefined,
    // A redirect would carry the key to another host.
    redirect: 'error',
    signal,
  }).catch((error) => {
    if (signal?.aborted) throw error
    throw new RequestError(0, '無法連線到 Google，請檢查網路後重試')
  })
  if (response.ok) return response
  if (token && response.status === 401) {
    void forgetToken(token)
    throw new AccessRequiredError()
  }
  const answer = await response.json().catch(() => null)
  throw new AiError(response.status, explain(response.status, answer ?? {}, hasKey))
}
