import { useEffect, useMemo, useState } from 'react'
import { Download, Loader2, Search, RotateCcw } from 'lucide-react'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { toast } from '@/hooks/use-toast'
import { pb } from '@/lib/pocketbase/client'

const PERIOD_OPTIONS = [
  { value: 'all', label: 'Todo o período' },
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '365', label: 'Últimos 12 meses' },
]

export const PAYMENT_METHOD_OPTIONS = [
  { value: 'pix', label: 'Pix' },
  { value: 'cartao', label: 'Cartão' },
  { value: 'boleto', label: 'Boleto' },
  { value: 'transferencia', label: 'Transferência' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'outro', label: 'Outro' },
] as const

export const PAYMENT_METHOD_LABELS: Record<string, string> = Object.fromEntries(
  PAYMENT_METHOD_OPTIONS.map((o) => [o.value, o.label]),
)

const fmtBRL = (val: number) =>
  val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

/** Linha de atribuição (user_plans + expand plan/user). */
interface FinanceRow {
  id: string
  userId: string
  userName: string
  userEmail: string
  planId: string
  planName: string
  planPrice: number
  paymentMethod: string
  createdAt: string
}

interface FinanceSummary {
  revenue: number
  clients: number
  totalAssignments: number
  avgTicket: number
  perPlan: Array<{ plan: string; assignments: number; mrr: number; share: number }>
}

interface MasterFinanceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Id do usuário Master (dono das coleções master_*) — para o filtro de owner. */
  masterUserId: string
}

/**
 * Dialog "Financeiro" do painel Usuário Master, ligado aos dados REAIS:
 * user_plans (atribuições) + master_plans (preço e forma de pagamento, via
 * expand=plan). Filtros: plano, forma de pagamento, período (created),
 * cliente, valor mínimo e busca. Totais, gráfico por plano e cards respondem
 * aos filtros; CSV exporta exatamente a seleção filtrada (BOM, Excel pt-BR).
 */
export function MasterFinanceDialog({
  open,
  onOpenChange,
  masterUserId,
}: MasterFinanceDialogProps) {
  const [rows, setRows] = useState<FinanceRow[]>([])
  const [loading, setLoading] = useState(false)

  const [planFilter, setPlanFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [periodFilter, setPeriodFilter] = useState('all')
  const [userFilter, setUserFilter] = useState('all')
  const [minPrice, setMinPrice] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  // Carrega TODAS as atribuições uma vez (poucas linhas) e filtra no cliente.
  useEffect(() => {
    if (!open || !masterUserId) return
    let cancelled = false
    setLoading(true)
    ;(async () => {
      try {
        const list = await pb.collection('user_plans').getFullList({
          filter: `owner="${masterUserId}"`,
          expand: 'plan,user',
          sort: '-created',
        })
        const mapped: FinanceRow[] = list.map((r: any) => {
          const plan = r.expand?.plan
          const user = r.expand?.user
          return {
            id: r.id,
            userId: r.user || user?.id || '',
            userName: user?.name || user?.email || r.user || '—',
            userEmail: user?.email || '',
            planId: r.plan || plan?.id || '',
            planName: plan?.name || '—',
            planPrice: typeof plan?.price === 'number' ? plan.price : Number(plan?.price) || 0,
            paymentMethod: plan?.payment_method || '',
            createdAt: r.created || '',
          }
        })
        if (!cancelled) setRows(mapped)
      } catch (err) {
        console.warn('MasterFinanceDialog: falha ao carregar atribuições', err)
        if (!cancelled)
          toast({
            title: 'Erro',
            description: 'Não foi possível carregar o financeiro.',
            variant: 'destructive',
          })
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, masterUserId])

  /** Planos distintos presentes nas atribuições (por id, nome exibido). */
  const plans = useMemo(() => {
    const map = new Map<string, string>()
    for (const r of rows) {
      if (r.planId && !map.has(r.planId)) map.set(r.planId, r.planName)
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((x, y) => x.name.localeCompare(y.name, 'pt-BR'))
  }, [rows])

  /** Clientes atribuídos distintos (id + nome/e-mail do expand). */
  const clients = useMemo(() => {
    const map = new Map<string, string>()
    for (const r of rows) {
      if (r.userId && !map.has(r.userId)) map.set(r.userId, r.userName)
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((x, y) => x.name.localeCompare(y.name, 'pt-BR'))
  }, [rows])

  const hasActiveFilters =
    planFilter !== 'all' ||
    paymentFilter !== 'all' ||
    periodFilter !== 'all' ||
    userFilter !== 'all' ||
    minPrice.trim() !== '' ||
    searchQuery.trim() !== ''

  const clearFilters = () => {
    setPlanFilter('all')
    setPaymentFilter('all')
    setPeriodFilter('all')
    setUserFilter('all')
    setMinPrice('')
    setSearchQuery('')
  }

  /** Linhas após aplicar todos os filtros. */
  const filtered = useMemo(() => {
    const min = Number(minPrice.replace(',', '.'))
    const q = searchQuery.trim().toLowerCase()
    if (
      planFilter === 'all' &&
      paymentFilter === 'all' &&
      periodFilter === 'all' &&
      userFilter === 'all' &&
      !(Number.isFinite(min) && min > 0) &&
      !q
    )
      return rows
    const minDate =
      periodFilter === 'all'
        ? null
        : new Date(Date.now() - Number(periodFilter) * 24 * 60 * 60 * 1000)
    return rows.filter((r) => {
      if (planFilter !== 'all' && r.planId !== planFilter) return false
      if (paymentFilter !== 'all') {
        // Valor vazio = "Sem forma definida": selecionável no filtro.
        if (paymentFilter === 'sem_forma') {
          if (r.paymentMethod) return false
        } else if (r.paymentMethod !== paymentFilter) {
          return false
        }
      }
      if (userFilter !== 'all' && r.userId !== userFilter) return false
      if (Number.isFinite(min) && min > 0 && r.planPrice < min) return false
      if (q) {
        const haystack = [r.userName, r.userEmail, r.planName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
      if (minDate) {
        const d = r.createdAt ? new Date(r.createdAt) : null
        if (!d || d < minDate) return false
      }
      return true
    })
  }, [rows, planFilter, paymentFilter, periodFilter, userFilter, minPrice, searchQuery])

  const summary = useMemo<FinanceSummary>(() => {
    const perPlan = new Map<string, { assignments: number; mrr: number }>()
    let revenue = 0
    for (const r of filtered) {
      const cur = perPlan.get(r.planName) || { assignments: 0, mrr: 0 }
      cur.assignments += 1
      cur.mrr += r.planPrice
      revenue += r.planPrice
      perPlan.set(r.planName, cur)
    }
    return {
      revenue,
      clients: new Set(filtered.map((r) => r.userId)).size,
      totalAssignments: filtered.length,
      avgTicket: filtered.length > 0 ? revenue / filtered.length : 0,
      perPlan: Array.from(perPlan.entries())
        .map(([plan, v]) => ({ plan, ...v, share: revenue > 0 ? v.mrr / revenue : 0 }))
        .sort((a, b) => b.mrr - a.mrr || b.assignments - a.assignments),
    }
  }, [filtered])

  const exportCsv = () => {
    if (filtered.length === 0) {
      toast({
        title: 'Nada para exportar',
        description: 'Os filtros atuais não retornam atribuições.',
      })
      return
    }
    const header = [
      'Cliente',
      'Email',
      'Plano',
      'Preco mensal (R$)',
      'Forma de pagamento',
      'Atribuido em',
    ]
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`
    const lines = filtered.map((r) =>
      [
        r.userName,
        r.userEmail,
        r.planName,
        r.planPrice.toFixed(2).replace('.', ','),
        r.paymentMethod
          ? PAYMENT_METHOD_LABELS[r.paymentMethod] || r.paymentMethod
          : 'Sem forma definida',
        r.createdAt ? r.createdAt.slice(0, 10) : '—',
      ]
        .map(escape)
        .join(';'),
    )
    const csv = '\uFEFF' + header.join(';') + '\n' + lines.join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'financeiro-usuarios-master.csv'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast({ title: 'CSV exportado', description: 'Financeiro filtrado baixado.' })
  }

  const maxMrr = Math.max(1, ...summary.perPlan.map((p) => p.mrr))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Financeiro — atribuições por plano</DialogTitle>
          <DialogDescription>
            Receita mensal recorrente a partir dos planos atribuídos aos clientes (user_plans +
            master_plans).
          </DialogDescription>
        </DialogHeader>

        {/* Filtros: busca + plano + forma de pagamento + período + cliente + preço mín. */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar cliente ou e-mail…"
              className="h-9 w-[180px] pl-8 text-xs"
              aria-label="Buscar por cliente ou e-mail"
            />
          </div>
          <Select value={planFilter} onValueChange={setPlanFilter}>
            <SelectTrigger className="h-9 w-[170px] text-xs" aria-label="Filtrar por plano">
              <SelectValue placeholder="Plano" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os planos</SelectItem>
              {plans.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={paymentFilter} onValueChange={setPaymentFilter}>
            <SelectTrigger
              className="h-9 w-[170px] text-xs"
              aria-label="Filtrar por forma de pagamento"
            >
              <SelectValue placeholder="Forma de pagamento" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as formas</SelectItem>
              {PAYMENT_METHOD_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
              <SelectItem value="sem_forma">Sem forma definida</SelectItem>
            </SelectContent>
          </Select>
          <Select value={periodFilter} onValueChange={setPeriodFilter}>
            <SelectTrigger className="h-9 w-[170px] text-xs" aria-label="Filtrar por período">
              <SelectValue placeholder="Período" />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative">
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="10"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              placeholder="Preço mín. R$"
              className="h-9 w-[130px] text-xs"
              aria-label="Valor mínimo de preço do plano"
            />
          </div>
          <Select value={userFilter} onValueChange={setUserFilter}>
            <SelectTrigger
              className="h-9 w-[190px] text-xs"
              aria-label="Filtrar por cliente atribuído"
            >
              <SelectValue placeholder="Cliente" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os clientes</SelectItem>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hasActiveFilters && (
            <Button
              size="sm"
              variant="ghost"
              className="h-9 text-xs"
              onClick={clearFilters}
              aria-label="Limpar filtros"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1" /> Limpar
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-9 text-xs ml-auto"
            onClick={exportCsv}
            disabled={loading || filtered.length === 0}
          >
            <Download className="w-3.5 h-3.5 mr-1" /> Exportar CSV
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-muted-foreground gap-2 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Carregando…
          </div>
        ) : (
          <>
            {/* Cards de totais (respondem aos filtros) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Card className="p-3 rounded-xl border-border/80 space-y-0.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Receita mensal
                </p>
                <p className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {fmtBRL(summary.revenue)}
                </p>
              </Card>
              <Card className="p-3 rounded-xl border-border/80 space-y-0.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Clientes
                </p>
                <p className="text-lg font-black text-foreground">{summary.clients}</p>
              </Card>
              <Card className="p-3 rounded-xl border-border/80 space-y-0.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Atribuições
                </p>
                <p className="text-lg font-black text-foreground">{summary.totalAssignments}</p>
              </Card>
              <Card className="p-3 rounded-xl border-border/80 space-y-0.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Ticket médio
                </p>
                <p className="text-lg font-black text-foreground">{fmtBRL(summary.avgTicket)}</p>
              </Card>
            </div>

            {/* Gráfico por plano */}
            {summary.perPlan.length > 0 && (
              <div className="space-y-1.5">
                {summary.perPlan.map((p) => (
                  <div key={p.plan} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-foreground truncate">{p.plan}</span>
                      <span className="font-mono text-muted-foreground shrink-0">
                        {fmtBRL(p.mrr)} · {p.assignments} atribuição
                        {p.assignments === 1 ? '' : 'ões'}
                        {summary.revenue > 0 && p.share > 0
                          ? ` · ${Math.round(p.share * 100)}%`
                          : ''}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-600 to-pink-600 transition-all motion-reduce:transition-none"
                        style={{ width: `${(p.mrr / maxMrr) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {filtered.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-4 border border-dashed rounded-lg">
                Nenhuma atribuição para os filtros selecionados.
              </p>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
