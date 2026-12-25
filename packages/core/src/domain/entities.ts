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
