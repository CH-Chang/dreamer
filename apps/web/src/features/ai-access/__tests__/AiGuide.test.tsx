import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { needsAiGuide, useAiGuide } from '../../../stores/ai-guide'
import { useAiKey } from '../../../stores/ai-key'
import { useSession } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { AiGuide } from '../AiGuide'

vi.mock('../../../app/server-gateway', () => ({}))
vi.mock('../../../app/google-access', () => ({
  authorize: async () => {},
  forgetToken: async () => {},
  prepareGoogle: async () => {},
  requireToken: () => 'token',
  vertexScope: 'vertex',
}))

const key = 'AQ.secret-key-of-ann-0123456789'
const fetcher = vi.fn<typeof fetch>()
const onDone = vi.fn()

const refuse = (status: number, reason: string) =>
  Response.json({ error: { status: 'X', message: `refused ${key}`, details: [{ reason }] } }, { status })

const test = async (value: string) => {
  const input = screen.getByRole('textbox')
  await userEvent.clear(input)
  await userEvent.type(input, value)
  await userEvent.click(screen.getByRole('button', { name: /^測試/ }))
}

beforeEach(async () => {
  vi.stubGlobal('fetch', fetcher.mockReset())
  onDone.mockReset()
  useAiGuide.getState().finish()
  useAiKey.setState({ key: null })
  await createLocalApp().signIn('ann')
  renderAt('/', <AiGuide doneLabel="前往日曆" onDone={onDone} onSkip={vi.fn()} />)
})

afterEach(() => vi.unstubAllGlobals())

it('tests a key in a header, keeps it on the device and says what works', async () => {
  fetcher.mockResolvedValue(
    Response.json({ models: ['gemini-3.8-flash', 'gemini-omni-1.2-flash'].map((id) => ({ name: `models/${id}` })) }),
  )
  await userEvent.click(screen.getByRole('button', { name: /Gemini API 金鑰/ }))
  expect(screen.getByRole('link', { name: '開啟 AI Studio' })).toHaveAttribute('target', '_blank')
  await test(key)

  const [text, comic, video] = within(await screen.findByRole('list')).getAllByRole('listitem')
  expect(text).toHaveTextContent('可以使用')
  expect(comic).toHaveTextContent('沒有可用的模型')
  expect(video).toHaveTextContent('需要帳單')
  const [url, init] = fetcher.mock.calls[0]
  expect(new URL(String(url)).host).toBe('generativelanguage.googleapis.com')
  expect(url).not.toContain(key)
  expect(init).toMatchObject({ headers: { 'x-goog-api-key': key }, redirect: 'error' })
  expect(useAiKey.getState().key).toBe(key)
  expect(useSession.getState().user?.ai_mode).toBe('custom')
  expect(JSON.stringify([useSession.getState().user, { ...localStorage }, { ...sessionStorage }])).not.toContain(key)

  await userEvent.click(screen.getByRole('button', { name: '前往日曆' }))
  expect(onDone).toHaveBeenCalled()
})

it('explains why a key fails, where to go, and never repeats the key', async () => {
  await userEvent.click(screen.getByRole('button', { name: /Gemini API 金鑰/ }))
  await test('short')
  expect(screen.getByRole('alert')).toHaveTextContent('不像完整的金鑰')
  expect(fetcher).not.toHaveBeenCalled()

  for (const [status, reason, message] of [
    [400, 'API_KEY_INVALID', '不認得這把金鑰'],
    [403, 'API_KEY_HTTP_REFERRER_BLOCKED', '使用限制'],
    [403, 'BILLING_DISABLED', '需要帳單'],
  ] as const) {
    fetcher.mockResolvedValueOnce(refuse(status, reason))
    await test(key)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(message))
    expect(screen.getByRole('alert')).not.toHaveTextContent(key)
    expect(screen.getByRole('link', { name: '前往處理' })).toBeInTheDocument()
  }
  expect(useAiKey.getState().key).toBeNull()
})

it('tests a project with the permission of the person and remembers the place', async () => {
  useAiKey.setState({ key })
  await userEvent.click(screen.getByRole('button', { name: /我的 GCP 專案/ }))
  fetcher.mockResolvedValueOnce(refuse(403, 'SERVICE_DISABLED')).mockResolvedValueOnce(Response.json({ totalTokens: 1 }))
  await test('my-project')
  expect(await screen.findByRole('alert')).toHaveTextContent('還沒啟用 Agent Platform API')
  expect(JSON.parse(localStorage.getItem('dreamer_ai_guide')!).state).toEqual({ path: 'project', project: 'my-project' })

  await userEvent.click(screen.getByRole('button', { name: '測試專案' }))
  expect(await screen.findAllByText('可以使用')).toHaveLength(3)
  const [url, init] = fetcher.mock.calls[1]
  expect(url).toMatch(/aiplatform\.googleapis\.com\/.*my-project.*:countTokens$/)
  expect(JSON.stringify(init)).not.toContain(key)
  expect(useSession.getState().user?.custom_gcp_project_id).toBe('my-project')
  expect(useAiKey.getState().key).toBeNull()
})

it('opens instead of an error only when the own account is chosen and nothing is set up', () => {
  const { patchUser } = useSession.getState()
  expect(needsAiGuide()).toBe(false)
  patchUser({ ai_mode: 'custom' })
  expect(needsAiGuide()).toBe(true)
  expect(useAiGuide.getState().isOpen).toBe(true)
  useAiKey.setState({ key })
  expect(needsAiGuide()).toBe(false)
})
