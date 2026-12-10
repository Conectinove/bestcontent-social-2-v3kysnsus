import pb from '@/lib/pocketbase/client'

/**
 * Relatório de churn — consome GET /backend/v1/asaas/admin/churn-report
 * (hook asaas_billing.js, só admin). Filtro opcional ?from&to (YYYY-MM-DD,
 * aplica-se à data de cancelamento).
 */

export interface ChurnItem {
  userId: string
  userName: string
  userEmail: string
  plan: string
  cycle: 'monthly' | 'yearly'
  monthlyAmount: number
  startedAt: string
  cancelledAt: string
  cancelReason: string
}

export interface ChurnReport {
  items: ChurnItem[]
  summary: {
    cancelledCount: number
    lostMrr: number
    byPlan: Record<string, number>
  }
  period: {
    from: string
    to: string
    applied: boolean
  }
}

export async function getChurnReport(from?: string, to?: string): Promise<ChurnReport> {
  const params = new URLSearchParams()
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const qs = params.toString()
  const url = '/api/backend/v1/asaas/admin/churn-report' + (qs ? `?${qs}` : '')
  return pb.send(url, { method: 'GET' })
}

function csvEscape(value: unknown): string {
  const s = String(value ?? '')
  return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

function fmtDate(iso: string): string {
  if (!iso) return ''
  return iso.slice(0, 10).split('-').reverse().join('/')
}

function fmtBRL(value: number): string {
  return (Number(value) || 0).toFixed(2).replace('.', ',')
}

const CYCLE_LABEL: Record<string, string> = {
  monthly: 'Mensal',
  yearly: 'Anual',
}

/** CSV no mesmo padrão do CSV de pagamentos (sep ; + BOM + BRL pt-BR). */
export function churnToCsv(report: ChurnReport): string {
  const header = [
    'usuario',
    'email',
    'plano',
    'ciclo',
    'valor_mensal_equivalente',
    'inicio',
    'cancelado_em',
    'motivo',
  ]
  const lines = report.items.map((i) =>
    [
      csvEscape(i.userName),
      csvEscape(i.userEmail),
      csvEscape(i.plan),
      csvEscape(CYCLE_LABEL[i.cycle] || i.cycle),
      csvEscape(fmtBRL(i.monthlyAmount)),
      csvEscape(fmtDate(i.startedAt)),
      csvEscape(fmtDate(i.cancelledAt)),
      csvEscape(i.cancelReason),
    ].join(';'),
  )
  const summary = [
    '',
    '',
    '',
    '',
    csvEscape(fmtBRL(report.summary.lostMrr)),
    '',
    '',
    csvEscape(`Total cancelados: ${report.summary.cancelledCount}`),
  ].join(';')
  return '\ufeff' + [header.join(';'), ...lines, '', summary].join('\n')
}

export function downloadChurnCsv(report: ChurnReport, fileName?: string): void {
  const suffix = report.period.applied ? `-${report.period.from}_${report.period.to}` : ''
  const blob = new Blob([churnToCsv(report)], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName || `churn${suffix}-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
