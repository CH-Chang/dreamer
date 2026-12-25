import type { ModelChoice, ModelKind } from '../domain/entities'
import { DomainError } from '../domain/errors'
import { fitChoice, isModelChoice } from '../domain/models'
import { isModelKind, requireValid } from '../domain/validation'
import { save } from '../ports/store'
import { requireAdmin, requireUser, requireViewer, type Dependencies, type Viewer } from './context'

export type ModelChoices = Record<ModelKind, ModelChoice>

export const createModelUsecases = ({ store, now, isPersonal }: Dependencies) => ({
  async list(viewer: Viewer): Promise<ModelChoices> {
    requireViewer(viewer)
    const settings = await store.settings.find()
    const choiceOf = (kind: ModelKind) => fitChoice(kind, settings.find(({ id }) => id === kind))
    return { text: choiceOf('text'), comic: choiceOf('comic'), video: choiceOf('video') }
  },

  async save(viewer: Viewer, kind: ModelKind, { model, options }: ModelChoice): Promise<ModelChoice> {
    await (isPersonal ? requireUser : requireAdmin)(store, viewer)
    const id = requireValid(kind, isModelKind, '模型用途')
    const choice = { model, options }
    if (!isModelChoice(id, choice)) throw new DomainError('invalid', '不支援此模型或選項')
    await store.commit([save('settings', { id, ...choice, updated_at: now().toISOString() })])
    return choice
  },
})
