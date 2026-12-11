import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeftRight,
  CalendarClock,
  CreditCard,
  FileText,
  Loader2,
  Receipt,
  Sparkles,
  XCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  cancelMySubscription,
  getSubscription,
  type BillingSubscription,
} from '@/services/payments'
import {
  CYCLE_LABELS,
  PLAN_LABELS as PLAN_SERVICE_LABELS,
  PLAN_PRICES,
  PLAN_RANK,
  formatBRL,
  updateSubscriptionPlan,
  type PlanCycle,
  type PlanKey,
} from '@/services/payments-plan'

/**
 * Card de status da assinatura exibida na página Meu Perfil (/app/meu-perfil).
 * Lê os dados reais de cobrança (hook asaas_billing.js -> rota /asaas/subscription,
 * coleção payments + plano/ciclo salvos no registro users) — plano, situação e renovação.
 */

const LOCAL_PLAN_LABELS: Record<string, string> = {
  free: 'Grátis',
  starter: 'Starter',
  pro: 'Pro',
  max: 'Max',
  business: 'Business',
  pro_plan: 'Pro Plan',
}

// Motivos do diálogo de cancelamento — gravado em
// users.subscription_cancel_reason pelo hook asaas_billing.js (POST
// /backend/v1/asaas/cancel-subscription, body { reason }) e agregado no
// dashboard admin ("Motivos de cancelamento").
const CANCEL_REASONS: Record<string, string> = {
  preco: 'Preço alto',
  faltaRecursos: 'Faltam recursos',
  naoUso: 'Não uso o suficiente',
  problemaTecnico: 'Problema técnico',
  outro: 'Outro',
}
const CANCEL_REASON_KEY_OUTRO = 'outro'

function formatDate(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
}

export default function SubscriptionStatusCard() {
  const [sub, setSub] = useState<BillingSubscription | null>(null)
  const [loading, setLoading] = useState(true)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelReasonOther, setCancelReasonOther] = useState('')
  const [planChangeOpen, setPlanChangeOpen] = useState(false)
  const [selectedPlan, setSelectedPlan] = useState<PlanKey>('max')
  const [selectedCycle, setSelectedCycle] = useState<PlanCycle>('monthly')
  const [changingPlan, setChangingPlan] = useState(false)
  // Downgrade: confirmação específica antes de aplicar (perda de recursos do plano atual)
  const [downgradeOpen, setDowngradeOpen] = useState(false)
  const { toast } = useToast()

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

  const isDowngrade = (target: PlanKey, current: PlanKey | null): boolean =>
    Boolean(current) && PLAN_RANK[target] < PLAN_RANK[current as PlanKey]

  // Mudança de plano via Asaas; só atualiza o card se a API confirmar.
  const handlePlanChange = async () => {
    setChangingPlan(true)
    try {
      const updated = await updateSubscriptionPlan(selectedPlan, selectedCycle)
      setSub(updated)
      setPlanChangeOpen(false)
      setDowngradeOpen(false)
      toast({
        title: 'Plano atualizado!',
        description:
          'Sua assinatura agora é ' +
          PLAN_SERVICE_LABELS[selectedPlan] +
          ' (' +
          CYCLE_LABELS[selectedCycle].toLowerCase() +
          ') e foi atualizada na Asaas.',
      })
    } catch (err: any) {
      toast({
        title: 'Não foi possível mudar o plano',
        description: err?.response?.error || err?.message || 'Erro inesperado. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setChangingPlan(false)
    }
  }

  // Cancela a assinatura via Asaas; só atualiza o card se a API confirmar.
  const handleCancel = async () => {
    setCancelling(true)
    try {
      const reason =
        cancelReason === 'outro' ? cancelReasonOther.trim() : CANCEL_REASONS[cancelReason] || ''
      const updated = await cancelMySubscription(reason || undefined)
      setSub(updated)
      setConfirmOpen(false)
      setCancelReason('')
      setCancelReasonOther('')
      toast({
        title: 'Assinatura cancelada',
        description: 'A renovação automática foi desativada na Asaas.',
      })
    } catch (err: any) {
      toast({
        title: 'Não foi possível cancelar',
        description: err?.response?.error || err?.message || 'Erro inesperado. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setCancelling(false)
    }
  }

  if (loading) {
    return <Skeleton className="h-28 w-full rounded-2xl" aria-hidden="true" />
  }

  if (!sub) return null

  const planLabel =
    LOCAL_PLAN_LABELS[sub.plan?.toLowerCase()] || sub.planTitle || sub.plan || 'Grátis'
  const currentPlanKey = (['pro', 'max'] as PlanKey[]).includes(sub.plan?.toLowerCase() as PlanKey)
    ? (sub.plan.toLowerCase() as PlanKey)
    : null
  const currentCycle: PlanCycle = sub.planCycle === 'yearly' ? 'yearly' : 'monthly'
  const statusBadge = sub.cancelled ? (
    <Badge
      variant="outline"
      className="text-[10px] font-bold uppercase text-amber-600 border-amber-500/40"
    >
      Cancelada
    </Badge>
  ) : sub.isActive ? (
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
            <Link to="/app/assinatura-detalhes">
              <FileText className="w-3.5 h-3.5" /> Detalhes
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="rounded-xl text-xs gap-1.5">
            <Link to="/app/pagamentos">
              <CreditCard className="w-3.5 h-3.5" /> Pagamentos
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="rounded-xl text-xs gap-1.5">
            <Link to="/app/faturas">
              <Receipt className="w-3.5 h-3.5" /> Faturas
            </Link>
          </Button>
          {!sub.isActive && (
            <Button asChild size="sm" className="rounded-xl text-xs gap-1.5">
              <Link to="/app/assinatura">
                <Sparkles className="w-3.5 h-3.5" /> Assinar
              </Link>
            </Button>
          )}
          {sub.isActive && !sub.cancelled && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-xl text-xs gap-1.5"
              onClick={() => {
                if (currentPlanKey) {
                  // Pré-seleciona a outra combinação de plano/ciclo
                  setSelectedPlan(currentPlanKey === 'pro' ? 'max' : 'pro')
                  setSelectedCycle(currentCycle === 'monthly' ? 'yearly' : 'monthly')
                }
                setPlanChangeOpen(true)
              }}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" /> Mudar de plano
            </Button>
          )}
          {sub.isActive && !sub.cancelled && (
            <Button
              size="sm"
              variant="ghost"
              disabled={cancelling}
              className="rounded-xl text-xs gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-500/10"
              onClick={() => setConfirmOpen(true)}
            >
              <XCircle className="w-3.5 h-3.5" />
              {cancelling ? 'Cancelando…' : 'Cancelar assinatura'}
            </Button>
          )}
        </div>
        {sub.cancelled && (
          <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5 mt-2">
            <CalendarClock className="w-3.5 h-3.5" />
            Renovação automática desativada na Asaas.
          </p>
        )}

        {/* Mudança de plano: seletor Pro/Max × mensal/anual com confirmação */}
        <AlertDialog open={planChangeOpen} onOpenChange={setPlanChangeOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Mudar de plano</AlertDialogTitle>
              <AlertDialogDescription>
                Escolha o plano e o ciclo. A assinatura ativa na Asaas será atualizada com o novo
                valor — a mudança vale a partir do próximo ciclo.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="grid gap-4 py-1">
              <div className="grid gap-2">
                <Label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Plano
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  {(['pro', 'max'] as PlanKey[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={selectedPlan === p}
                      onClick={() => setSelectedPlan(p)}
                      className={
                        'rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ' +
                        (selectedPlan === p
                          ? 'border-primary bg-primary/10'
                          : 'border-border hover:border-primary/40')
                      }
                    >
                      <span className="block text-sm font-extrabold">{PLAN_SERVICE_LABELS[p]}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatBRL(PLAN_PRICES[p].monthly)}/mês
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-2">
                <Label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Ciclo
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  {(['monthly', 'yearly'] as PlanCycle[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={selectedCycle === c}
                      onClick={() => setSelectedCycle(c)}
                      className={
                        'rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ' +
                        (selectedCycle === c
                          ? 'border-primary bg-primary/10'
                          : 'border-border hover:border-primary/40')
                      }
                    >
                      <span className="block text-sm font-extrabold">{CYCLE_LABELS[c]}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatBRL(PLAN_PRICES[selectedPlan][c])}
                        {c === 'yearly' ? '/ano' : '/mês'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={changingPlan}>Voltar</AlertDialogCancel>
              <AlertDialogAction
                disabled={changingPlan}
                onClick={(e) => {
                  e.preventDefault()
                  if (isDowngrade(selectedPlan, currentPlanKey)) {
                    // Downgrade: confirmação específica antes de aplicar
                    setPlanChangeOpen(false)
                    setDowngradeOpen(true)
                  } else {
                    handlePlanChange()
                  }
                }}
              >
                {changingPlan ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Atualizando…
                  </>
                ) : isDowngrade(selectedPlan, currentPlanKey) ? (
                  'Continuar downgrade'
                ) : (
                  'Confirmar mudança'
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Confirmação específica de downgrade (plano menor escolhido) */}
        <AlertDialog open={downgradeOpen} onOpenChange={setDowngradeOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Confirmar downgrade de plano?</AlertDialogTitle>
              <AlertDialogDescription>
                Você está mudando de {PLAN_SERVICE_LABELS[currentPlanKey || 'pro']} (
                {CYCLE_LABELS[currentCycle]}) para{' '}
                <strong className="text-foreground">
                  {PLAN_SERVICE_LABELS[selectedPlan]} ({CYCLE_LABELS[selectedCycle]})
                </strong>
                . Você perderá acesso aos recursos do plano{' '}
                {PLAN_SERVICE_LABELS[currentPlanKey || 'pro']} a partir do próximo ciclo — os
                créditos disponíveis e o histórico de pagamentos são mantidos. Essa mudança não pode
                ser desfeita aqui; para voltar, faça um upgrade novamente.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel
                disabled={changingPlan}
                onClick={() => {
                  setDowngradeOpen(false)
                  setPlanChangeOpen(true)
                }}
              >
                Manter plano atual
              </AlertDialogCancel>
              <AlertDialogAction
                disabled={changingPlan}
                onClick={(e) => {
                  e.preventDefault()
                  handlePlanChange()
                }}
                className="bg-amber-600 text-white hover:bg-amber-700 focus-visible:ring-amber-600"
              >
                {changingPlan ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Aplicando…
                  </>
                ) : (
                  'Confirmar downgrade'
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Confirmação obrigatória antes de cancelar (passa pela Asaas) */}
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancelar assinatura?</AlertDialogTitle>
              <AlertDialogDescription>
                A renovação automática será desativada na Asaas e você perderá o acesso aos recursos
                do plano no fim do período já pago. Essa ação não pode ser desfeita aqui.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {/* Motivo do cancelamento (opcional): lista fixa + "Outro" livre */}
            <div className="grid gap-2 py-1">
              <Label
                htmlFor="cancel-reason-select"
                className="text-xs font-bold uppercase tracking-wide text-muted-foreground"
              >
                Motivo do cancelamento (opcional)
              </Label>
              <select
                id="cancel-reason-select"
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                value={cancelReason}
                onChange={(ev) => setCancelReason(ev.target.value)}
                disabled={cancelling}
              >
                <option value="">Não quero informar</option>
                {Object.entries(CANCEL_REASONS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              {cancelReason === CANCEL_REASON_KEY_OUTRO && (
                <div className="grid gap-1.5">
                  <Label
                    htmlFor="cancel-reason-other"
                    className="text-xs font-bold uppercase tracking-wide text-muted-foreground"
                  >
                    Qual motivo?
                  </Label>
                  <Textarea
                    id="cancel-reason-other"
                    value={cancelReasonOther}
                    onChange={(ev) => setCancelReasonOther(ev.target.value)}
                    placeholder="Conte em uma frase o que levou ao cancelamento"
                    rows={3}
                    maxLength={500}
                    disabled={cancelling}
                  />
                </div>
              )}
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={cancelling}>Manter assinatura</AlertDialogCancel>
              <AlertDialogAction
                disabled={cancelling}
                onClick={(e) => {
                  e.preventDefault()
                  handleCancel()
                }}
                className="bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600"
              >
                {cancelling ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Cancelando…
                  </>
                ) : (
                  'Confirmar cancelamento'
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </Card>
  )
}
