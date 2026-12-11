/**
 * Métricas de conteúdo do usuário (MidiaViva) — painel "Meu conteúdo".
 *
 * Fonte: coleção `posts` (posts criados no app/studio), SEMPRE filtrada pelo
 * usuário logado (nunca leitura de coleção inteira) e com limit. Campos usados:
 * platform (select: Instagram, TikTok, Facebook, LinkedIn, Twitter/X…),
 * status (draft | scheduled | published | approved | em_revisao), created.
 * Aceita filtro de período (últimos 7/30/90 dias ou tudo) que restringe a
 * janela de created e reencaixa os pontos da evolução temporal.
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

/** Período selecionável dos gráficos: dias ou 'tudo' (sem limite de data). */
export type ContentMetricsPeriod = 7 | 30 | 90 | 'tudo'

export const CONTENT_METRICS_PERIODS: Array<{
  value: ContentMetricsPeriod
  label: string
}> = [
  { value: 7, label: 'Últimos 7 dias' },
  { value: 30, label: 'Últimos 30 dias' },
  { value: 90, label: 'Últimos 90 dias' },
  { value: 'tudo', label: 'Todo o período' },
]

export function isContentMetricsPeriod(v: unknown): v is ContentMetricsPeriod {
  return v === 'tudo' || v === 7 || v === 30 || v === 90
}

/** Redes exibidas no painel (ordem fixa, TikTok é manual). */
export const CONTENT_NETWORKS = ['instagram', 'facebook', 'tiktok', 'linkedin', 'x'] as const

function emptyTotals(): ContentMetricsTotals {
  return { total: 0, published: 0, scheduled: 0, draft: 0 }
}

function emptyBreakdown(): NetworkBreakdownItem[] {
  return CONTENT_NETWORKS.map((n) => ({ network: n, total: 0, published: 0, scheduled: 0 }))
}

function monthLabel(d: Date): string {
  return d.toLocaleDateString('pt-BR', { month: 'short' })
}

function dayLabel(d: Date): string {
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/** Início do dia N dias atrás (0 = hoje). */
function startOfDaysAgo(days: number): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - days)
  return d
}

/** Data inicial da janela no formato que o PocketBase espera (YYYY-MM-DD 00:00:00.000Z). */
function sinceDateStr(period: ContentMetricsPeriod): string {
  const d = startOfDaysAgo(Number(period) - 1)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day} 00:00:00.000Z`
}

/**
 * Buckets da evolução temporal conforme o período: diários para janelas
 * curtas (7/30/90 dias) e mensais para "todo o período" (12 meses).
 */
function emptyEvolutionFor(period: ContentMetricsPeriod): EvolutionPoint[] {
  if (period === 'tudo') {
    const points: EvolutionPoint[] = []
    for (let i = 11; i >= 0; i--) {
      const d = new Date()
      d.setDate(1)
      d.setMonth(d.getMonth() - i)
      points.push({ label: monthLabel(d), posts: 0, published: 0 })
    }
    return points
  }
  const points: EvolutionPoint[] = []
  for (let i = period - 1; i >= 0; i--) {
    points.push({ label: dayLabel(startOfDaysAgo(i)), posts: 0, published: 0 })
  }
  return points
}

function bumpBucket(
  points: EvolutionPoint[],
  dateStr: string,
  field: 'posts' | 'published',
  period: ContentMetricsPeriod,
) {
  if (!dateStr || points.length === 0) return
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return
  if (period === 'tudo') {
    const now = new Date()
    const monthsAgo = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth())
    if (monthsAgo < 0 || monthsAgo > points.length - 1) return
    const idx = points.length - 1 - monthsAgo
    if (idx >= 0 && idx < points.length) points[idx][field] += 1
    return
  }
  const start = startOfDaysAgo(period - 1).getTime()
  const dayMs = 24 * 60 * 60 * 1000
  const dayIndex = Math.floor((startOfSameDay(d).getTime() - start) / dayMs)
  if (dayIndex >= 0 && dayIndex < points.length) points[dayIndex][field] += 1
}

function startOfSameDay(d: Date): Date {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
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
 * inteira) e, quando há período, created >= início da janela. Falha é
 * silenciosa (devolve vazio) — o painel mostra zerado.
 */
async function readUserPosts(
  limit: number,
  period: ContentMetricsPeriod,
): Promise<Record<string, unknown>[]> {
  try {
    const filter =
      period === 'tudo'
        ? pb.filter('user = {:user}', { user: pb.authStore.record?.id })
        : pb.filter('user = {:user} && created >= {:since}', {
            user: pb.authStore.record?.id,
            since: sinceDateStr(period),
          })
    return await pb.collection('posts').getFullList<Record<string, unknown>>({
      filter,
      limit,
      sort: '-created',
    })
  } catch (err) {
    console.warn('[content-metrics] falha ao ler posts', err)
    return []
  }
}

/** Monta as métricas do usuário logado (posts criados no app/studio). */
export async function getContentMetrics(
  limit = 400,
  period: ContentMetricsPeriod = 'tudo',
): Promise<ContentMetrics> {
  const posts = await readUserPosts(limit, period)

  const totals = emptyTotals()
  const breakdown = emptyBreakdown()
  const evolution = emptyEvolutionFor(period)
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
      bumpBucket(evolution, created, 'published', period)
    } else if (status === 'scheduled') {
      totals.scheduled += 1
      item.scheduled += 1
      bumpBucket(evolution, created, 'posts', period)
    } else {
      // draft | approved | em_revisao — criado, ainda não publicado.
      totals.draft += 1
      bumpBucket(evolution, created, 'posts', period)
    }
  }

  return { totals, byNetwork: [...breakdown, ...others], evolution }
}
