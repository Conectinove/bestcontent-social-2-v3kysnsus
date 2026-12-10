import { memo } from 'react'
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

/**
 * Cards de métricas do dashboard admin (/app/admin) — v0.0.403.
 * Grid 2 colunas no mobile, 4 no desktop; número grande + delta/legenda;
 * loading com skeletons e estado vazio amigável (sem dados no banco).
 */

function formatBRL(value: number): string {
  return 'R$ ' + (Number(value) || 0).toFixed(2).replace('.', ',')
}

function formatDelta(current: number, previous: number): { text: string; up: boolean } | null {
  if (!previous && !current) return null
  if (!previous) return { text: 'novo', up: current > 0 }
  const pctVal = ((current - previous) / previous) * 100
  const sign = pctVal >= 0 ? '+' : ''
  return { text: `${sign}${pctVal.toFixed(0)}%`, up: pctVal >= 0 }
}

function DeltaBadge({ current, previous }: { current: number; previous: number }) {
  const d = formatDelta(current, previous)
  if (!d) return <span className="text-[11px] text-muted-foreground">sem base de comparação</span>
  const Icon = d.up ? TrendingUp : TrendingDown
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-bold ${
        d.up ? 'text-emerald-600' : 'text-red-500'
      }`}
    >
      <Icon className="w-3 h-3" /> {d.text} vs período anterior
    </span>
  )
}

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
      label: 'Usuários',
      value: String(metrics.users.total),
      footer: (
        <DeltaBadge current={metrics.users.newInPeriod} previous={metrics.users.prevPeriod} />
      ),
    },
    {
      icon: UserPlus,
      iconClass: 'bg-violet-500/10 text-violet-600',
      label: `Novos usuários (${metrics.users.periodDays}d)`,
      value: String(metrics.users.newInPeriod),
      footer: (
        <span className="text-[11px] text-muted-foreground">
          {metrics.users.payingCustomers} pagante(s) na história
        </span>
      ),
    },
    {
      icon: Wallet,
      iconClass: 'bg-emerald-500/10 text-emerald-600',
      label: 'Receita total paga',
      value: formatBRL(metrics.revenue.total),
      footer: (
        <DeltaBadge current={metrics.revenue.thisMonth} previous={metrics.revenue.prevMonth} />
      ),
    },
    {
      icon: TrendingUp,
      iconClass: 'bg-teal-500/10 text-teal-600',
      label: 'Receita deste mês',
      value: formatBRL(metrics.revenue.thisMonth),
      footer: (
        <span className="text-[11px] text-muted-foreground">
          ticket médio: {formatBRL(metrics.revenue.avgTicket)}
        </span>
      ),
    },
    {
      icon: CreditCard,
      iconClass: 'bg-cyan-500/10 text-cyan-600',
      label: 'MRR (receita recorrente)',
      value: formatBRL(metrics.mrr.total),
      footer: (
        <span className="text-[11px] text-muted-foreground">
          {metrics.subscriptions.active} assinatura(s) ativa(s)
        </span>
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
                <c.icon className="w-4 h-4" />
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
