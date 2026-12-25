import {
  polishPrompt,
  readText,
  readTitles,
  textCall,
  titlePrompt,
  type TextPrompt,
} from '@dreamer/core'
import { authorize, findToken, vertexScope } from '../../app/google-access'
import { callServer } from '../../app/server-gateway'
import { callVertex, customProject } from '../../app/vertex-client'
import { NoticeError } from '../../shared/errors'
import { gateway, useSession } from '../../stores/session'

const NAMING_TIMEOUT_MS = 10_000

const isCustom = () => useSession.getState().user?.ai_mode === 'custom'

async function askVertex(prompt: TextPrompt, signal?: AbortSignal): Promise<unknown> {
  const project = customProject(useSession.getState().user!)
  await authorize(vertexScope)
  const { text } = await gateway().models.list()
  return (await callVertex(textCall(project, text, prompt), signal)).json()
}

function requireAnswer<T extends string | string[]>(answer: T): T {
  if (!answer.length) throw new NoticeError('AI 沒有回傳內容，請再試一次')
  return answer
}

export async function suggestTitles(description: string, signal?: AbortSignal): Promise<string[]> {
  if (isCustom()) return requireAnswer(readTitles(await askVertex(titlePrompt(description), signal)))
  return (await callServer<{ titles: string[] }>('ai/titles', { description }, signal)).titles
}

export async function polishText(text: string): Promise<string> {
  if (isCustom()) return requireAnswer(readText(await askVertex(polishPrompt(text))))
  return (await callServer<{ text: string }>('ai/polish', { text })).text
}

// Naming is a bonus while saving: it never opens a popup, waits long or stops the save.
export const suggestTitlesQuietly = async (description: string): Promise<string[]> =>
  isCustom() && !findToken(vertexScope)
    ? []
    : suggestTitles(description, AbortSignal.timeout(NAMING_TIMEOUT_MS)).catch(() => [])
