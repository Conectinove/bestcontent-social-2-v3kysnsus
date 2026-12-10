import { memo } from 'react'
import { CalendarRange } from 'lucide-react'
import {
  Users,
  UserPlus,
  Wallet,
  CreditCard,
  UserMinus,
  TrendingDown,
  TrendingUp,
  BarChart3,
  RefreshCw,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import type { AdminDashboardMetrics as AdminDashboardMetricsData } from '@/services/admin-dashboard-metrics'
import { DeltaBadge, deltaInfo } from '@/components/admin/DeltaBadge'
import { formatBRL } from '@/lib/admin-metrics-export'

/** "vs. ano anterior": ↑/↓ % ou "estável" contra o mesmo período há 1 ano. */
function formatYearDelta(current: number, lastYear: number): React.ReactNode {
  const icon = <CalendarRange className="w-3 h-3 inline mr-1 align-[-1px]" aria-hidden />
  if (!lastYear) {
    return (
      <>
        {icon}vs. ano anterior: {current > 0 ? 'novo' : '—'}
      </>
    )
  }
  const pct = ((current - lastYear) / lastYear) * 100
  if (Math.abs(pct) < 0.5) {
    return <>{icon}vs. ano anterior: estável</>
  }
  const up = pct > 0
  return (
    <>
      {icon}
      <span className={up ? 'text-emerald-600 font-semibold' : 'text-red-600 font-semibold'}>
        {up ? '↑' : '↓'} {Math.abs(pct).toFixed(0)}%
      </span>{' '}
      vs. ano anterior
    </>
  )
}

/**
 * Cards de métricas do dashboard admin (/app/admin) — v0.0.405.
 * Grid 2 colunas no mobile, 4 no desktop; número grande + badge de variação
 * vs. mês anterior (calendário) nas métricas comparáveis; valores do período
 * escolhido no filtro (from/to), calculados no servidor a partir do banco local.
 */

type Props = {
  metrics: AdminDashboardMetricsData | null
  loading: boolean
  error?: string | null
  onRetry?: () => void
}

export const AdminDashboardMetrics = memo(function AdminDashboardMetrics({
  metrics,
  loading,
  error,
  onRetry,
}: Props) {
  if (loading) {
    return (
      <section aria-label="Métricas do portal" className="space-y-2">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
          <BarChart3 className="w-4 h-4" /> Métricas do portal
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <Skeleton key={n} className="h-28 rounded-2xl" />
          ))}
        </div>
      </section>
    )
  }

  if (error || !metrics) {
    return (
      <section aria-label="Métricas do portal" className="space-y-2">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
          <BarChart3 className="w-4 h-4" /> Métricas do portal
        </h2>
        <Card className="rounded-2xl border-dashed">
          <CardContent className="p-8 text-center space-y-2">
            <BarChart3 className="w-8 h-8 text-muted-foreground/50 mx-auto" />
            <p className="text-sm font-semibold text-foreground">
              {error || 'Não foi possível carregar as métricas.'}
            </p>
            <p className="text-xs text-muted-foreground">
              As métricas são exclusivas de administradores e dependem da conexão com o banco.
            </p>
            {onRetry && (
              <Button
                variant="outline"
                size="sm"
                className="mt-2 rounded-xl text-xs"
                onClick={onRetry}
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Tentar novamente
              </Button>
            )}
          </CardContent>
        </Card>
      </section>
    )
  }

  const hasAnyData =
    metrics.users.total > 0 || metrics.revenue.total > 0 || metrics.subscriptions.active > 0

  if (!hasAnyData) {
    return (
      <section aria-label="Métricas do portal" className="space-y-2">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
          <BarChart3 className="w-4 h-4" /> Métricas do portal
        </h2>
        <Card className="rounded-2xl border-dashed">
          <CardContent className="p-8 text-center">
            <Users className="w-8 h-8 text-muted-foreground/50 mx-auto mb-2" />
            <p className="text-sm font-semibold text-foreground">Ainda sem dados para exibir</p>
            <p className="text-xs text-muted-foreground mt-1">
              Quando houver usuários e pagamentos registrados, os números aparecem aqui.
            </p>
          </CardContent>
        </Card>
      </section>
    )
  }

  const cards = [
    {
      icon: Users,
      iconClass: 'bg-primary/10 text-primary',
      label: 'Usuários (total)',
      value: String(metrics.users.total),
      footer: (
        <DeltaBadge delta={deltaInfo(metrics.users.thisMonth || 0, metrics.users.prevMonth || 0)} />
      ),
    },
    {
      icon: UserPlus,
      iconClass: 'bg-violet-500/10 text-violet-600',
      label: `Novos usuários (${metrics.users.periodDays}d)`,
      value: String(metrics.users.newInPeriod),
      footer: (
        <DeltaBadge
          delta={deltaInfo(metrics.users.newInPeriod || 0, metrics.users.prevPeriod || 0)}
        />
      ),
    },
    {
      icon: Wallet,
      iconClass: 'bg-emerald-500/10 text-emerald-600',
      label: 'Receita do período',
      value: formatBRL(metrics.revenue.period || 0),
      footer: (
        <div className="space-y-0.5">
          <DeltaBadge
            delta={deltaInfo(metrics.revenue.period || 0, metrics.revenue.prevWindow || 0)}
          />
          <span className="block text-[11px] text-muted-foreground">
            {formatYearDelta(metrics.revenue.period || 0, metrics.revenue.lastYearPeriod || 0)}
          </span>
        </div>
      ),
    },
    {
      icon: TrendingUp,
      iconClass: 'bg-teal-500/10 text-teal-600',
      label: 'Ticket médio do período',
      value: formatBRL(metrics.revenue.periodAvgTicket || 0),
      footer: (
        <DeltaBadge
          delta={
            deltaInfo(
              metrics.revenue.periodAvgTicket || 0,
              metrics.revenue.prevWindowAvgTicket || 0,
            ) || undefined
          }
        />
      ),
    },
    {
      icon: CreditCard,
      iconClass: 'bg-cyan-500/10 text-cyan-600',
      label: 'MRR (receita recorrente)',
      value: formatBRL(metrics.mrr.total || 0),
      footer: (
        <div className="space-y-0.5">
          <DeltaBadge delta={deltaInfo(metrics.mrr.total || 0, metrics.mrr.prevProxy || 0)} />
          <span className="block text-[11px] text-muted-foreground">
            {metrics.subscriptions.active} assinatura(s) ativa(s)
          </span>
        </div>
      ),
    },
    {
      icon: UserMinus,
      iconClass: 'bg-orange-500/10 text-orange-600',
      label: 'Churn de assinaturas',
      value: metrics.subscriptions.churnRate.toFixed(1).replace('.', ',') + '%',
      footer: (
        <span className="text-[11px] text-muted-foreground">
          {metrics.subscriptions.cancelled} cancelada(s)
        </span>
      ),
    },
    {
      icon: CreditCard,
      iconClass: 'bg-amber-500/10 text-amber-600',
      label: 'Assinaturas ativas',
      value: String(metrics.subscriptions.active),
      footer: (
        <span className="text-[11px] text-muted-foreground">
          {metrics.payments.pending} pagamento(s) pendente(s)
        </span>
      ),
    },
    {
      icon: TrendingDown,
      iconClass: 'bg-red-500/10 text-red-600',
      label: 'Taxa de falha (pagos)',
      value: metrics.payments.failureRate.toFixed(1).replace('.', ',') + '%',
      footer: (
        <span className="text-[11px] text-muted-foreground">
          {metrics.payments.failed + metrics.payments.overdue} falha(s) / atraso(s)
        </span>
      ),
    },
  ]

  return (
    <section aria-label="Métricas do portal" className="space-y-2">
      <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
        <BarChart3 className="w-4 h-4" /> Métricas do portal
      </h2>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <Card key={c.label} className="rounded-2xl border-border/70">
            <CardContent className="p-4 flex items-start gap-3">
              <span
                className={`w-9 h-9 rounded-xl ${c.iconClass} flex items-center justify-center shrink-0`}
              >
                <c.icon className="w-4 h-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] uppercase font-bold tracking-wide text-muted-foreground">
                  {c.label}
                </p>
                <p className="text-lg font-extrabold tabular-nums leading-tight truncate">
                  {c.value}
                </p>
                <div className="mt-0.5">{c.footer}</div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  )
})
