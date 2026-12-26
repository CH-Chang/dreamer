import type { Likeness } from './likeness'
import type { OmenKey } from './omens'
import type { Region } from './regions'

export type Role = 'user' | 'admin'
export type Language = 'zh-TW' | 'en-US' | 'zh-CN'
export type AiMode = 'system' | 'custom'
export type Visibility = 'public' | 'private'
export type DreamKind = 'night' | 'nap'
export type ArtworkKind = 'comic' | 'video'
// A lost work is one whose file is gone from the Drive of its owner.
export type ArtworkStatus = 'generating' | 'done' | 'failed' | 'lost'
export type ModelKind = 'text' | ArtworkKind
export type ModelOption = 'size' | 'ratio' | 'seconds' | 'resolution' | 'sound'
export type ModelOptions = Partial<Record<ModelOption, string>>
export type CommentTarget = 'dream' | ArtworkKind
export type AttachmentKind = 'image' | 'video' | 'audio'
export type OnceState = 'waiting' | 'opened' | 'expired'
export type ReportType = 'user' | 'message' | 'comment' | 'match'
export type Gender = 'female' | 'male' | 'nonbinary' | 'private'
export type ReportReason = 'spam' | 'harassment' | 'sexual' | 'illegal' | 'other'

export interface User {
  id: string
  email: string
  handle: string
  handle_changed_at: string
  name: string
  avatar_url: string
  bio: string
  default_visibility: Visibility
  role: Role
  language: Language
  ai_mode: AiMode
  custom_gcp_project_id: string
  // Empty for people who came from the old sheet and have not confirmed yet.
  consented_at: string
  created_at: string
}

export interface Identity {
  id: string
  user_id: string
  provider: string
  subject: string
  email: string
  created_at: string
}

export interface Dream {
  id: string
  user_id: string
  date: string
  kind: DreamKind
  title: string
  title_candidates: string[]
  description: string
  tags: string[]
  visibility: Visibility
  created_at: string
  updated_at: string
}

export interface Category {
  id: string
  user_id: string
  name: string
  color: string
  icon: string
  sort_order: number
  created_at: string
}

export interface ModelChoice {
  model: string
  options: ModelOptions
}

export interface Artwork extends ModelChoice {
  id: string
  dream_id: string
  user_id: string
  kind: ArtworkKind
  status: ArtworkStatus
  url: string
  mode: AiMode
  operation: string
  with_character: boolean
  created_at: string
  updated_at: string
}

export interface Comment {
  id: string
  dream_id: string
  target_type: CommentTarget
  target_id: string
  user_id: string
  content: string
  parent_id: string | null
  mentions: string[]
  created_at: string
  updated_at: string
}

export interface EditLog {
  id: string
  dream_id: string
  changes: Record<string, { from: string; to: string }>
  created_at: string
}

export interface RateLimit {
  id: string
  type: ModelKind
  scope: string
  daily_limit: number
  monthly_limit: number
  created_at: string
  updated_at: string
}

export interface Setting extends ModelChoice {
  id: ModelKind
  updated_at: string
}

// What one person is to another. The two people always have one row each.
export interface Tie {
  id: string
  user_id: string
  other_id: string
  follows: boolean
  followed_by: boolean
  blocks: boolean
  blocked_by: boolean
  // Either of them blocks the other.
  is_hidden: boolean
  followed_at: string
  hidden_at: string
}

// One side of a conversation. Both sides change together, so each write sees the last one.
export interface Conversation {
  id: string
  thread_id: string
  user_id: string
  other_id: string
  state: 'new' | 'requested' | 'request' | 'declined' | 'open'
  box: 'open' | 'requests' | 'hidden'
  is_blocked: boolean
  unread: number
  last_message_id: string
  last_at: string
  read_at: string
  read_up_to: string
  visible_from: string
}

export interface Attachment {
  kind: AttachmentKind
  url: string
  name: string
  size: number
  width?: number
  height?: number
  seconds?: number
  // A photo that the receiver can open a single time.
  once?: true
}

export interface Message {
  id: string
  thread_id: string
  user_id: string
  client_id: string
  text: string
  url: string
  attachment: Omit<Attachment, 'url' | 'once'> | null
  once: boolean
  opened_at: string
  // The hash of the key that opened it.
  opened_by: string
  created_at: string
}

// What a person who joined matching told, and all public dreams together. The id is the user id.
export interface MatchDetails {
  id: string
  gender: Gender
  birth_year: number
  region: Region
  // Who to meet and why, see toFits.
  fits: string[]
  regions: string[]
  min_age: number
  max_age: number
  dreams: number
  omens: OmenKey[]
  signs: string
  starts_on: string
  seen_on: string
  gender_changed_at: string
  joined_at: string
}

export interface MatchTraits {
  id: string
  user_id: string
  date: string
  omens: OmenKey[]
  // Empty until the text was compared by the AI.
  signs: string
  updated_at: string
}

export interface Suggestion {
  code: string
  seed: string
  other_id: string
  likeness: Likeness
  omens: OmenKey[]
  dream_id: string
  other_dream_id: string
}

// The suggestions of one day. The id is the user id.
export interface MatchList {
  id: string
  day: string
  items: Suggestion[]
}

// One side of a match. Once both sides have the same code they change together.
export interface Match extends Suggestion {
  id: string
  user_id: string
  state: 'skipped' | 'invited' | 'invitation' | 'declined' | 'open' | 'closed' | 'revealed'
  blocks: boolean
  has_written: boolean
  exchanges: number
  wants_reveal: boolean
  other_wants_reveal: boolean
  unread: number
  last_message_id: string
  last_at: string
  read_at: string
  read_up_to: string
}

// Nobody else learns whether someone uses two steps. The id is the user id.
export interface Security {
  id: string
  two_step: boolean
  totp_secret: string
  recovery_codes: string[]
  updated_at: string
}

export interface Passkey {
  id: string
  user_id: string
  public_key: string
  counter: number
  transports: string[]
  name: string
  backed_up: boolean
  created_at: string
  used_at: string
}

export interface Report {
  id: string
  user_id: string
  reported_id: string
  type: ReportType
  reason: ReportReason
  note: string
  message: { text: string; attachment: Attachment | null } | null
  comment: { text: string; dreamId: string } | null
  created_at: string
}
