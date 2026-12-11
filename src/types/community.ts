export interface CommunityCategory {
  id: string
  name: string
  slug: string
  color?: string
  created: string
  updated: string
}

export interface CommunityUser {
  id: string
  name: string
  avatar?: string
  email?: string
}

export interface CommunityTopic {
  id: string
  user: string
  category: string
  title: string
  content: string
  tags?: string[]
  views_count: number
  likes_count: number
  is_pinned: boolean
  is_active?: boolean
  image_url?: string
  scheduled_at?: string
  news_notified?: boolean
  /** Rede escolhida no formulário de publicação (migration 0282). */
  network?: string
  created: string
  updated: string
  expand?: {
    user?: CommunityUser
    category?: CommunityCategory
  }
  replies_count?: number
}

export interface CommunityReply {
  id: string
  user: string
  topic: string
  content: string
  image_url?: string
  /** Agendamento: comentário só aparece na notícia a partir daí (ou vazio). */
  scheduled_at?: string
  /** Resposta a outro comentário (thread): vazio = comentário raiz. */
  parent_reply?: string
  /** Caminho de parents ('idPai.' ou 'idAvô.idPai.') — vazio na raiz. */
  reply_path?: string
  /** Curtidas do comentário (community_reply_likes). */
  likes_count?: number
  created: string
  updated: string
  expand?: {
    user?: CommunityUser
  }
}

export interface CommunityMetrics {
  totals: {
    topics: number
    published: number
    scheduled: number
    inactive: number
    likes: number
    replies: number
    scheduled_replies: number
    views: number
  }
  per_topic: Array<{
    id: string
    title: string
    is_active: boolean
    scheduled_at: string
    views_count: number
    likes_count: number
    replies_count: number
  }>
}

export interface TopContributor {
  rank: number
  id: string
  name: string
  avatar: string
  badgeTitle: string
  xp: number
  roleBadge?: 'ADMIN' | 'PRO' | 'MAX' | 'BASIC'
}
