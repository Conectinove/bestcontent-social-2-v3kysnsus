/**
 * Relatório e filtros de período/destino dos compartilhamentos do Studio (/app/studio):
 * - presets de período (7/30/90 dias, mês atual, tudo) no padrão do painel admin
 * - filtro por destino ('all' | 'feed' | 'library') aplicado às métricas e ao CSV
 * - cálculo das métricas de compartilhamento para o período/destino escolhidos
 * - exportação CSV no padrão da casa (ponto-e-vírgula, BOM UTF-8, datas pt-BR)
 * - envio do relatório por e-mail (rota dono-only POST /backend/v1/studio/share-report-email)
 *
 * Semântica do período:
 * - compartilhamentos concluídos (feed/biblioteca) entram pela data do evento —
 *   proxy: `updated` do registro da criação (o compartilhamento marca campos nela),
 *   com fallback para `created`;
 * - agendamentos pendentes e recorrentes ativos são estado ATUAL e são sempre
 *   contados (não faz sentido excluí-los por data passada) — mas o CSV lista a
 *   data de cada linha, respeitando o filtro.
 */
import type { StudioCreationRecord } from './ai-studio'
import type { StudioUsageMetrics } from './studio-metrics'
import pb from '@/lib/pocketbase/client'

export type StudioSharesRangeId = 'all' | '7d' | '30d' | '90d' | 'month'

/** Destino do compartilhamento: todos, só feed ou só biblioteca. */
export type StudioSharesTargetId = 'all' | 'feed' | 'library'

export const STUDIO_SHARES_RANGES: { id: StudioSharesRangeId; label: string }[] = [
  { id: '7d', label: 'Últimos 7 dias' },
  { id: '30d', label: 'Últimos 30 dias' },
  { id: '90d', label: 'Últimos 90 dias' },
  { id: 'month', label: 'Mês atual' },
  { id: 'all', label: 'Todo o período' },
]

export const STUDIO_SHARES_TARGETS: { id: StudioSharesTargetId; label: string }[] = [
  { id: 'all', label: 'Todos os destinos' },
  { id: 'feed', label: 'Só feed' },
  { id: 'library', label: 'Só biblioteca' },
]

export interface StudioSharesRange {
  from: Date | null
  to: Date | null
}

export function resolveStudioSharesRange(id: StudioSharesRangeId): StudioSharesRange | null {
  if (id === 'all') return null
  const now = new Date()
  if (id === 'month') {
    return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now }
  }
  const days = id === '7d' ? 7 : id === '30d' ? 30 : 90
  return { from: new Date(now.getTime() - days * 86400000), to: now }
}

/** Label curto do período (usado no nome do arquivo e no badge do painel). */
export function studioSharesRangeLabel(id: StudioSharesRangeId): string {
  const found = STUDIO_SHARES_RANGES.find((r) => r.id === id)
  return found ? found.label : 'Todo o período'
}

/** Label do destino (usado no badge do painel, no assunto do e-mail e no nome do arquivo). */
export function studioSharesTargetLabel(id: StudioSharesTargetId): string {
  const found = STUDIO_SHARES_TARGETS.find((t) => t.id === id)
  return found ? found.label : 'Todos os destinos'
}

/** O item atende ao filtro de destino? (feed / biblioteca / ambos) */
export function matchesSharesTarget(
  item: StudioCreationRecord,
  targetId: StudioSharesTargetId,
): boolean {
  if (targetId === 'all') return true
  const hasFeed = Boolean(item.shared_to_feed || item.feed_topic_id)
  const hasLibrary = Boolean(item.shared_to_library)
  if (targetId === 'feed') return hasFeed
  return hasLibrary
}

/**
 * Data associada ao compartilhamento de uma criação:
 * agendamento futuro usa a data marcada; caso concluído usa `updated`
 * (momento em que os campos de compartilhamento foram gravados).
 */
export function studioShareTimestamp(item: StudioCreationRecord): Date {
  if (item.share_status === 'scheduled' && item.scheduled_share_at) {
    const d = new Date(item.scheduled_share_at)
    if (!isNaN(d.getTime())) return d
  }
  const updated = (item as { updated?: string }).updated
  if (updated) {
    const d = new Date(updated)
    if (!isNaN(d.getTime())) return d
  }
  const created = item.created ? new Date(item.created) : new Date()
  return isNaN(created.getTime()) ? new Date() : created
}

/**
 * Métricas de compartilhamento para o período + destino. Com 'all'/'all'
 * devolve exatamente os mesmos números de calculateStudioUsageMetrics(...).shares.
 */
export function calculateSharesMetrics(
  creations: StudioCreationRecord[],
  rangeId: StudioSharesRangeId,
  targetId: StudioSharesTargetId = 'all',
): StudioUsageMetrics['shares'] {
  const range = resolveStudioSharesRange(rangeId)
  const from = range?.from?.getTime() ?? null
  const to = range?.to?.getTime() ?? null

  let totalShared = 0
  let toFeed = 0
  let toLibrary = 0
  let scheduledPending = 0
  let recurringActive = 0

  creations.forEach((item) => {
    const hasFeed = Boolean(item.shared_to_feed || item.feed_topic_id)
    const hasLibrary = Boolean(item.shared_to_library)
    const targetOk = matchesSharesTarget(item, targetId)

    if (item.share_status === 'scheduled' && item.scheduled_share_at && targetOk) {
      scheduledPending++
      if (item.share_recurrence === 'weekly' || item.share_recurrence === 'monthly') {
        recurringActive++
      }
    }

    const t = studioShareTimestamp(item).getTime()
    const inRange = (from === null || t >= from) && (to === null || t <= to)
    if ((hasFeed || hasLibrary) && targetOk && inRange) {
      totalShared++
      if (hasFeed) toFeed++
      if (hasLibrary) toLibrary++
    }
  })

  return { totalShared, toFeed, toLibrary, scheduledPending, recurringActive }
}

// ------------------------------------------------------------------ CSV

function csvCell(value: string): string {
  const v = value.replace(/"/g, '""')
  return '"' + v + '"'
}

function formatDateBr(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => (n < 10 ? '0' + n : String(n))
  return (
    pad(d.getDate()) +
    '/' +
    pad(d.getMonth() + 1) +
    '/' +
    d.getFullYear() +
    ' ' +
    pad(d.getHours()) +
    ':' +
    pad(d.getMinutes())
  )
}

function shareStatusLabel(item: StudioCreationRecord): string {
  if (item.share_status === 'scheduled') return 'Agendado'
  if (item.share_status === 'failed') return 'Falhou'
  if (item.shared_to_feed || item.shared_to_library || item.feed_topic_id) return 'Compartilhado'
  return '—'
}

function shareRecurrenceLabel(item: StudioCreationRecord): string {
  if (item.share_recurrence === 'weekly') return 'Semanal'
  if (item.share_recurrence === 'monthly') return 'Mensal'
  return '—'
}

export interface SharesCsvRow {
  creation: StudioCreationRecord
}

/** Linhas do CSV: somente criações com algum compartilhamento/agendamento, no período e destino. */
export function buildSharesCsvRows(
  creations: StudioCreationRecord[],
  rangeId: StudioSharesRangeId,
  targetId: StudioSharesTargetId = 'all',
): StudioCreationRecord[] {
  const range = resolveStudioSharesRange(rangeId)
  const from = range?.from?.getTime() ?? null
  const to = range?.to?.getTime() ?? null

  return creations
    .filter((item) => {
      const hasAny =
        Boolean(item.shared_to_feed || item.feed_topic_id || item.shared_to_library) ||
        item.share_status === 'scheduled' ||
        item.share_status === 'failed'
      if (!hasAny) return false
      if (!matchesSharesTarget(item, targetId)) return false
      const t = studioShareTimestamp(item).getTime()
      return (from === null || t >= from) && (to === null || t <= to)
    })
    .sort((a, b) => studioShareTimestamp(b).getTime() - studioShareTimestamp(a).getTime())
}

export function buildSharesCsv(rows: StudioCreationRecord[]): string {
  const header =
    [
      'Título',
      'Tipo',
      'Status',
      'Feed',
      'Biblioteca',
      'Data do compartilhamento',
      'Agendado para',
      'Recorrência',
      'Criado em',
      'ID',
    ].join(';') + '\n'

  const body = rows
    .map((item) => {
      const hasFeed = Boolean(item.shared_to_feed || item.feed_topic_id)
      const hasLibrary = Boolean(item.shared_to_library)
      return (
        [
          item.title || 'Criação do Studio',
          item.type || '',
          shareStatusLabel(item),
          hasFeed ? 'Sim' : 'Não',
          hasLibrary ? 'Sim' : 'Não',
          hasFeed || hasLibrary
            ? formatDateBr((item as { updated?: string }).updated || item.created || '')
            : '',
          item.share_status === 'scheduled' && item.scheduled_share_at
            ? formatDateBr(item.scheduled_share_at)
            : '',
          shareRecurrenceLabel(item),
          formatDateBr(item.created || ''),
          item.id,
        ]
          .map(csvCell)
          .join(';') + '\n'
      )
    })
    .join('')

  return '\uFEFF' + header + body
}

/** Dispara o download do CSV no navegador (padrão: BOM + ponto-e-vírgula). */
export function downloadSharesCsv(
  creations: StudioCreationRecord[],
  rangeId: StudioSharesRangeId,
  targetId: StudioSharesTargetId = 'all',
): number {
  const rows = buildSharesCsvRows(creations, rangeId, targetId)
  const csv = buildSharesCsv(rows)
  const suffix = rangeId === 'all' ? 'todo-periodo' : rangeId
  const targetSuffix = targetId === 'all' ? '' : '-' + targetId
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'compartilhamentos-studio-' + suffix + targetSuffix + '.csv'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  return rows.length
}

// ------------------------------------------------- Envio por e-mail (rota)

export interface ShareReportEmailResult {
  sent: boolean
  recipient?: string
  rows?: number
  error?: string | null
}

/**
 * Envia o relatório de compartilhamentos por e-mail para o próprio usuário
 * (dono), respeitando período + destino ativos. A composição do CSV é
 * idêntica à do download (server-side, hooks/studio_share_report_email.js).
 */
export async function sendSharesReportEmail(
  rangeId: StudioSharesRangeId,
  targetId: StudioSharesTargetId = 'all',
): Promise<ShareReportEmailResult> {
  try {
    const res = await pb.send<ShareReportEmailResult>('/backend/v1/studio/share-report-email', {
      method: 'POST',
      body: JSON.stringify({ range: rangeId, target: targetId }),
      headers: { 'Content-Type': 'application/json' },
    })
    return {
      sent: Boolean(res?.sent),
      recipient: res?.recipient,
      rows: res?.rows,
      error: res?.error ?? null,
    }
  } catch (err: unknown) {
    const msg =
      err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : 'Falha ao enviar o relatório por e-mail.'
    return { sent: false, error: msg }
  }
}
