import { memo } from 'react'
import { Layers } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatBRL, monthLabel } from '@/lib/admin-metrics-export'

/**
 * "Receita por produto/plano" — lista de barras com a receita do período
 * por origem: planos de assinatura, cursos e pacotes de créditos.
 */

export type RevenueBreakdown = {
  type: 'plan' | 'course' | 'package' | 'other'
  label: string
  revenue: number
  count: number
}

const TYPE_LABEL: Record<RevenueBreakdown['type'], string> = {
  plan: 'Plano',
  course: 'Curso',
  package: 'Pacote',
  other: 'Outros',
}

const TYPE_BADGE: Record<RevenueBreakdown['type'], string> = {
  plan: 'bg-indigo-500/10 text-indigo-600',
  course: 'bg-cyan-500/10 text-cyan-600',
  package: 'bg-amber-500/10 text-amber-600',
  other: 'bg-muted text-muted-foreground',
}

export const RevenueByProduct = memo(function RevenueByProduct({
  items,
  loading,
  period,
}: {
  items: RevenueBreakdown[]
  loading?: boolean
  period?: { from: string; to: string } | null
}) {
  const total = items.reduce((acc, it) => acc + (it.revenue || 0), 0)
  const max = Math.max(1, ...items.map((it) => it.revenue || 0))

  return (
    <Card className="rounded-2xl border-border/70">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-bold flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-600" /> Receita por produto/plano
        </CardTitle>
        <CardDescription className="text-xs">
          {period
            ? `Receita confirmada entre ${period.from.split('-').reverse().join('/')} e ${period.to.split('-').reverse().join('/')}, por origem.`
            : 'Receita confirmada do período, por origem.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-8 w-full rounded-lg" />
            ))}
          </div>
        ) : !items.length ? (
          <p className="text-xs text-muted-foreground py-6 text-center">
            Nenhuma receita confirmada neste período.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {items.map((it) => (
              <li key={`${it.type}:${it.label}`}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${TYPE_BADGE[it.type]}`}
                    >
                      {TYPE_LABEL[it.type]}
                    </span>
                    <span className="font-semibold truncate">{it.label}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <span className="font-bold">{formatBRL(it.revenue)}</span>
                    <span className="text-muted-foreground ml-1.5">
                      {it.count} · {total > 0 ? Math.round((it.revenue / total) * 100) : 0}%
                    </span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-muted mt-1 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-500/80 motion-safe:transition-all"
                    style={{ width: `${Math.max(2, Math.round((it.revenue / max) * 100))}%` }}
                  />
                </div>
              </li>
            ))}
            <li className="flex justify-between text-xs pt-1 border-t">
              <span className="font-bold">Total</span>
              <span className="font-bold tabular-nums">{formatBRL(total)}</span>
            </li>
          </ul>
        )}
      </CardContent>
    </Card>
  )
})

/** Rótulo curto para o CSV/exportação. */
export function breakdownToCsvRows(items: RevenueBreakdown[]): string[][] {
  return items.map((it) => [TYPE_LABEL[it.type], it.label, formatBRL(it.revenue), String(it.count)])
}

export function breakdownMonthLabel(iso: string): string {
  return monthLabel(iso)
}
