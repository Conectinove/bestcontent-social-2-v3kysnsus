import { memo } from 'react'
import { Users } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { AdminMonthlyPoint } from '@/services/admin-dashboard-metrics'
import { monthLabel } from '@/lib/admin-metrics-export'

/**
 * Gráfico de novos usuários por mês (últimos 12 meses) — mesmo visual/padrão
 * do gráfico de receita (barras simples CSS, sem dependência extra).
 */
export const NewUsersChart = memo(function NewUsersChart({
  series,
  loading,
}: {
  series: AdminMonthlyPoint[]
  loading?: boolean
}) {
  return (
    <Card className="rounded-2xl border-border/70">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-bold flex items-center gap-2">
          <Users className="w-4 h-4 text-violet-600" /> Novos usuários por mês
        </CardTitle>
        <CardDescription className="text-xs">
          Cadastros confirmados nos últimos 12 meses (independe do filtro de período).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-36 w-full rounded-xl" />
        ) : !series?.length ? (
          <p className="text-xs text-muted-foreground py-8 text-center">
            Sem dados de cadastro ainda.
          </p>
        ) : (
          <UsersBars series={series} />
        )}
      </CardContent>
    </Card>
  )
})

function UsersBars({ series }: { series: AdminMonthlyPoint[] }) {
  const max = Math.max(1, ...series.map((p) => p.users || 0))
  return (
    <div
      role="img"
      aria-label="Gráfico de barras de novos usuários por mês, últimos 12 meses"
      className="flex items-end gap-1.5 h-36 pt-2"
    >
      {series.map((p) => {
        const h = Math.max(2, Math.round(((p.users || 0) / max) * 100))
        return (
          <div key={p.month} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
            <span className="text-[9px] font-semibold text-muted-foreground tabular-nums">
              {p.users || ''}
            </span>
            <div
              className="w-full max-w-7 rounded-t-md bg-violet-500/80 motion-safe:transition-all"
              style={{ height: `${h}%` }}
            />
            <span className="text-[9px] text-muted-foreground">{monthLabel(p.month)}</span>
          </div>
        )
      })}
    </div>
  )
}
