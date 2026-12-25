import { MAX_TEXT_LENGTH, type Gateway } from '@dreamer/core'
import { z } from 'zod'

type Schemas = {
  [G in keyof Gateway]: {
    [M in keyof Gateway[G]]: Gateway[G][M] extends (...args: infer A) => unknown ? z.ZodType<A> : never
  }
}

const id = z.string().min(1).max(200)
const text = z.string().max(MAX_TEXT_LENGTH)
const kind = z.enum(['comic', 'video'])
const visibility = z.enum(['public', 'private'])
export const handle = z.string().min(1).max(50)
const mode = z.enum(['system', 'custom'])
export const language = z.enum(['zh-TW', 'en-US', 'zh-CN'])

const dreamFields = z.object({
  title: text,
  title_candidates: z.array(text).max(20),
  description: text,
  tags: z.array(id).max(200),
  visibility,
  kind: z.enum(['night', 'nap']),
})

const category = z.object({ name: text, color: text, icon: text })

const modelOptions = z.partialRecord(z.enum(['size', 'ratio', 'seconds', 'resolution', 'sound']), z.string().max(20))

const procedures: Schemas = {
  users: {
    profile: z.tuple([]),
    author: z.tuple([handle]),
    isHandleFree: z.tuple([handle]),
    listIdentities: z.tuple([]),
    exportData: z.tuple([]),
    deleteAccount: z.tuple([handle]),
    update: z.tuple([
      z
        .object({
          handle,
          name: text,
          bio: text,
          default_visibility: visibility,
          avatar_url: text,
          language,
          ai_mode: mode,
          custom_gcp_project_id: text,
        })
        .partial(),
    ]),
  },
  dreams: {
    listMonth: z.tuple([z.number().int(), z.number().int()]),
    listAll: z.tuple([]),
    get: z.tuple([id]),
    feed: z.tuple([id.nullish()]),
    listPublic: z.tuple([handle, id.nullish()]),
    create: z.tuple([dreamFields.partial().extend({ date: text, description: text })]),
    update: z.tuple([id, dreamFields.partial()]),
    delete: z.tuple([id]),
    history: z.tuple([id]),
  },
  categories: {
    list: z.tuple([handle.nullish()]),
    create: z.tuple([category.partial().extend({ name: text })]),
    update: z.tuple([id, category.extend({ sort_order: z.number() }).partial()]),
    delete: z.tuple([id]),
  },
  artworks: {
    list: z.tuple([id]),
    listMine: z.tuple([]),
    begin: z.tuple([z.object({ dreamId: id, kind, mode, withCharacter: z.boolean(), withKey: z.boolean().optional() })]),
    finish: z.tuple([id, id]),
    fail: z.tuple([id]),
    restore: z.tuple([id]),
    delete: z.tuple([id]),
    usage: z.tuple([kind]),
    setOperation: z.tuple([id, z.string().min(1).max(2000)]),
  },
  comments: {
    list: z.tuple([id]),
    create: z.tuple([
      z.object({
        target_type: z.enum(['dream', 'comic', 'video']),
        target_id: id,
        content: text,
        parent_id: id.nullish(),
      }),
    ]),
    update: z.tuple([id, text]),
    delete: z.tuple([id]),
  },
  rateLimits: {
    list: z.tuple([]),
    save: z.tuple([z.object({ type: kind, scope: id, daily_limit: z.number(), monthly_limit: z.number() })]),
    delete: z.tuple([id]),
    listSite: z.tuple([]),
    saveSite: z.tuple([
      z.enum(['text', 'comic', 'video']),
      z.object({ daily_limit: z.number(), monthly_limit: z.number() }),
    ]),
  },
  models: {
    list: z.tuple([]),
    save: z.tuple([z.enum(['text', 'comic', 'video']), z.object({ model: id, options: modelOptions })]),
  },
}

export function findProcedure(group: string, method: string): z.ZodType<unknown[]> | undefined {
  if (!Object.hasOwn(procedures, group)) return undefined
  const methods = procedures[group as keyof Gateway] as unknown as Record<string, z.ZodType<unknown[]>>
  return Object.hasOwn(methods, method) ? methods[method] : undefined
}
