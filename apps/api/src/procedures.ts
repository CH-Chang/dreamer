import {
  GENDERS,
  MAX_MESSAGE_LENGTH,
  MAX_REPORT_NOTE_LENGTH,
  MAX_TEXT_LENGTH,
  REGION_KEYS,
  type Gateway,
} from '@dreamer/core'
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

const cursor = id.nullish()
const side = z.number().int().positive().max(100_000).optional()

const attachment = z.object({
  kind: z.enum(['image', 'video', 'audio']),
  url: id,
  name: z.string().max(200),
  size: z.number().nonnegative(),
  width: side,
  height: side,
  seconds: z.number().nonnegative().max(86_400).optional(),
  once: z.literal(true).optional(),
})

const gender = z.enum(GENDERS)
const region = z.enum(REGION_KEYS)
const reason = z.enum(['spam', 'harassment', 'sexual', 'illegal', 'other'])
const note = z.string().max(MAX_REPORT_NOTE_LENGTH)

const modelOptions = z.partialRecord(z.enum(['size', 'ratio', 'seconds', 'resolution', 'sound']), z.string().max(20))

const procedures: Schemas = {
  users: {
    profile: z.tuple([]),
    author: z.tuple([handle]),
    isHandleFree: z.tuple([handle]),
    listIdentities: z.tuple([]),
    exportData: z.tuple([]),
    deleteAccount: z.tuple([handle, z.string().max(2048).optional()]),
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
    feed: z.tuple([cursor, z.object({ following: z.boolean().optional() }).optional()]),
    listPublic: z.tuple([handle, cursor]),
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
  social: {
    follow: z.tuple([handle]),
    unfollow: z.tuple([handle]),
    block: z.tuple([handle]),
    unblock: z.tuple([handle]),
    followers: z.tuple([handle, cursor]),
    following: z.tuple([handle, cursor]),
    friends: z.tuple([cursor]),
    blocked: z.tuple([cursor]),
    report: z.tuple([
      z.object({
        type: z.enum(['user', 'message', 'comment']),
        target: id,
        reason,
        note,
      }),
    ]),
    reports: z.tuple([cursor]),
    resolveReport: z.tuple([id]),
  },
  messages: {
    conversations: z.tuple([z.enum(['open', 'requests']), cursor]),
    open: z.tuple([handle]),
    list: z.tuple([handle, cursor]),
    send: z.tuple([
      z.object({ handle, clientId: id, text: z.string().max(MAX_MESSAGE_LENGTH), attachment: attachment.nullish() }),
    ]),
    accept: z.tuple([handle]),
    decline: z.tuple([handle]),
    read: z.tuple([handle, id]),
    unread: z.tuple([]),
    unsend: z.tuple([id]),
    openOnce: z.tuple([id, z.string().max(64)]),
    spentPhotos: z.tuple([]),
    forgetPhotos: z.tuple([z.array(id).max(20)]),
    clear: z.tuple([handle]),
  },
  matching: {
    profile: z.tuple([]),
    join: z.tuple([
      z.object({
        gender,
        birthYear: z.number().int(),
        region,
        friends: z.array(gender).max(10).nullable(),
        romance: z.array(gender).max(10).nullable(),
        wantedRegions: z.array(region).max(50),
        minAge: z.number().int(),
        maxAge: z.number().int().nullable(),
      }),
    ]),
    leave: z.tuple([]),
    today: z.tuple([]),
    invite: z.tuple([id]),
    skip: z.tuple([id]),
    accept: z.tuple([id]),
    decline: z.tuple([id]),
    chats: z.tuple([cursor]),
    chat: z.tuple([id]),
    messages: z.tuple([id, cursor]),
    send: z.tuple([z.object({ code: id, clientId: id, text: z.string().max(MAX_MESSAGE_LENGTH) })]),
    read: z.tuple([id, id]),
    setReveal: z.tuple([id, z.boolean()]),
    close: z.tuple([id]),
    block: z.tuple([id]),
    report: z.tuple([z.object({ code: id, messageId: id.nullable(), reason, note })]),
  },
}

export function findProcedure(group: string, method: string): z.ZodType<unknown[]> | undefined {
  if (!Object.hasOwn(procedures, group)) return undefined
  const methods = procedures[group as keyof Gateway] as unknown as Record<string, z.ZodType<unknown[]>>
  return Object.hasOwn(methods, method) ? methods[method] : undefined
}
