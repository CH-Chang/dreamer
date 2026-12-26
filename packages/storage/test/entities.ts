import type {
  Artwork,
  Category,
  Comment,
  Conversation,
  Dream,
  EditLog,
  Identity,
  Message,
  RateLimit,
  Report,
  Setting,
  Tie,
  User,
} from '@dreamer/core'

export const at = '2026-08-10T00:00:00.000Z'

export const user = (id: string, patch: Partial<User> = {}): User => ({
  id,
  email: 'a@x.com',
  handle: 'moon',
  handle_changed_at: '',
  name: 'A',
  avatar_url: 'drive://avatar',
  bio: '',
  default_visibility: 'public',
  role: 'user',
  language: 'zh-TW',
  ai_mode: 'system',
  custom_gcp_project_id: '',
  consented_at: '',
  created_at: at,
  ...patch,
})

export const identity = (id: string, patch: Partial<Identity> = {}): Identity => ({
  id,
  user_id: 'u1',
  provider: 'google',
  subject: '1',
  email: 'a@x.com',
  created_at: at,
  ...patch,
})

export const dream = (id: string, patch: Partial<Dream> = {}): Dream => ({
  id,
  user_id: 'a@x.com',
  date: '2026-08-10',
  kind: 'night',
  title: id,
  title_candidates: ['海', '月'],
  description: 'text',
  tags: ['c1'],
  visibility: 'public',
  created_at: at,
  updated_at: at,
  ...patch,
})

export const category = (id: string, patch: Partial<Category> = {}): Category => ({
  id,
  user_id: 'a@x.com',
  name: '海',
  color: '#fff',
  icon: 'wave',
  sort_order: 1,
  created_at: at,
  ...patch,
})

export const artwork = (id: string, patch: Partial<Artwork> = {}): Artwork => ({
  id,
  dream_id: 'd1',
  user_id: 'a@x.com',
  kind: 'video',
  status: 'generating',
  url: '',
  mode: 'system',
  operation: '',
  with_character: false,
  model: '',
  options: {},
  created_at: at,
  updated_at: at,
  ...patch,
})

export const comment = (id: string, patch: Partial<Comment> = {}): Comment => ({
  id,
  dream_id: 'd1',
  target_type: 'dream',
  target_id: 'd1',
  user_id: 'a@x.com',
  content: 'hi',
  parent_id: null,
  mentions: [],
  created_at: at,
  updated_at: at,
  ...patch,
})

export const editLog = (id: string, patch: Partial<EditLog> = {}): EditLog => ({
  id,
  dream_id: 'd1',
  changes: { title: { from: '', to: '海' } },
  created_at: at,
  ...patch,
})

export const rateLimit = (id: string, patch: Partial<RateLimit> = {}): RateLimit => ({
  id,
  type: 'video',
  scope: 'system',
  daily_limit: 0,
  monthly_limit: 30,
  created_at: at,
  updated_at: '',
  ...patch,
})

export const tie = (id: string, patch: Partial<Tie> = {}): Tie => ({
  id,
  user_id: 'u1',
  other_id: 'u2',
  follows: true,
  followed_by: false,
  blocks: false,
  blocked_by: false,
  is_hidden: false,
  followed_at: at,
  hidden_at: '',
  ...patch,
})

export const conversation = (id: string, patch: Partial<Conversation> = {}): Conversation => ({
  id,
  thread_id: 't1',
  user_id: 'u1',
  other_id: 'u2',
  state: 'open',
  box: 'open',
  is_blocked: false,
  unread: 2,
  last_message_id: 'w1',
  last_at: at,
  read_at: '',
  read_up_to: '',
  visible_from: '',
  ...patch,
})

export const message = (id: string, patch: Partial<Message> = {}): Message => ({
  id,
  thread_id: 't1',
  user_id: 'u2',
  client_id: id,
  text: '你好',
  url: '',
  attachment: null,
  created_at: at,
  ...patch,
})

export const report = (id: string, patch: Partial<Report> = {}): Report => ({
  id,
  user_id: 'u1',
  reported_id: 'u2',
  type: 'user',
  reason: 'spam',
  note: '',
  message: null,
  comment: null,
  created_at: at,
  ...patch,
})

export const setting = (id: Setting['id'], patch: Partial<Setting> = {}): Setting => ({
  id,
  model: 'm1',
  options: { size: '1K' },
  updated_at: at,
  ...patch,
})
