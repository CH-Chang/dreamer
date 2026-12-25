import { create } from 'zustand'
import { deleteRecord, readRecord, writeRecord } from '../platform/device-records'
import { NoticeError } from '../shared/errors'
import { onAccountChange, useSession, viewerId } from './session'

interface AiKey {
  owner: string
  key: string
}

const RECORD = 'ai-key'

export const useAiKey = create<{ owner: string | null; key: string | null }>()(() => ({ owner: null, key: null }))

const deleteKey = () => deleteRecord(RECORD).catch(() => undefined)

export async function restoreAiKey(owner: string) {
  const record = await readRecord<AiKey>(RECORD).catch(() => undefined)
  if (record && record.owner !== owner) await deleteKey()
  useAiKey.setState({ owner, key: record?.owner === owner ? record.key : null })
}

export async function saveAiKey(key: string) {
  const owner = viewerId()!
  useAiKey.setState({ owner, key })
  await writeRecord(RECORD, { owner, key }).catch(() => undefined)
}

export async function forgetAiKey() {
  useAiKey.setState({ key: null })
  await deleteKey()
}

onAccountChange(async () => {
  const id = viewerId()
  if (id === useAiKey.getState().owner) return
  useAiKey.setState({ owner: null, key: null })
  if (!id) return
  await restoreAiKey(id)
  if (viewerId() !== id) useAiKey.setState({ owner: null, key: null })
})

// Null means the key, which stands for its own project.
export function ownProject(): string | null {
  if (useAiKey.getState().key) return null
  const project = useSession.getState().user?.custom_gcp_project_id
  if (!project) throw new NoticeError('請先完成 AI 設定')
  return project
}

export const hasOwnAi = () => Boolean(useAiKey.getState().key || useSession.getState().user?.custom_gcp_project_id)
