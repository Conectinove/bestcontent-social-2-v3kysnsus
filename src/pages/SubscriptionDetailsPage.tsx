import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  getSubscription,
  listMyPayments,
  cancelMySubscription,
  type BillingSubscription,
  type PaymentItem,
  paymentStatusVariant,
  PAYMENT_STATUS_LABELS,
} from '@/services/payments'
import {
  PLAN_LABELS,
  CYCLE_LABELS,
  PLAN_PRICES,
  formatBRL,
  updateSubscriptionPlan,
  type PlanKey,
  type PlanCycle,
} from '@/services/payments-plan'
import { useToast } from '@/hooks/use-toast'
import { ArrowLeft, CreditCard, Download, FileText, RefreshCw } from 'lucide-react'

const fmtDate = (iso: string): string => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return (
    d.toLocaleDateString('pt-BR') +
    ' ' +
    d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  )
}

export default function SubscriptionDetailsPage() {
  const { toast } = useToast()
  const [sub, setSub] = useState<BillingSubscription | null>(null)
  const [payments, setPayments] = useState<PaymentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [changing, setChanging] = useState(false)
  const [targetPlan, setTargetPlan] = useState<PlanKey | null>(null)
  const [targetCycle, setTargetCycle] = useState<PlanCycle | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [s, ps] = await Promise.all([getSubscription(), listMyPayments(1, 50, 'all')])
      const planPayments = ps.filter((p) => p.type === 'plan')
      setSub(s)
      setPayments(planPayments)
    } catch (err) {
      console.error('Erro ao carregar assinatura:', err)
      toast({
        title: 'Erro ao carregar assinatura',
        description: 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const askChangePlan = (plan: PlanKey, cycle: PlanCycle) => {
    setTargetPlan(plan)
    setTargetCycle(cycle)
    setConfirmOpen(true)
  }

  const doChangePlan = async () => {
    if (!targetPlan || !targetCycle) return
    setChanging(true)
    try {
      await updateSubscriptionPlan(targetPlan, targetCycle)
      toast({
        title: 'Plano atualizado!',
        description: 'A assinatura foi alterada na Asaas e no portal.',
      })
      setConfirmOpen(false)
      setTargetPlan(null)
      setTargetCycle(null)
      await load()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao mudar de plano.'
      toast({
        title: 'Não foi possível mudar de plano',
        description: message,
        variant: 'destructive',
      })
    } finally {
      setChanging(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <RefreshCw className="h-6 w-6 animate-spin" />
          <span>Carregando assinatura…</span>
        </div>
      </div>
    )
  }

  if (!sub) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Assinatura não encontrada</CardTitle>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link to="/app/meu-perfil">
                <ArrowLeft className="mr-2 h-4 w-4" /> Voltar ao perfil
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const isPlanKey = (k: string): k is PlanKey => k === 'pro' || k === 'max'
  const planKey: PlanKey | null = isPlanKey(sub.plan) ? sub.plan : null
  const cycle: PlanCycle = sub.planCycle === 'yearly' ? 'yearly' : 'monthly'
  const currentAmount = planKey
    ? cycle === 'yearly'
      ? PLAN_PRICES[planKey].yearly
      : PLAN_PRICES[planKey].monthly
    : sub.lastAmount
  const paidPlanPayments = payments.filter((p) => p.status === 'paid' || p.status === 'confirmed')
  const totalPaid = paidPlanPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0)

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
              <Link to="/app/meu-perfil">
                <ArrowLeft className="mr-2 h-4 w-4" /> Voltar ao perfil
              </Link>
            </Button>
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
              Detalhes da assinatura
            </h1>
            <p className="text-sm text-muted-foreground">
              Tudo sobre o seu plano MidiaViva.ai — cobranças, ciclo e ações.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/app/faturas">
                <FileText className="mr-2 h-4 w-4" /> Minhas faturas
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
            </Button>
          </div>
        </div>

        {/* Resumo do plano */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" /> Resumo
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Plano
                </p>
                <p className="text-lg font-semibold">
                  {isPlanKey(sub.plan) ? PLAN_LABELS[sub.plan] : sub.plan || 'Free'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Período
                </p>
                <p className="text-lg font-semibold">{CYCLE_LABELS[cycle]}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Status
                </p>
                <div className="mt-1">
                  <Badge
                    variant={sub.cancelled ? 'outline' : sub.isActive ? 'default' : 'secondary'}
                  >
                    {sub.cancelled ? 'Cancelada' : sub.isActive ? 'Ativa' : 'Inativa'}
                  </Badge>
                </div>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Início (último pagamento)
                </p>
                <p className="text-lg font-semibold">{fmtDate(sub.lastPaidAt)}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Próxima renovação
                </p>
                <p className="text-lg font-semibold">
                  {sub.cancelled ? '— (cancelada)' : fmtDate(sub.renewsAt)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Valor
                </p>
                <p className="text-lg font-semibold">
                  {formatBRL(currentAmount)}
                  {cycle === 'yearly' ? ' /ano' : ' /mês'}
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
              Total pago nesta assinatura (pagamentos de plano confirmados):{' '}
              <span className="font-semibold text-foreground">{formatBRL(totalPaid)}</span>
              {sub.extraCredits > 0 && (
                <>
                  {' '}
                  · Créditos extras:{' '}
                  <span className="font-semibold text-foreground">{sub.extraCredits}</span>
                </>
              )}
              {sub.planCredits > 0 && (
                <>
                  {' '}
                  · Créditos do plano:{' '}
                  <span className="font-semibold text-foreground">{sub.planCredits}</span>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Ações */}
        <Card>
          <CardHeader>
            <CardTitle>Ações</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="mb-2 text-sm font-medium">Mudar de plano</p>
              <div className="flex flex-wrap gap-2">
                {(['pro', 'max'] as PlanKey[]).map((pk) =>
                  (['monthly', 'yearly'] as PlanCycle[]).map((cyc) => {
                    const isCurrent = sub.plan === pk && cycle === cyc
                    return (
                      <Button
                        key={pk + '-' + cyc}
                        size="sm"
                        variant={isCurrent ? 'secondary' : 'outline'}
                        disabled={isCurrent || changing}
                        onClick={() => askChangePlan(pk, cyc)}
                      >
                        {PLAN_LABELS[pk]} · {CYCLE_LABELS[cyc]} —{' '}
                        {formatBRL(
                          cyc === 'yearly' ? PLAN_PRICES[pk].yearly : PLAN_PRICES[pk].monthly,
                        )}
                      </Button>
                    )
                  }),
                )}
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Cancelar assinatura</p>
              <Button
                size="sm"
                variant="destructive"
                disabled={!sub.isActive || changing}
                onClick={() => {
                  void (async () => {
                    if (
                      !confirm(
                        'Tem certeza que deseja cancelar sua assinatura? Essa ação para a renovação automática na Asaas.',
                      )
                    )
                      return
                    try {
                      await cancelMySubscription()
                      toast({
                        title: 'Assinatura cancelada',
                        description: 'A renovação automática foi interrompida na Asaas.',
                      })
                      await load()
                    } catch (err) {
                      const message =
                        err instanceof Error ? err.message : 'Erro ao cancelar assinatura.'
                      toast({
                        title: 'Não foi possível cancelar',
                        description: message,
                        variant: 'destructive',
                      })
                    }
                  })()
                }}
              >
                Cancelar assinatura
              </Button>
              <p className="mt-1 text-xs text-muted-foreground">
                O cancelamento interrompe a renovação automática na Asaas antes de alterar o status
                no portal.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Histórico de pagamentos da assinatura */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="h-5 w-5 text-primary" /> Histórico de pagamentos da assinatura
            </CardTitle>
          </CardHeader>
          <CardContent>
            {payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum pagamento de plano encontrado.</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Valor</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Plano</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{fmtDate(p.paidAt || p.created)}</TableCell>
                        <TableCell>{formatBRL(Number(p.amount) || 0)}</TableCell>
                        <TableCell>
                          <Badge variant={paymentStatusVariant(p.status)}>
                            {PAYMENT_STATUS_LABELS[p.status] || p.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{p.itemTitle || p.itemId || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            <div className="mt-4">
              <Button asChild variant="outline" size="sm">
                <Link to="/app/pagamentos">Ver histórico completo de pagamentos</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Confirmação de mudança de plano */}
        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirmar mudança de plano</DialogTitle>
              <DialogDescription>
                Sua assinatura será atualizada na Asaas para{' '}
                <strong>
                  {targetPlan ? PLAN_LABELS[targetPlan] : ''} ·{' '}
                  {targetCycle ? CYCLE_LABELS[targetCycle] : ''}
                </strong>
                {targetPlan && targetCycle
                  ? ' — ' +
                    formatBRL(
                      targetCycle === 'yearly'
                        ? PLAN_PRICES[targetPlan].yearly
                        : PLAN_PRICES[targetPlan].monthly,
                    )
                  : ''}
                . O valor é cobrado na próxima fatura conforme as regras da Asaas.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={changing}>
                Voltar
              </Button>
              <Button onClick={() => void doChangePlan()} disabled={changing}>
                {changing ? 'Atualizando…' : 'Confirmar mudança'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
