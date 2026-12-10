import { memo } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import type { AdminMonthlyPoint } from '@/services/admin-dashboard-metrics'
import { formatBRL, monthLabel } from '@/lib/admin-metrics-export'

/**
 * Gráfico de receita mensal (barras CSS, últimos 12 meses) do dashboard
 * admin — mesmo padrão visual da seção Analytics de /app/admin/pagamentos
 * (barras div, sem lib nova, motion-reduce amigável).
 */

type Props = {
  series: AdminMonthlyPoint[]
  loading?: boolean
}

function formatBRLShort(value: number): string {
  if (value >= 1000) {
    return 'R$ ' + (value / 1000).toFixed(1).replace('.', ',') + 'k'
  }
  return formatBRL(value).replace('R$ ', '')
}

export const RevenueChart = memo(function RevenueChart({ series, loading }: Props) {
  const data = series || []
  const max = Math.max(1, ...data.map((p) => p.revenue || 0))

  return (
    <Card className="rounded-2xl border-border/70">
      <CardContent className="p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-3">
          Receita confirmada por mês (últimos 12 meses)
        </p>
        {loading ? (
          <div className="h-40 rounded-xl bg-muted/50 animate-pulse" aria-hidden />
        ) : data.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Sem pagamentos confirmados nos últimos meses.
          </p>
        ) : (
          <div
            className="flex items-end gap-1.5 sm:gap-2 h-40"
            role="img"
            aria-label={`Gráfico de barras da receita confirmada por mês, últimos ${data.length} meses`}
          >
            {data.map((p) => {
              const h = Math.max(2, Math.round(((p.revenue || 0) / max) * 100))
              return (
                <div key={p.month} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                  <span className="text-[9px] font-bold tabular-nums text-muted-foreground truncate w-full text-center">
                    {p.revenue > 0 ? formatBRLShort(p.revenue) : ''}
                  </span>
                  <div
                    title={`${monthLabel(p.month)}: ${formatBRL(p.revenue)} (${p.count} pagto(s))`}
                    className={`w-full rounded-t-md ${
                      p.revenue > 0
                        ? 'bg-primary/80 motion-safe:transition-all motion-safe:duration-300'
                        : 'bg-muted'
                    }`}
                    style={{ height: `${h}%` }}
                  />
                  <span className="text-[9px] text-muted-foreground truncate w-full text-center">
                    {monthLabel(p.month)}
                  </span>
                </div>
              )
            })}
          </div>
        )}
        {data.length > 0 && (
          <p className="text-[11px] text-muted-foreground mt-2">
            Total dos 12 meses:{' '}
            <span className="font-bold tabular-nums text-foreground">
              {formatBRL(data.reduce((acc, p) => acc + (p.revenue || 0), 0))}
            </span>
          </p>
        )}
      </CardContent>
    </Card>
  )
})
