import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, CreditCard, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { getSubscription, type BillingSubscription } from '@/services/payments'

/**
 * Card de status da assinatura exibida na página Meu Perfil (/app/meu-perfil).
 * Lê os dados reais de cobrança (hook asaas_billing.js -> rota /asaas/subscription,
 * coleção payments + plano/ciclo salvos no registro users) — plano, situação e renovação.
 */

const PLAN_LABELS: Record<string, string> = {
  free: 'Grátis',
  starter: 'Starter',
  pro: 'Pro',
  business: 'Business',
  pro_plan: 'Pro Plan',
}

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatDate(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
}

export default function SubscriptionStatusCard() {
  const [sub, setSub] = useState<BillingSubscription | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    getSubscription()
      .then((data) => {
        if (alive) setSub(data)
      })
      .catch(() => {
        if (alive) setSub(null)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  if (loading) {
    return <Skeleton className="h-28 w-full rounded-2xl" aria-hidden="true" />
  }

  if (!sub) return null

  const planLabel = PLAN_LABELS[sub.plan?.toLowerCase()] || sub.planTitle || sub.plan || 'Grátis'
  const statusBadge = sub.isActive ? (
    <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[10px] font-bold uppercase">
      Ativa
    </Badge>
  ) : sub.status === 'free' ? (
    <Badge variant="outline" className="text-[10px] font-bold uppercase">
      Plano grátis
    </Badge>
  ) : (
    <Badge variant="destructive" className="text-[10px] font-bold uppercase">
      Inativa
    </Badge>
  )

  return (
    <Card className="rounded-2xl p-5 border-primary/20 bg-gradient-to-br from-primary/5 to-transparent">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold">Assinatura</h2>
              {statusBadge}
            </div>
            <p className="text-sm font-extrabold mt-0.5 truncate">
              {planLabel}
              {sub.isActive && sub.lastAmount > 0 && (
                <span className="text-muted-foreground font-semibold text-xs">
                  {' '}
                  · {formatBRL(sub.lastAmount)}/{sub.planCycle === 'annual' ? 'ano' : 'mês'}
                </span>
              )}
            </p>
            {sub.isActive && sub.renewsAt ? (
              <>
                <div className="mt-2.5 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 inline-flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-primary shrink-0" />
                  <div>
                    <p className="text-[10px] uppercase font-bold tracking-wide text-muted-foreground leading-none">
                      Próxima renovação
                    </p>
                    <p className="text-xs font-extrabold leading-tight mt-0.5">
                      {formatDate(sub.renewsAt)}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1.5">
                  A assinatura renova automaticamente nessa data.
                </p>
              </>
            ) : sub.lastPaidAt ? (
              <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5" />
                Último pagamento: {formatDate(sub.lastPaidAt)}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground mt-1">
                Você ainda não tem uma assinatura paga.
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline" className="rounded-xl text-xs gap-1.5">
            <Link to="/app/pagamentos">
              <CreditCard className="w-3.5 h-3.5" /> Pagamentos
            </Link>
          </Button>
          {!sub.isActive && (
            <Button asChild size="sm" className="rounded-xl text-xs gap-1.5">
              <Link to="/app/assinatura">
                <Sparkles className="w-3.5 h-3.5" /> Assinar
              </Link>
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
