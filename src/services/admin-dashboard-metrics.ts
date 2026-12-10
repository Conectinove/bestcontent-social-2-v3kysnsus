import pb from '@/lib/pocketbase/client'

/**
 * Métricas do dashboard admin — consome GET /backend/v1/admin/metrics
 * (hook admin_dashboard_metrics.js, só admin, banco local — funciona sem
 * ASAAS_API_KEY). Período: ?days=N OU ?from=YYYY-MM-DD&to=YYYY-MM-DD.
 * A rota devolve também a série mensal (12 meses) e o comparativo
 * "vs. mês anterior de calendário" das métricas comparáveis.
 */

export interface AdminMonthlyPoint {
  month: string // YYYY-MM
  revenue: number
  count: number
  users: number
  /** Retenção de assinantes (0–100) do mês; null no mês corrente (ainda sem mês seguinte). */
  retention?: number | null
}

export interface AdminDashboardMetrics {
  users: {
    total: number
    newInPeriod: number
    prevPeriod: number
    periodDays: number
    payingCustomers: number
    thisMonth: number
    prevMonth: number
  }
  revenue: {
    total: number
    thisMonth: number
    prevMonth: number
    avgTicket: number
    period: number
    prevWindow: number
    thisMonthCount: number
    prevMonthCount: number
    periodPaidCount: number
    periodAvgTicket: number
    prevWindowAvgTicket: number
    lastYearPeriod: number
    lastYearPaidCount: number
    lastYearAvgTicket: number
  }
  payments: {
    paid: number
    pending: number
    overdue: number
    failed: number
    cancelled: number
    refunded: number
    failureRate: number
  }
  mrr: {
    total: number
    byPlan: Record<string, number>
    prevProxy: number
  }
  monthly: AdminMonthlyPoint[]
  monthlyUsers: AdminMonthlyPoint[]
  revenueByProduct: { type: string; label: string; revenue: number; count: number }[]
  cancelReasons: { reason: string; count: number }[]
  subscriptions: {
    active: number
    cancelled: number
    churnRate: number
    cancelledWithoutReason?: number
  }
  period: {
    from: string
    to: string
    explicit: boolean
  }
}

export type PeriodPreset = '7d' | '30d' | '90d' | 'thisMonth' | 'lastMonth' | 'custom'

export interface PeriodRange {
  from: string
  to: string
}

/** Intervalo [from, to] (YYYY-MM-DD inclusivos) de cada preset. */
export function resolvePresetRange(preset: Exclude<PeriodPreset, 'custom'>): PeriodRange {
  const now = new Date()
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  if (preset === 'thisMonth') {
    return {
      from: iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))),
      to: iso(now),
    }
  }
  if (preset === 'lastMonth') {
    const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0))
    return { from: iso(first), to: iso(last) }
  }
  const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90
  const from = new Date(Date.now() - (days - 1) * 86400000)
  return { from: iso(from), to: iso(now) }
}

export async function getAdminDashboardMetrics(
  from?: string,
  to?: string,
): Promise<AdminDashboardMetrics> {
  const params = new URLSearchParams()
  if (from && to) {
    params.set('from', from)
    params.set('to', to)
  }
  const qs = params.toString()
  const url = '/backend/v1/admin/metrics' + (qs ? `?${qs}` : '')
  return pb.send(url, { method: 'GET' })
}
