import {
  fitChoice,
  polishPrompt,
  readText,
  readTitles,
  textCall,
  titlePrompt,
  type TextPrompt,
} from '@dreamer/core'
import { callAi } from '../../app/ai-client'
import { authorize, findToken, vertexScope } from '../../app/google-access'
import { callServer } from '../../app/server-gateway'
import { NoticeError } from '../../shared/errors'
import { ownProject, useAiKey } from '../../stores/ai-key'
import { gateway, useSession } from '../../stores/session'

const NAMING_TIMEOUT_MS = 10_000

const isCustom = () => useSession.getState().user?.ai_mode === 'custom'

async function askOwnAi(prompt: TextPrompt, signal?: AbortSignal): Promise<unknown> {
  const project = ownProject()
  if (project !== null) await authorize(vertexScope)
  const { text } = await gateway().models.list()
  return (await callAi(textCall(project, fitChoice('text', text, project === null), prompt), signal)).json()
}

function requireAnswer<T extends string | string[]>(answer: T): T {
  if (!answer.length) throw new NoticeError('AI 沒有回傳內容，請再試一次')
  return answer
}

export async function suggestTitles(description: string, signal?: AbortSignal): Promise<string[]> {
  if (isCustom()) return requireAnswer(readTitles(await askOwnAi(titlePrompt(description), signal)))
  return (await callServer<{ titles: string[] }>('ai/titles', { description }, signal)).titles
}

export async function polishText(text: string): Promise<string> {
  if (isCustom()) return requireAnswer(readText(await askOwnAi(polishPrompt(text))))
  return (await callServer<{ text: string }>('ai/polish', { text })).text
}

// Naming is a bonus while saving: it never opens a popup, waits long or stops the save.
export async function suggestTitlesQuietly(description: string): Promise<string[]> {
  if (isCustom() && !useAiKey.getState().key && !findToken(vertexScope)) return []
  return suggestTitles(description, AbortSignal.timeout(NAMING_TIMEOUT_MS)).catch(() => [])
}
