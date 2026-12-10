/**
 * Métricas de conteúdo do usuário (MidiaViva) — painel "Meu conteúdo".
 *
 * Fonte: coleção `posts` (posts criados no app/studio), SEMPRE filtrada pelo
 * usuário logado (nunca leitura de coleção inteira) e com limit. Campos usados:
 * platform (select: Instagram, TikTok, Facebook, LinkedIn, Twitter/X…),
 * status (draft | scheduled | published | approved | em_revisao), created.
 */
import pb from '@/lib/pocketbase/client'

export interface ContentMetricsTotals {
  total: number
  published: number
  scheduled: number
  draft: number
}

export interface NetworkBreakdownItem {
  network: string
  total: number
  published: number
  scheduled: number
}

export interface EvolutionPoint {
  label: string
  posts: number
  published: number
}

export interface ContentMetrics {
  totals: ContentMetricsTotals
  byNetwork: NetworkBreakdownItem[]
  evolution: EvolutionPoint[]
}

/** Redes exibidas no painel (ordem fixa, TikTok é manual). */
export const CONTENT_NETWORKS = ['instagram', 'facebook', 'tiktok', 'linkedin', 'x'] as const

function emptyTotals(): ContentMetricsTotals {
  return { total: 0, published: 0, scheduled: 0, draft: 0 }
}

function emptyBreakdown(): NetworkBreakdownItem[] {
  return CONTENT_NETWORKS.map((n) => ({ network: n, total: 0, published: 0, scheduled: 0 }))
}

function emptyEvolution(): EvolutionPoint[] {
  const points: EvolutionPoint[] = []
  for (let i = 5; i >= 0; i--) {
    const d = new Date()
    d.setDate(1)
    d.setMonth(d.getMonth() - i)
    points.push({
      label: d.toLocaleDateString('pt-BR', { month: 'short' }),
      posts: 0,
      published: 0,
    })
  }
  return points
}

function bumpMonth(points: EvolutionPoint[], dateStr: string, field: 'posts' | 'published') {
  if (!dateStr) return
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return
  const now = new Date()
  const monthsAgo = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth())
  if (monthsAgo < 0 || monthsAgo > 5) return
  const idx = points.length - 1 - monthsAgo
  if (idx >= 0 && idx < points.length) points[idx][field] += 1
}

/** Normaliza o valor do select platform para a chave do painel. */
export function networkKeyOf(platform: string): string {
  const v = String(platform || '')
    .trim()
    .toLowerCase()
  if (v === 'twitter/x' || v === 'twitter') return 'x'
  if (v === 'google business') return 'google'
  if (
    v === 'kwai' ||
    v === 'telegram' ||
    v === 'threads' ||
    v === 'pinterest' ||
    v === 'youtube' ||
    v === 'whatsapp' ||
    v === 'google'
  )
    return v
  return v
}

/**
 * Lê até `limit` registros de posts com filtro user = {:user} (nunca a coleção
 * inteira). Falha é silenciosa (devolve vazio) — o painel mostra zerado.
 */
async function readUserPosts(limit: number): Promise<Record<string, unknown>[]> {
  try {
    return await pb.collection('posts').getFullList<Record<string, unknown>>({
      filter: pb.filter('user = {:user}', { user: pb.authStore.record?.id }),
      limit,
      sort: '-created',
    })
  } catch (err) {
    console.warn('[content-metrics] falha ao ler posts', err)
    return []
  }
}

/** Monta as métricas do usuário logado (posts criados no app/studio). */
export async function getContentMetrics(limit = 400): Promise<ContentMetrics> {
  const posts = await readUserPosts(limit)

  const totals = emptyTotals()
  const breakdown = emptyBreakdown()
  const evolution = emptyEvolution()
  const byKey = new Map<string, NetworkBreakdownItem>()
  for (const b of breakdown) byKey.set(b.network, b)
  const others: NetworkBreakdownItem[] = []

  for (let i = 0; i < posts.length; i++) {
    const p = posts[i]
    const network = networkKeyOf(String(p['platform'] || ''))
    const status = String(p['status'] || '').toLowerCase()
    const created = String(p['created'] || '')

    totals.total += 1
    let item = byKey.get(network)
    if (!item) {
      item = { network, total: 0, published: 0, scheduled: 0 }
      others.push(item)
    }
    item.total += 1

    if (status === 'published') {
      totals.published += 1
      item.published += 1
      bumpMonth(evolution, created, 'published')
    } else if (status === 'scheduled') {
      totals.scheduled += 1
      item.scheduled += 1
      bumpMonth(evolution, created, 'posts')
    } else {
      // draft | approved | em_revisao — criado, ainda não publicado.
      totals.draft += 1
      bumpMonth(evolution, created, 'posts')
    }
  }

  return { totals, byNetwork: [...breakdown, ...others], evolution }
}
