import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, CreditCard, Download, FileText, Loader2, Receipt, Wallet, X } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  downloadPaymentsCsv,
  listMyPayments,
  PAYMENT_STATUS_LABELS,
  paymentStatusVariant,
  type PaymentItem,
  type PaymentStatus,
} from '@/services/payments'
import PaymentDetailsModal from '@/components/payments/PaymentDetailsModal'
import { openPaymentInvoice } from '@/services/payments-invoice'

/**
 * Histórico de pagamentos do usuário logado (/app/pagamentos).
 * Lista data, valor, status e plano de cada pagamento real da coleção
 * `payments` (integração Asaas). Admins podem navegar para a visão consolidada.
 */

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'confirmed', label: 'Confirmados' },
  { value: 'paid', label: 'Pagos' },
  { value: 'pending', label: 'Pendentes' },
  { value: 'overdue', label: 'Vencidos' },
  { value: 'refunded', label: 'Reembolsados' },
  { value: 'failed', label: 'Falhados' },
  { value: 'cancelled', label: 'Cancelados' },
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

export default function PaymentHistoryPage() {
  const [payments, setPayments] = useState<PaymentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [detailsPayment, setDetailsPayment] = useState<PaymentItem | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const all = await listMyPayments(1, 50)
      setPayments(all)
    } catch (err: any) {
      console.error('Erro ao carregar pagamentos:', err?.message || err)
      setPayments([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const isAdmin =
    pb.authStore.record?.role === 'admin' ||
    pb.authStore.record?.email === 'midiaviva@bestcontent.ai'
  const counts: Record<string, number> = { all: payments.length }
  for (const p of payments) {
    counts[p.status] = (counts[p.status] || 0) + 1
  }
  // Filtro de período (em memória sobre a lista carregada): combine com o status.
  const hasPeriod = Boolean(fromDate || toDate)
  const inPeriod = (p: PaymentItem): boolean => {
    const iso = p.paidAt || p.created
    if (!iso) return false
    const day = iso.slice(0, 10)
    if (fromDate && day < fromDate) return false
    if (toDate && day > toDate) return false
    return true
  }
  const periodFiltered = hasPeriod ? payments.filter(inPeriod) : payments
  const visible =
    statusFilter === 'all'
      ? periodFiltered
      : periodFiltered.filter((p) => p.status === statusFilter)

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-5 pb-safe">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">Meus pagamentos</h1>
            <p className="text-xs text-muted-foreground">
              Histórico de cobranças da sua conta (Asaas)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start">
          <Button asChild variant="outline" className="rounded-xl text-xs gap-1.5">
            <Link to="/app/faturas">
              <FileText className="w-3.5 h-3.5" /> Faturas
            </Link>
          </Button>
          {isAdmin && (
            <Button asChild variant="outline" className="rounded-xl text-xs gap-1.5">
              <Link to="/app/admin/pagamentos">
                <Wallet className="w-3.5 h-3.5" /> Painel admin
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" className="rounded-xl text-xs gap-1.5">
            <Link to="/app/assinatura">
              <CreditCard className="w-3.5 h-3.5" /> Assinatura
            </Link>
          </Button>
          <Button
            variant="outline"
            className="rounded-xl text-xs gap-1.5"
            disabled={visible.length === 0}
            onClick={() =>
              downloadPaymentsCsv(
                visible,
                `pagamentos-${new Date().toISOString().slice(0, 10)}.csv`,
              )
            }
          >
            <Download className="w-3.5 h-3.5" /> Exportar CSV
          </Button>
        </div>
      </div>

      {/* Filtro por período (início/fim) + chips de status; o CSV exporta o resultado combinado */}
      <div className="rounded-2xl border border-border/70 bg-card p-3 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
          <div className="grid gap-1.5">
            <Label htmlFor="payments-from" className="text-xs font-bold text-muted-foreground">
              Data inicial
            </Label>
            <Input
              id="payments-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-9 rounded-xl text-xs"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="payments-to" className="text-xs font-bold text-muted-foreground">
              Data final
            </Label>
            <Input
              id="payments-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-9 rounded-xl text-xs"
            />
          </div>
          {hasPeriod && (
            <Button
              variant="ghost"
              className="rounded-xl text-xs gap-1.5 h-9"
              onClick={() => {
                setFromDate('')
                setToDate('')
              }}
            >
              <X className="w-3.5 h-3.5" /> Limpar período
            </Button>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground" aria-live="polite">
          {visible.length} pagamento{visible.length === 1 ? '' : 's'}
          {hasPeriod ? ' no período selecionado' : ''}
          {statusFilter !== 'all'
            ? ` · status: ${STATUS_OPTIONS.find((o) => o.value === statusFilter)?.label.toLowerCase()}`
            : ''}
        </p>
      </div>

      {/* Filtro por status (chips com contagem, em memória) */}
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Filtrar pagamentos por status"
      >
        {STATUS_OPTIONS.map((opt) => {
          const count = counts[opt.value] || 0
          const active = statusFilter === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                active
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground border-border hover:bg-muted/50'
              }`}
            >
              {opt.label}
              <span
                className={`text-[10px] tabular-nums px-1.5 rounded-full ${
                  active ? 'bg-primary-foreground/20' : 'bg-muted'
                }`}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Lista */}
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
          ) : visible.length === 0 ? (
            <div className="p-10 text-center">
              <Receipt className="w-8 h-8 text-muted-foreground/50 mx-auto mb-2" />
              <p className="text-sm font-semibold">Nenhum pagamento encontrado</p>
              <p className="text-xs text-muted-foreground mt-1">
                Quando você assinar um plano ou comprar créditos, a cobrança aparece aqui.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {visible.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center gap-2 sm:gap-4 p-3 sm:p-4 hover:bg-muted/30 transition-colors"
                >
                  {/* Linha clicável abre o modal de detalhes; a fatura fica num botão dedicado ao lado. */}
                  <button
                    type="button"
                    className="flex flex-1 min-w-0 items-center gap-3 text-left rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        <Calendar className="w-3 h-3 inline -mt-0.5" />
                        {formatDate(p.paidAt || p.created)}
                        {p.billingType && p.billingType !== 'UNDEFINED' && (
                          <span className="text-[10px] uppercase">
                            {' '}
                            · {p.billingType.replace('_', ' ')}
                          </span>
                        )}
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
                  <div className="flex items-center gap-1 shrink-0">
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
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {loading && (
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="w-3 h-3 animate-spin" /> Carregando…
        </p>
      )}

      <PaymentDetailsModal
        payment={detailsPayment}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />
    </div>
  )
}
