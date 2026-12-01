/**
 * Tipos e constantes compartilhadas da página Explorar (/app/explorar).
 * Extraído de Discover.tsx para manter a página enxuta.
 */

export interface SuggestedIdea {
  id: string
  kind: 'date' | 'trending' | 'curated'
  dateLabel?: string
  daysUntilLabel?: string
  title: string
  description: string
  category: string
  author?: string
  format?: 'Story' | 'Reels' | 'Carrossel' | 'Post Feed'
  funnelObjective?: 'Atração' | 'Autoridade' | 'Conversão' | 'Comunidade'
  badge?: string
  coverImage?: string
  targetTheme?: string
  hashtags?: string[]
}

export type OriginFilter = 'all' | 'dates' | 'trending'
export type FormatFilter = 'all' | 'Reels' | 'Story' | 'Carrossel' | 'Post Feed'
export type FunnelFilter = 'all' | 'Atração' | 'Autoridade' | 'Conversão' | 'Comunidade'
export type SortOrder = 'relevance' | 'recent'

export const ORIGIN_FILTERS: { value: OriginFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'dates', label: 'Datas Comerciais' },
  { value: 'trending', label: 'Em alta & Tendências' },
]

export const FORMAT_FILTERS: { value: FormatFilter; label: string }[] = [
  { value: 'all', label: 'Todos os formatos' },
  { value: 'Reels', label: 'Reels (vídeo curto)' },
  { value: 'Story', label: 'Story interativo' },
  { value: 'Carrossel', label: 'Carrossel (slides)' },
  { value: 'Post Feed', label: 'Post Feed' },
]

export const FUNNEL_FILTERS: { value: FunnelFilter; label: string }[] = [
  { value: 'all', label: 'Todos os objetivos' },
  { value: 'Atração', label: '🎯 Atração (alcance / topo)' },
  { value: 'Autoridade', label: '⭐ Autoridade (meio)' },
  { value: 'Conversão', label: '💰 Conversão (fundo)' },
  { value: 'Comunidade', label: '💬 Comunidade (retenção)' },
]

export const SORT_OPTIONS: { value: SortOrder; label: string }[] = [
  { value: 'relevance', label: 'Mais relevantes' },
  { value: 'recent', label: 'Mais recentes' },
]

/**
 * Normaliza texto para comparação sem acentos/pontuação/caixa
 * (mesma regra usada em Meus cursos e semantic-search).
 */
export function normalizeDiscoverText(text: string): string {
  if (!text) return ''
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\w\s#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
