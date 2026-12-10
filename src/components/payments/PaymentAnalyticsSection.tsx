import { memo, type ReactNode } from 'react'
import {
  BarChart3,
  CheckCircle2,
  CreditCard,
  Gem,
  TrendingUp,
  UserMinus,
  Wallet,
  XCircle,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import type { AdminPaymentAnalytics } from '@/services/payments-plan'

/**
 * Seção "Analytics" do painel admin de pagamentos (/app/admin/pagamentos).
 * Consumo da rota /backend/v1/asaas/admin-analytics (somente admin): receita
 * total e do mês, taxa de aprovação (confirmados vs falhos), contagem de falhas,
 * distribuição por plano e evolução mês a mês (barras CSS, sem lib nova).
 */

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function pct(part: number, total: number): string {
  if (!total) return '—'
  return ((part / total) * 100).toFixed(1).replace('.', ',') + '%'
}

const MONTH_NAMES = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
]

function monthLabel(iso: string): string {
  // "2026-01" -> "jan/26"
  const [, m, y] = iso.split('-')
  if (!m || !y) return iso
  return `${MONTH_NAMES[Number(m) - 1] || m}/${y.slice(2)}`
}

type Props = {
  analytics: AdminPaymentAnalytics | null
  loading: boolean
  maxRevenue: number
  /** Rótulo do período escolhido no filtro de datas (ex.: "2026-01-01 → 2026-02-01"). */
  periodLabel?: string
  children?: ReactNode
}

export const PaymentAnalyticsSection = memo(function PaymentAnalyticsSection({
  analytics,
  loading,
  maxRevenue,
  periodLabel,
  children,
}: Props) {
  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <Skeleton key={n} className="h-24 rounded-2xl" />
        ))}
      </div>
    )
  }
  if (!analytics) return null

  const byStatus = analytics.byStatus || {}
  const confirmed = (byStatus.confirmed || 0) + (byStatus.paid || 0)
  const failed = (byStatus.failed || 0) + (byStatus.overdue || 0)
  const approvalRate = confirmed + failed > 0 ? (confirmed / (confirmed + failed)) * 100 : null
  const monthTotal = (analytics.monthlyRevenue || []).reduce((acc, m) => acc + m.revenue, 0)
  const currentMonth = analytics.current?.revenue || 0

  const planDist: [string, number][] = Object.entries(
    (analytics as unknown as { byPlan?: Record<string, number> }).byPlan || {},
  )

  return (
    <section aria-labelledby="payments-analytics-title" className="space-y-3">
      <h2
        id="payments-analytics-title"
        className="text-sm font-bold uppercase tracking-wide text-muted-foreground flex items-center gap-2"
      >
        <BarChart3 className="w-4 h-4" /> Analytics
        {periodLabel && (
          <Badge variant="outline" className="ml-2 normal-case tracking-normal font-semibold">
            {periodLabel}
          </Badge>
        )}
      </h2>

      {children}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl border-border/70">
          <CardContent className="p-4 flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold tracking-wide text-muted-foreground">
                Receita total
              </p>
              <p className="text-lg font-extrabold tabular-nums leading-tight">
                {formatBRL(monthTotal)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {formatBRL(currentMonth)} neste mês
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70">
          <CardContent className="p-4 flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold tracking-wide text-muted-foreground">
                Taxa de aprovação
              </p>
              <p className="text-lg font-extrabold tabular-nums leading-tight">
                {approvalRate === null ? '—' : approvalRate.toFixed(1).replace('.', ',') + '%'}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {confirmed} confirmado(s) · {failed} falho(s)
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70">
          <CardContent className="p-4 flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center shrink-0">
              <XCircle className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold tracking-wide text-muted-foreground">
                Falhas
              </p>
              <p className="text-lg font-extrabold tabular-nums leading-tight">{failed}</p>
              <p className="text-[11px] text-muted-foreground">
                {pct(failed, confirmed + failed)} dos encerrados
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70">
          <CardContent className="p-4 flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-violet-500/10 text-violet-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold tracking-wide text-muted-foreground">
                Ticket médio
              </p>
              <p className="text-lg font-extrabold tabular-nums leading-tight">
                {formatBRL(analytics.current?.avgTicket || 0)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                mês anterior: {formatBRL(analytics.previous?.avgTicket || 0)}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* MRR, churn e LTV (assinaturas) — rota /asaas/admin-analytics */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl border-border/70">
          <CardContent className="p-4 flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold tracking-wide text-muted-foreground">
                MRR (receita recorrente)
              </p>
              <p className="text-lg font-extrabold tabular-nums leading-tight">
                {formatBRL(analytics.mrr?.total || 0)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {analytics.mrr?.activeSubscriptions || 0} assinatura(s) ativa(s)
                {analytics.mrr?.byPlan && Object.keys(analytics.mrr.byPlan).length > 0
                  ? ' · ' +
                    Object.entries(analytics.mrr.byPlan)
                      .map(([plan, val]) => `${plan}: ${formatBRL(val)}`)
                      .join(' · ')
                  : ''}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70">
          <CardContent className="p-4 flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-orange-500/10 text-orange-600 flex items-center justify-center shrink-0">
              <UserMinus className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold tracking-wide text-muted-foreground">
                Churn de assinaturas
              </p>
              <p className="text-lg font-extrabold tabular-nums leading-tight">
                {analytics.churn
                  ? analytics.churn.churnRate.toFixed(1).replace('.', ',') + '%'
                  : '—'}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {analytics.churn?.cancelledSubscriptions || 0} cancelada(s) ·{' '}
                {analytics.churn?.activeSubscriptions || 0} ativa(s)
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70">
          <CardContent className="p-4 flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
              <Gem className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold tracking-wide text-muted-foreground">
                LTV (receita por cliente)
              </p>
              <p className="text-lg font-extrabold tabular-nums leading-tight">
                {analytics.ltv ? formatBRL(analytics.ltv.value) : '—'}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {formatBRL(analytics.ltv?.totalRevenue || 0)} recebido(s) ·{' '}
                {analytics.ltv?.payingCustomers || 0} cliente(s) pagante(s) no período
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Evolução mês a mês (barras CSS simples, motion-reduce amigável) */}
      <Card className="rounded-2xl border-border/70">
        <CardContent className="p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-3">
            Evolução mês a mês (receita confirmada)
          </p>
          {(analytics.monthlyRevenue || []).length === 0 ? (
            <p className="text-xs text-muted-foreground">Sem pagamentos nos últimos meses.</p>
          ) : (
            <div
              className="flex items-end gap-1.5 sm:gap-2 h-32"
              role="img"
              aria-label={`Receita confirmada mês a mês, últimos ${analytics.months} meses`}
            >
              {(analytics.monthlyRevenue || []).map((m) => {
                const h = Math.max(2, Math.round((m.revenue / maxRevenue) * 100))
                return (
                  <div key={m.month} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                    <span className="text-[9px] font-bold tabular-nums text-muted-foreground truncate w-full text-center">
                      {m.revenue > 0 ? formatBRL(m.revenue).replace('R$ ', '') : ''}
                    </span>
                    <div
                      className={`w-full rounded-t-md ${
                        m.revenue > 0
                          ? 'bg-primary/80 motion-safe:transition-all motion-safe:duration-300'
                          : 'bg-muted'
                      }`}
                      style={{ height: `${h}%` }}
                    />
                    <span className="text-[9px] text-muted-foreground truncate w-full text-center">
                      {monthLabel(m.month)}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Distribuição por plano (quando a rota devolve byPlan) */}
      {planDist.length > 0 && (
        <Card className="rounded-2xl border-border/70">
          <CardContent className="p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-3">
              Receita por plano
            </p>
            <div className="flex flex-wrap gap-2">
              {planDist.map(([plan, amount]) => (
                <Badge
                  key={plan}
                  variant="outline"
                  className="text-[10px] font-bold uppercase px-2 py-1 gap-1"
                >
                  <BarChart3 className="w-3 h-3" /> {plan}: {formatBRL(amount)}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  )
})
