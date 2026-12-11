/**
 * Filtros do Feed: plataforma (detectada no texto/tags do post) e combinações
 * de filtros salvas como favoritas. Persistência principal no backend
 * (coleção feed_filter_favorites, via services/feed-favorites-sync); o
 * localStorage segue como fallback quando o backend está indisponível.
 */

export type FeedAuthorFilter = string
export type FeedPeriodFilter = 'todos' | 'hoje' | 'semana' | 'mes'
export type FeedSortOption = 'recentes' | 'populares' | 'comentados' | 'antigos'

/** Combinação de filtros avançados + plataforma (o que é salvo como favorito). */
export interface FeedFilterCombo {
  author: FeedAuthorFilter
  period: FeedPeriodFilter
  sort: FeedSortOption
  platform: string
}

export interface FeedFavoriteFilter {
  id: string
  name: string
  combo: FeedFilterCombo
}

export const DEFAULT_FEED_COMBO: FeedFilterCombo = {
  author: 'todos',
  period: 'todos',
  sort: 'recentes',
  platform: 'todas',
}

/** Redes que o feed reconhece. `match` é aplicado ao texto normalizado (minúsculo, sem acento). */
export const FEED_PLATFORMS: Array<{ key: string; label: string; match: RegExp }> = [
  { key: 'instagram', label: 'Instagram', match: /\binstagram\b|\binsta\b/ },
  { key: 'tiktok', label: 'TikTok', match: /\btiktok\b/ },
  { key: 'facebook', label: 'Facebook', match: /\bfacebook\b/ },
  { key: 'linkedin', label: 'LinkedIn', match: /\blinkedin\b/ },
  { key: 'x', label: 'X / Twitter', match: /\btwitter\b|\b(x|x\/twitter)\b/ },
  { key: 'whatsapp', label: 'WhatsApp', match: /\bwhatsapp\b/ },
  { key: 'youtube', label: 'YouTube', match: /\byoutube\b/ },
  { key: 'threads', label: 'Threads', match: /\bthreads\b/ },
  { key: 'pinterest', label: 'Pinterest', match: /\bpinterest\b/ },
]

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/**
 * Redes citadas num post (título, conteúdo e tags). Um post pode citar mais de
 * uma rede; posts sem menção devolvem lista vazia.
 */
export function detectTopicPlatforms(topic: {
  title?: string
  content?: string
  tags?: unknown
}): string[] {
  const tags = Array.isArray(topic.tags) ? topic.tags.map((t) => String(t)).join(' ') : ''
  const haystack = normalizeText([topic.title || '', topic.content || '', tags].join(' '))
  return FEED_PLATFORMS.filter((p) => p.match.test(haystack)).map((p) => p.key)
}

export function platformLabel(key: string): string {
  return FEED_PLATFORMS.find((p) => p.key === key)?.label || key
}

function storageKey(userId: string): string {
  return `feed-filter-favorites:${userId}`
}

function isValidCombo(value: unknown): value is FeedFilterCombo {
  if (!value || typeof value !== 'object') return false
  const c = value as Record<string, unknown>
  return (
    typeof c.author === 'string' &&
    typeof c.platform === 'string' &&
    ['todos', 'hoje', 'semana', 'mes'].includes(String(c.period)) &&
    ['recentes', 'populares', 'comentados', 'antigos'].includes(String(c.sort))
  )
}

/** É uma combinação de filtros válida? (usada pela lib e pelo serviço de sync) */
export function isValidFeedCombo(value: unknown): value is FeedFilterCombo {
  return isValidCombo(value)
}

/** Lê as favoritas do usuário do fallback local; dado corrompido vira lista vazia. */
export function loadFeedFavorites(userId: string): FeedFavoriteFilter[] {
  if (!userId) return []
  try {
    const raw = window.localStorage.getItem(storageKey(userId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (f): f is FeedFavoriteFilter =>
        !!f && typeof f.id === 'string' && typeof f.name === 'string' && isValidCombo(f.combo),
    )
  } catch {
    return []
  }
}

/** Limpa o fallback local do usuário (após migrar com sucesso ao backend). */
export function clearFeedFavorites(userId: string): void {
  if (!userId) return
  try {
    window.localStorage.removeItem(storageKey(userId))
  } catch {
    // armazenamento bloqueado: nada a limpar
  }
}

export function saveFeedFavorites(userId: string, favorites: FeedFavoriteFilter[]): void {
  if (!userId) return
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(favorites))
  } catch {
    // armazenamento cheio ou bloqueado: a favorita vale só nesta sessão
  }
}
