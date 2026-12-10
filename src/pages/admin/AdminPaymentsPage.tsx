import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  BadgeDollarSign,
  Calendar,
  CreditCard,
  Download,
  FileDown,
  FileText,
  Loader2,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/hooks/use-toast'
import {
  downloadPaymentsCsv,
  listAdminPayments,
  listMyPayments,
  searchAdminUsers,
  PAYMENT_STATUS_LABELS,
  paymentStatusVariant,
  type AdminBillingSummary,
  type PaymentItem,
  type PaymentStatus,
} from '@/services/payments'
import PaymentDetailsModal from '@/components/payments/PaymentDetailsModal'
import {
  openPaymentInvoice,
  printAdminAnalyticsPdf,
  refundPaymentAsAdmin,
} from '@/services/payments-invoice'
import {
  adminCancelUserSubscription,
  getAdminPaymentAnalytics,
  type AdminPaymentAnalytics,
} from '@/services/payments-plan'
import { PaymentAnalyticsSection } from '@/components/payments/PaymentAnalyticsSection'
import { ChurnReportSection } from '@/components/payments/ChurnReportSection'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'

/**
 * Dashboard admin de pagamentos (/app/admin/pagamentos).
 * Visão consolidada: receita recebida, pagamentos pendentes/falhos, contagem
 * por status/plano e lista dos últimos pagamentos (com o usuário que pagou).
 * Usa o mesmo padrão de AdminUsersPage; o backend (asaas_billing.js,
 * rota /asaas/admin-summary) já devolve os agregados prontos.
 */

const STATUS_OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'paid', label: 'Pagos' },
  { value: 'confirmed', label: 'Confirmados' },
  { value: 'pending', label: 'Pendentes' },
  { value: 'overdue', label: 'Atrasados' },
  { value: 'failed', label: 'Falhados' },
  { value: 'refunded', label: 'Reembolsados' },
]

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatDate(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

interface TotalsCardProps {
  icon: React.ReactNode
  label: string
  value: string
  hint?: string
  tone?: 'default' | 'warning' | 'danger'
}

function TotalsCard({ icon, label, value, hint, tone = 'default' }: TotalsCardProps) {
  const toneClass =
    tone === 'warning'
      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
      : tone === 'danger'
        ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
        : 'bg-primary/10 text-primary border-primary/20'
  return (
    <Card className="rounded-2xl border-border/70">
      <CardContent className="p-4 flex items-start gap-3">
        <div
          className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${toneClass}`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wide">
            {label}
          </p>
          <p className="text-lg font-extrabold tabular-nums leading-tight">{value}</p>
          {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  )
}

export function AdminPaymentsPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const isAdmin = user?.role === 'admin' || user?.email === 'midiaviva@bestcontent.ai'
  const [summary, setSummary] = useState<AdminBillingSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [refundTarget, setRefundTarget] = useState<PaymentItem | null>(null)
  const [refundLoading, setRefundLoading] = useState(false)
  const [detailsPayment, setDetailsPayment] = useState<PaymentItem | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  // Busca de usuário (admin) para abrir o histórico de pagamentos dele
  const [userTerm, setUserTerm] = useState('')
  const [userResults, setUserResults] = useState<
    { id: string; name: string; email: string; plan: string; role: string }[]
  >([])
  const [userSearching, setUserSearching] = useState(false)
  const [selectedUser, setSelectedUser] = useState<{
    id: string
    name: string
    email: string
    plan: string
  } | null>(null)
  const [userPayments, setUserPayments] = useState<PaymentItem[] | null>(null)
  const [userPaymentsLoading, setUserPaymentsLoading] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<{ id: string; name: string } | null>(null)
  const [cancelLoading, setCancelLoading] = useState(false)
  const [analytics, setAnalytics] = useState<AdminPaymentAnalytics | null>(null)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  // Filtro de período da analytics: re-fetch na rota admin-analytics com from/to
  const [analyticsFrom, setAnalyticsFrom] = useState('')
  const [analyticsTo, setAnalyticsTo] = useState('')
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Busca com debounce: dispara só com 2+ caracteres (backend também exige)
  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    const term = userTerm.trim()
    if (term.length < 2) {
      setUserResults([])
      return
    }
    searchTimer.current = setTimeout(async () => {
      setUserSearching(true)
      try {
        setUserResults(await searchAdminUsers(term))
      } catch (err: any) {
        console.error('Erro na busca de usuários:', err?.message || err)
        setUserResults([])
      } finally {
        setUserSearching(false)
      }
    }, 400)
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
    }
  }, [userTerm])

  const openUserPayments = async (u: { id: string; name: string; email: string; plan: string }) => {
    setSelectedUser(u)
    setUserResults([])
    setUserTerm('')
    setUserPaymentsLoading(true)
    try {
      setUserPayments(await listMyPayments(1, 50, 'all', u.id))
    } catch (err: any) {
      console.error('Erro ao carregar pagamentos do usuário:', err?.message || err)
      setUserPayments([])
    } finally {
      setUserPaymentsLoading(false)
    }
  }

  const load = useCallback(async (status: string) => {
    setLoading(true)
    try {
      const res = await listAdminPayments(1, 50, status)
      setSummary(res)
    } catch (err: any) {
      console.error('Erro ao carregar resumo admin:', err?.message || err)
      setSummary(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isAdmin) load(statusFilter)
  }, [isAdmin, statusFilter, load])

  // Analytics admin (receita mês a mês, aprovação, falhas) — reflete o período from/to
  useEffect(() => {
    if (!isAdmin) return
    let alive = true
    setAnalyticsLoading(true)
    getAdminPaymentAnalytics(12, {
      from: analyticsFrom || undefined,
      to: analyticsTo || undefined,
    })
      .then((res) => {
        if (alive) setAnalytics(res)
      })
      .catch((err: any) => {
        console.error('Erro ao carregar analytics:', err?.message || err)
        if (alive) setAnalytics(null)
      })
      .finally(() => {
        if (alive) setAnalyticsLoading(false)
      })
    return () => {
      alive = false
    }
  }, [isAdmin, analyticsFrom, analyticsTo])

  const analyticsMax = useMemo(
    () => Math.max(1, ...(analytics?.monthlyRevenue || []).map((m) => m.revenue)),
    [analytics],
  )

  if (!isAdmin) {
    return (
      <div className="p-6 max-w-md mx-auto mt-10">
        <Card className="rounded-2xl border border-dashed border-border p-8 text-center bg-card/60">
          <ShieldCheck className="w-10 h-10 text-primary/60 mx-auto mb-3" />
          <h2 className="font-bold text-base">Acesso restrito</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Esta área é exclusiva para administradores da organização.
          </p>
          <Button asChild variant="outline" className="mt-4 rounded-xl text-xs">
            <Link to="/app/pagamentos">
              <ArrowLeft className="w-3.5 h-3.5" /> Meus pagamentos
            </Link>
          </Button>
        </Card>
      </div>
    )
  }

  const totals = summary?.totals

  const handleRefund = async () => {
    if (!refundTarget) return
    setRefundLoading(true)
    try {
      await refundPaymentAsAdmin(refundTarget.id)
      toast({
        title: 'Pagamento reembolsado',
        description: 'A Asaas confirmou o reembolso e o status foi atualizado.',
      })
      setRefundTarget(null)
      await load(statusFilter)
    } catch (err: any) {
      toast({
        title: 'Não foi possível reembolsar',
        description:
          err?.response?.error ||
          err?.message ||
          'Erro inesperado. O status do pagamento foi mantido.',
        variant: 'destructive',
      })
    } finally {
      setRefundLoading(false)
    }
  }

  const handleCancelSubscription = async () => {
    if (!cancelTarget) return
    setCancelLoading(true)
    try {
      await adminCancelUserSubscription(cancelTarget.id)
      toast({
        title: 'Assinatura cancelada',
        description: 'A Asaas confirmou o cancelamento e o plano do usuário foi atualizado.',
      })
      setCancelTarget(null)
      await load(statusFilter)
    } catch (err: any) {
      toast({
        title: 'Não foi possível cancelar',
        description:
          err?.response?.error ||
          err?.message ||
          'Erro inesperado. A assinatura foi mantida ativa.',
        variant: 'destructive',
      })
    } finally {
      setCancelLoading(false)
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-5 pb-safe">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
            <BadgeDollarSign className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">Pagamentos (admin)</h1>
            <p className="text-xs text-muted-foreground">
              Visão consolidada da receita e cobranças da organização
            </p>
          </div>
        </div>
        <Button asChild variant="outline" className="rounded-xl text-xs gap-1.5 self-start">
          <Link to="/app/admin/users">
            <Users className="w-3.5 h-3.5" /> Gestão de usuários
          </Link>
        </Button>
      </div>

      {/* Cards de totais */}
      {loading && !totals ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TotalsCard
            icon={<TrendingUp className="w-4 h-4" />}
            label="Receita recebida"
            value={formatBRL(totals?.revenue || 0)}
            hint={`${totals?.paidCount || 0} pagamento(s) confirmado(s)`}
          />
          <TotalsCard
            icon={<Calendar className="w-4 h-4" />}
            label="Pendentes"
            value={String(totals?.pendingCount || 0)}
            hint="aguardando pagamento"
            tone="warning"
          />
          <TotalsCard
            icon={<Receipt className="w-4 h-4" />}
            label="Falhados / cancelados"
            value={String(totals?.failedCount || 0)}
            tone="danger"
          />
          <TotalsCard
            icon={<Users className="w-4 h-4" />}
            label="Usuários pagantes"
            value={String(summary?.payingUsers || 0)}
            hint="com plano ativo"
          />
        </div>
      )}

      {/* Analytics de pagamentos (receita mês a mês, aprovação, falhas, planos) */}
      <PaymentAnalyticsSection
        analytics={analytics}
        loading={analyticsLoading}
        maxRevenue={analyticsMax}
        periodLabel={
          analyticsFrom || analyticsTo
            ? `${analyticsFrom || 'início'} → ${analyticsTo || 'hoje'}`
            : undefined
        }
      >
        {/* Filtro de período da analytics: re-fetch com from/to + botão Limpar */}
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1.5">
            <Label htmlFor="analytics-from" className="text-xs font-bold text-muted-foreground">
              Data inicial
            </Label>
            <Input
              id="analytics-from"
              type="date"
              value={analyticsFrom}
              onChange={(e) => setAnalyticsFrom(e.target.value)}
              className="h-9 rounded-xl text-xs bg-background w-40"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="analytics-to" className="text-xs font-bold text-muted-foreground">
              Data final
            </Label>
            <Input
              id="analytics-to"
              type="date"
              value={analyticsTo}
              onChange={(e) => setAnalyticsTo(e.target.value)}
              className="h-9 rounded-xl text-xs bg-background w-40"
            />
          </div>
          {(analyticsFrom || analyticsTo) && (
            <Button
              variant="ghost"
              className="rounded-xl text-xs gap-1.5 h-9"
              onClick={() => {
                setAnalyticsFrom('')
                setAnalyticsTo('')
              }}
            >
              <X className="w-3.5 h-3.5" /> Limpar
            </Button>
          )}
        </div>
      </PaymentAnalyticsSection>

      {/* Distribuição por status */}
      {!loading && totals && (
        <Card className="rounded-2xl border-border/70">
          <CardContent className="p-4">
            <p className="text-xs font-bold uppercase text-muted-foreground mb-3">
              Pagamentos por status
            </p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(totals.byStatus).map(([st, count]) =>
                count > 0 ? (
                  <Badge
                    key={st}
                    variant={paymentStatusVariant(st as PaymentStatus)}
                    className="text-[10px] font-bold uppercase px-2 py-1 gap-1"
                  >
                    {PAYMENT_STATUS_LABELS[st as PaymentStatus] || st}: {count}
                  </Badge>
                ) : null,
              )}
              {Object.values(totals.byStatus).every((c) => c === 0) && (
                <span className="text-xs text-muted-foreground">
                  Nenhum pagamento registrado ainda.
                </span>
              )}
            </div>
            {Object.keys(totals.byPlan || {}).length > 0 && (
              <>
                <p className="text-xs font-bold uppercase text-muted-foreground mt-4 mb-2">
                  Receita por plano
                </p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(totals.byPlan).map(([plan, amount]) => (
                    <Badge
                      key={plan}
                      variant="outline"
                      className="text-[10px] font-bold uppercase px-2 py-1 gap-1"
                    >
                      <CreditCard className="w-3 h-3" /> {plan}: {formatBRL(amount)}
                    </Badge>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Busca de usuário (admin) — encontra e abre o histórico dele */}
      <Card className="rounded-2xl border-border/70">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-muted-foreground shrink-0" />
            <label
              htmlFor="admin-user-search"
              className="text-xs font-bold uppercase tracking-wide text-muted-foreground"
            >
              Buscar usuário
            </label>
          </div>
          <div className="relative">
            <Input
              id="admin-user-search"
              type="search"
              autoComplete="off"
              value={userTerm}
              onChange={(e) => setUserTerm(e.target.value)}
              placeholder="Nome ou e-mail do usuário…"
              className="pr-9 h-10 rounded-xl text-sm bg-background"
              aria-describedby="admin-user-search-hint"
            />
            {userSearching && (
              <Loader2 className="w-4 h-4 animate-spin text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2" />
            )}
            {!userSearching && userTerm && (
              <button
                type="button"
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                onClick={() => {
                  setUserTerm('')
                  setUserResults([])
                }}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <p id="admin-user-search-hint" className="text-[11px] text-muted-foreground">
            Digite 2+ caracteres e selecione um usuário para ver os pagamentos dele.
          </p>
          {userResults.length > 0 && (
            <ul className="rounded-xl border border-border/70 divide-y divide-border/50 overflow-hidden">
              {userResults.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => openUserPayments(u)}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left hover:bg-muted/40 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <UserCog className="w-4 h-4 text-primary shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold truncate">{u.name}</span>
                      <span className="block text-xs text-muted-foreground truncate">
                        {u.email}
                      </span>
                    </span>
                    <Badge variant="outline" className="text-[10px] uppercase shrink-0">
                      {u.plan || 'free'}
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {selectedUser && (
            <div className="flex items-center gap-2.5 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5">
              <UserCog className="w-4 h-4 text-primary shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold truncate">Pagamentos de {selectedUser.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">{selectedUser.email}</p>
              </div>
              {userPaymentsLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground shrink-0" />
              ) : (
                <Badge variant="secondary" className="text-[10px] uppercase shrink-0">
                  {userPayments?.length || 0} pagamento(s)
                </Badge>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={cancelLoading}
                className="h-8 rounded-lg text-xs gap-1 shrink-0 text-red-600 border-red-500/30 hover:bg-red-500/10"
                aria-label={`Cancelar assinatura de ${selectedUser.name}`}
                onClick={() => setCancelTarget({ id: selectedUser.id, name: selectedUser.name })}
              >
                <X className="w-3 h-3" /> Cancelar assinatura
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 rounded-lg text-xs shrink-0"
                onClick={() => {
                  setSelectedUser(null)
                  setUserPayments(null)
                }}
              >
                Fechar
              </Button>
            </div>
          )}
          {selectedUser && userPayments && userPayments.length > 0 && (
            <ul className="rounded-xl border border-border/70 divide-y divide-border/50 overflow-hidden">
              {userPayments.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-3 py-2.5 text-xs">
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="flex-1 min-w-0 truncate font-semibold">
                    {p.itemTitle || (p.type === 'credits' ? 'Créditos' : 'Plano')}
                  </span>
                  <span className="tabular-nums shrink-0">{formatBRL(p.amount)}</span>
                  <Badge
                    variant={paymentStatusVariant(p.status as PaymentStatus)}
                    className="text-[10px] uppercase px-1.5 py-0.5 shrink-0"
                  >
                    {PAYMENT_STATUS_LABELS[p.status as PaymentStatus] || p.status}
                  </Badge>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0 rounded-lg shrink-0 text-muted-foreground hover:text-foreground"
                    aria-label="Fatura"
                    onClick={() => openPaymentInvoice(p)}
                  >
                    <FileText className="w-3.5 h-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {selectedUser && !userPaymentsLoading && userPayments?.length === 0 && (
            <p className="text-xs text-muted-foreground">
              Nenhum pagamento registrado para este usuário.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Filtro de status + exportação */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-56">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger
              aria-label="Filtrar pagamentos por status"
              className="h-10 rounded-xl text-xs bg-background"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          variant="outline"
          className="rounded-xl text-xs gap-1.5"
          disabled={!summary || summary.payments.length === 0}
          onClick={() =>
            summary &&
            downloadPaymentsCsv(
              summary.payments,
              `pagamentos-admin-${new Date().toISOString().slice(0, 10)}.csv`,
            )
          }
        >
          <Download className="w-3.5 h-3.5" /> Exportar CSV
        </Button>
        <Button
          variant="outline"
          className="rounded-xl text-xs gap-1.5"
          disabled={!analytics}
          onClick={() =>
            analytics &&
            printAdminAnalyticsPdf(
              analytics,
              summary,
              STATUS_OPTIONS.find((o) => o.value === statusFilter)?.label || 'Todos',
              analyticsFrom || analyticsTo
                ? `período ${analyticsFrom || 'início'} a ${analyticsTo || 'hoje'}`
                : undefined,
            )
          }
        >
          <FileDown className="w-3.5 h-3.5" /> Exportar PDF
        </Button>
      </div>

      {/* Lista dos últimos pagamentos */}
      <Card className="rounded-2xl border-border/70 bg-card overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="flex items-center gap-3">
                  <Skeleton className="w-9 h-9 rounded-lg" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="w-48 h-4" />
                    <Skeleton className="w-28 h-3" />
                  </div>
                  <Skeleton className="w-20 h-6 rounded-full" />
                </div>
              ))}
            </div>
          ) : !summary || summary.payments.length === 0 ? (
            <div className="p-10 text-center">
              <Receipt className="w-8 h-8 text-muted-foreground/50 mx-auto mb-2" />
              <p className="text-sm font-semibold">Nenhum pagamento encontrado</p>
              <p className="text-xs text-muted-foreground mt-1">
                As cobranças registradas via Asaas aparecem aqui.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {summary.payments.map((p: PaymentItem) => (
                <li
                  key={p.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 p-4 hover:bg-muted/30 transition-colors"
                >
                  <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    {p.type === 'credits' ? (
                      <Wallet className="w-4 h-4" />
                    ) : (
                      <CreditCard className="w-4 h-4" />
                    )}
                  </div>
                  <button
                    type="button"
                    className="flex flex-1 min-w-0 items-center gap-2 sm:gap-4 text-left rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    onClick={() => {
                      setDetailsPayment(p)
                      setDetailsOpen(true)
                    }}
                  >
                    <span className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      {p.type === 'credits' ? (
                        <Wallet className="w-4 h-4" />
                      ) : (
                        <CreditCard className="w-4 h-4" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-sm truncate">
                        {p.itemTitle || (p.type === 'credits' ? 'Créditos' : 'Plano')}
                        {p.user && (
                          <span className="text-muted-foreground font-normal">
                            {' '}
                            · {p.user.name}
                          </span>
                        )}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        <Calendar className="w-3 h-3 inline -mt-0.5" />
                        {formatDate(p.paidAt || p.created)}
                        {p.user?.email && <span className="text-[10px]"> · {p.user.email}</span>}
                      </span>
                    </span>
                    <span className="hidden sm:inline font-bold text-sm tabular-nums">
                      {formatBRL(p.amount)}
                    </span>
                    <Badge
                      variant={paymentStatusVariant(p.status as PaymentStatus)}
                      className="text-[10px] font-bold uppercase px-2 py-0.5 shrink-0"
                    >
                      {PAYMENT_STATUS_LABELS[p.status as PaymentStatus] || p.status}
                    </Badge>
                  </button>
                  <div className="flex items-center gap-1 sm:gap-2 sm:shrink-0">
                    <span className="sm:hidden font-bold text-xs tabular-nums">
                      {formatBRL(p.amount)}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 rounded-lg text-muted-foreground hover:text-foreground"
                      aria-label="Fatura"
                      title="Fatura"
                      onClick={() => openPaymentInvoice(p)}
                    >
                      <FileText className="w-3.5 h-3.5" />
                    </Button>
                    {(p.status === 'confirmed' || p.status === 'paid') && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={refundLoading}
                        className="h-7 w-7 p-0 rounded-lg text-red-500/80 hover:text-red-600 hover:bg-red-500/10"
                        aria-label="Reembolsar"
                        title="Reembolsar"
                        onClick={() => setRefundTarget(p)}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Aba de churn — relatório de assinaturas canceladas */}
      <Tabs defaultValue="pagamentos" className="w-full">
        <TabsList>
          <TabsTrigger value="pagamentos">Pagamentos</TabsTrigger>
          <TabsTrigger value="churn">Churn</TabsTrigger>
        </TabsList>
        <TabsContent value="pagamentos" className="mt-4">
          <p className="text-xs text-muted-foreground">
            A lista completa de pagamentos está acima; esta aba reúne o resumo.
          </p>
        </TabsContent>
        <TabsContent value="churn" className="mt-4">
          <ChurnReportSection />
        </TabsContent>
      </Tabs>

      {/* Modal de detalhes do pagamento */}
      <PaymentDetailsModal
        payment={detailsPayment}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />

      {/* Confirmação de reembolso (irreversível — passa pela Asaas) */}
      <AlertDialog
        open={refundTarget !== null}
        onOpenChange={(open) => {
          if (!open && !refundLoading) setRefundTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reembolsar pagamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {refundTarget && (
                <>
                  O pagamento de <b>{formatBRL(refundTarget.amount)}</b> de{' '}
                  <b>{refundTarget.user?.name || 'usuário'}</b> será reembolsado via Asaas. Essa
                  ação não pode ser desfeita.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={refundLoading}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={refundLoading}
              onClick={(e) => {
                e.preventDefault()
                handleRefund()
              }}
              className="bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600"
            >
              {refundLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Reembolsando…
                </>
              ) : (
                'Confirmar reembolso'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmação de cancelamento da assinatura do usuário (irreversível — passa pela Asaas) */}
      <AlertDialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open && !cancelLoading) setCancelTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar assinatura de {cancelTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              A assinatura ATIVA do usuário será cancelada na Asaas e o plano local mudará para
              free. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelLoading}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={cancelLoading}
              onClick={(e) => {
                e.preventDefault()
                handleCancelSubscription()
              }}
              className="bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600"
            >
              {cancelLoading ? (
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

      {loading && (
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="w-3 h-3 animate-spin" /> Carregando…
        </p>
      )}
    </div>
  )
}

export default AdminPaymentsPage
