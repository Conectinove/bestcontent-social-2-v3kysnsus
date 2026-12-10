import { memo } from 'react'
import { Repeat } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { AdminMonthlyPoint } from '@/services/admin-dashboard-metrics'
import { formatPct, monthLabel } from '@/lib/admin-metrics-export'

/**
 * Gráfico de retenção mensal de assinantes (últimos 12 meses) — mesma gramática
 * visual dos gráficos de barras CSS do dashboard (NewUsersChart/RevenueChart).
 * Retenção = % dos assinantes ativos em M que seguem ativos em M+1 (calculada
 * no backend, rota /backend/v1/admin/metrics). Ponto com retention null
 * (mês corrente — o mês seguinte ainda não existe) é omitido sem quebrar.
 */
export const RetentionChart = memo(function RetentionChart({
  series,
  loading,
}: {
  series: AdminMonthlyPoint[]
  loading?: boolean
}) {
  // Só meses com retenção calculada (mês corrente vem null e sai da série).
  const points = (series || []).filter(
    (p) => typeof p?.retention === 'number' && Number.isFinite(p.retention),
  )

  return (
    <Card className="rounded-2xl border-border/70">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-bold flex items-center gap-2">
          <Repeat className="w-4 h-4 text-emerald-600" /> Retenção de assinantes
        </CardTitle>
        <CardDescription className="text-xs">
          % dos assinantes ativos em cada mês que continuaram ativos no mês seguinte (o mês corrente
          ainda não tem valor).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-36 w-full rounded-xl" />
        ) : !points.length ? (
          <p className="text-xs text-muted-foreground py-8 text-center">
            Ainda sem retenção calculada — aparece a partir do mês seguinte ao primeiro pagamento.
          </p>
        ) : (
          <RetentionBars series={points} />
        )}
      </CardContent>
    </Card>
  )
})

function RetentionBars({ series }: { series: AdminMonthlyPoint[] }) {
  return (
    <div
      role="img"
      aria-label="Gráfico de barras da retenção mensal de assinantes, últimos 12 meses, em porcentagem"
      className="flex items-end gap-1.5 h-36 pt-2"
    >
      {series.map((p) => {
        const v = p.retention || 0
        // Escala fixa 0–100% para a altura ser comparável entre meses.
        const h = Math.max(2, Math.round(v))
        const good = v >= 80
        return (
          <div key={p.month} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
            <span className="text-[9px] font-semibold text-muted-foreground tabular-nums">
              {formatPct(v).replace(',0%', '%')}
            </span>
            <div
              className={`w-full max-w-7 rounded-t-md motion-safe:transition-all ${
                good ? 'bg-emerald-500/80' : 'bg-amber-500/80'
              }`}
              style={{ height: `${h}%` }}
            />
            <span className="text-[9px] text-muted-foreground">{monthLabel(p.month)}</span>
          </div>
        )
      })}
    </div>
  )
}
