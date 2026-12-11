export type SocialPlatform =
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'twitter'
  | 'linkedin'
  | 'facebook'

export interface Brand {
  id: string
  name: string
  logo: string
  coverImage: string
  description: string
  handles: {
    instagram?: string
    tiktok?: string
    youtube?: string
    twitter?: string
    linkedin?: string
    facebook?: string
    website?: string
  }
  stats: {
    postsThisWeek: number
    engagementRate: string
    followers: string
  }
  color_theme?: string
  _raw?: any
}

export interface Post {
  id: string
  brandId: string
  platform: SocialPlatform
  contentType: 'post' | 'story' | 'reel' | 'carousel' | 'tweet'
  content: string
  caption: string
  mediaUrls: string[]
  status: 'draft' | 'scheduled' | 'published' | 'approved'
  scheduledDate?: string
  publishedDate?: string
  engagement?: {
    likes: number
    comments: number
    shares: number
  }
  hashtags: string[]
  trendId?: string
  templateId?: string
  tags?: string[]
  targetNetworks?: string[]
  width?: number
  height?: number
  duration?: number
  isFavorite?: boolean
  isArchived?: boolean
  revisionCount?: number
  approvalLevel?: string
  campaignId?: string
  isReviewed?: boolean
  reviewNotes?: string
  campaignFormat?: string
  origin?: string
  feed_item_id?: string
  feedItemId?: string
  aiSynced?: boolean
  studioMetadata?: Record<string, any>
  aiEnrichment?: Record<string, any>
  created?: string
  createdAt?: string
  _raw?: any
}

export interface CampaignRecord {
  id: string
  user: string
  brand?: string
  name: string
  objective: 'engajar' | 'vender' | 'awareness'
  brand_voice?: string
  briefing: string
  target_url?: string
  cta?: string
  formats: string[]
  status: 'draft' | 'active' | 'completed' | 'archived'
  total_credits?: number
  style_guidelines?: Record<string, unknown> | string | null
  style_pattern?: string | null
  created: string
  updated: string
  expand?: {
    brand?: Brand
  }
}

export interface IdeaCard {
  id: string
  source: 'Twitter' | 'Instagram' | 'Blog' | 'Notícias' | 'TikTok'
  title: string
  snippet: string
  thumbnail: string
  likesCount: number
  isLiked?: boolean
  isSaved?: boolean
  category: string
  brandId?: string
  originalUrl?: string
  _raw?: any
}

export interface NotificationItem {
  id: string
  title: string
  message: string
  time: string
  read: boolean
  type: 'post' | 'system' | 'ai' | 'schedule'
}

export interface UserProfile {
  id: string
  name: string
  email: string
  avatar: string
  plan: string
  bio?: string
  profession?: string
  company?: string
  instagram?: string
  website?: string
  menu_layout?: 'sidebar' | 'topbar'
  app_color?: string
  role?: 'member' | 'admin'
  org_role?: 'owner' | 'admin' | 'editor' | 'viewer'
  share_community?: boolean
  notif_app?: boolean
  notif_email?: boolean
  notif_push?: boolean
  notify_whatsapp?: boolean
  notify_new_content?: boolean
  notify_email_digest?: boolean
  notify_digest_last_sent?: string
  /** Hora do dia (0–23) do resumo por e-mail; ausente = 11h (migration 0282). */
  notify_digest_hour?: number
  /** Redes de que quer receber e-mail; vazio/ausente = todas (migration 0282). */
  notify_email_networks?: string[]
  /** Modo do resumo: 'daily' (padrão) ou 'weekly' (migration 0282). */
  notify_digest_mode?: 'daily' | 'weekly'
  referral_code?: string
  onboarding_completed?: boolean
  reminder_daily_post?: boolean
  reminder_daily_time?: string
  reminder_weekly_summary?: boolean
  reminder_weekly_time?: string
  reminder_client_approval?: boolean
  reminder_best_times?: boolean
  reminder_channel?: 'in_app' | 'email' | 'push' | 'all'
}

export interface CategoryRecord {
  id: string
  name: string
  slug: string
  created: string
  updated: string
}

export interface TrendRecord {
  id: string
  title: string
  description: string
  source_url: string
  image_url: string
  category: string
  popularity_score: number
  user: string | null
  created: string
  updated: string
  expand?: {
    category?: CategoryRecord
  }
}

export interface SavedPostRecord {
  id: string
  trend: string
  user: string
  saved_at: string
  created: string
  updated: string
  expand?: {
    trend?: TrendRecord
  }
}

export interface SocialAccountRecord {
  id: string
  user: string
  brand?: string
  platform: 'Instagram' | 'Facebook'
  external_handle: string
  status: 'connected' | 'disconnected'
  created: string
  updated: string
}

export interface SocialMetricRecord {
  id: string
  user: string
  brand?: string
  platform: 'Instagram' | 'Facebook'
  date: string
  followers_count: number
  engagement_rate: number
  posts_count: number
  created: string
  updated: string
}

export interface PostTemplateRecord {
  id: string
  user: string
  brand?: string
  name: string
  type: 'feed' | 'story'
  network?:
    | 'instagram'
    | 'facebook'
    | 'linkedin'
    | 'whatsapp'
    | 'tiktok'
    | 'youtube'
    | 'twitter'
    | 'all'
  category?: 'promo' | 'educativo' | 'storytelling' | 'autoridade' | 'engajamento'
  aspect_ratio?: string
  dimensions?: string
  layout_data: Record<string, unknown>
  style_settings: Record<string, unknown>
  is_favorite: boolean
  is_shared: boolean
  created: string
  updated: string
}

export type IntegrationNetwork =
  | 'instagram'
  | 'tiktok'
  | 'linkedin'
  | 'youtube'
  | 'facebook'
  | 'twitter'
  | 'threads'
  | 'pinterest'
  | 'whatsapp'
  | 'telegram'
  | 'kwai'
  | 'reddit'
  | 'discord'
  | 'twitch'
  | 'snapchat'
  | 'behance'
  | 'medium'
  | 'vimeo'
  | 'google_business'
  | 'bluesky'
  | 'mastodon'
  | 'tumblr'
  | 'dribbble'
  | 'spotify'
  | 'substack'
  | 'patreon'
  | 'github'

export interface UserIntegrationRecord {
  id: string
  user: string
  network: IntegrationNetwork
  connected: boolean
  connected_at?: string
  display_name?: string
  external_id?: string
  created: string
  updated: string
}
