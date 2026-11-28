import { useMemo, useState, useEffect } from 'react'
import { Filter, Download, Loader2, Search, RotateCcw } from 'lucide-react'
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
import { exportClientUsageCsv } from '@/services/master-module-usage'

const PERIOD_OPTIONS = [
  { value: 'all', label: 'Todo o período' },
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '365', label: 'Últimos 12 meses' },
]

const fmtBRL = (val: number) =>
  val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

/** Resumo financeiro local (formato do dialog; o MasterFinanceSummary do serviço usa outro shape). */
interface FinanceSummary {
  revenue: number
  active: number
  totalAssignments: number
  avgTicket: number
  perPlan: Array<{ plan: string; assignments: number; active: number; mrr: number; share: number }>
}

interface MasterFinanceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Nome do usuário Master (dono das coleções master_*) — para o filtro de owner. */
  masterUserId: string
}

/**
 * Dialog "Financeiro" do painel Usuário Master, com FILTROS por plano,
 * período (data de atribuição, campo created), cliente atribuído, valor
 * mínimo de preço do plano e busca por nome/e-mail. Totais, gráfico por
 * plano e cards respondem aos filtros; CSV do financeiro filtrado via
 * exportClientUsageCsv (BOM, Excel pt-BR).
 */
export function MasterFinanceDialog({
  open,
  onOpenChange,
  masterUserId,
}: MasterFinanceDialogProps) {
  const [assignments, setAssignments] = useState<Record<string, unknown>[]>([])
  const [loading, setLoading] = useState(false)

  const [planFilter, setPlanFilter] = useState('all')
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
        const list = await pb.collection('master_module_permissions').getFullList({
          filter: `owner="${masterUserId}"`,
          expand: 'user',
          sort: '-created',
        })
        if (!cancelled) setAssignments(list as unknown as Record<string, unknown>[])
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

  /** Planos distintos presentes nas atribuições. */
  const plans = useMemo(() => {
    const set = new Set<string>()
    for (const a of assignments) {
      const p = String(a.plan || '').trim()
      if (p) set.add(p)
    }
    return Array.from(set).sort()
  }, [assignments])

  /** Clientes atribuídos distintos (id + nome/e-mail do expand). */
  const clients = useMemo(() => {
    const map = new Map<string, string>()
    for (const a of assignments) {
      const expand = a.expand as
        | { user?: { id?: string; name?: string; email?: string } }
        | undefined
      const u = expand?.user
      const id = a.user ? String(a.user) : u?.id
      if (id && !map.has(id)) map.set(id, u?.name || u?.email || id)
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((x, y) => x.name.localeCompare(y.name, 'pt-BR'))
  }, [assignments])

  const hasActiveFilters =
    planFilter !== 'all' ||
    periodFilter !== 'all' ||
    userFilter !== 'all' ||
    minPrice.trim() !== '' ||
    searchQuery.trim() !== ''

  const clearFilters = () => {
    setPlanFilter('all')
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
      periodFilter === 'all' &&
      userFilter === 'all' &&
      !(Number.isFinite(min) && min > 0) &&
      !q
    )
      return assignments
    const minDate =
      periodFilter === 'all'
        ? null
        : new Date(Date.now() - Number(periodFilter) * 24 * 60 * 60 * 1000)
    return assignments.filter((a) => {
      if (planFilter !== 'all' && String(a.plan || '') !== planFilter) return false
      if (userFilter !== 'all' && String(a.user || '') !== userFilter) return false
      if (Number.isFinite(min) && min > 0 && (Number(a.plan_price) || 0) < min) return false
      if (q) {
        const expand = a.expand as { user?: { name?: string; email?: string } } | undefined
        const haystack = [expand?.user?.name, expand?.user?.email, String(a.plan || '')]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
      if (minDate) {
        const d = a.created ? new Date(String(a.created)) : null
        if (!d || d < minDate) return false
      }
      return true
    })
  }, [assignments, planFilter, periodFilter, userFilter, minPrice, searchQuery])

  const summary = useMemo<FinanceSummary>(() => {
    const perPlan = new Map<string, { assignments: number; active: number; mrr: number }>()
    let revenue = 0
    let active = 0
    for (const a of filtered) {
      const plan = String(a.plan || '—')
      const price = Number(a.plan_price) || 0
      const isActive = Boolean(a.active)
      const cur = perPlan.get(plan) || { assignments: 0, active: 0, mrr: 0 }
      cur.assignments += 1
      if (isActive) {
        cur.active += 1
        cur.mrr += price
        active += 1
        revenue += price
      }
      perPlan.set(plan, cur)
    }
    return {
      revenue,
      active,
      totalAssignments: filtered.length,
      avgTicket: active > 0 ? revenue / active : 0,
      perPlan: Array.from(perPlan.entries())
        .map(([plan, v]) => ({ plan, ...v, share: revenue > 0 ? v.mrr / revenue : 0 }))
        .sort((a, b) => b.mrr - a.mrr || b.active - a.active),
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
    exportClientUsageCsv(
      filtered.map((a) => {
        const expand = a.expand as { user?: { name?: string; email?: string } } | undefined
        const u = expand?.user
        return {
          usuario: u?.name || '—',
          email: u?.email || '—',
          plano: String(a.plan || '—'),
          preco: Number(a.plan_price) || 0,
          ativo: a.active ? 'sim' : 'não',
          atribuido_em: a.created ? String(a.created).slice(0, 10) : '—',
        }
      }),
      'financeiro-usuarios-master.csv',
    )
    toast({ title: 'CSV exportado', description: 'Financeiro filtrado baixado.' })
  }

  const maxMrr = Math.max(1, ...summary.perPlan.map((p) => p.mrr))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Financeiro — atribuições por plano</DialogTitle>
          <DialogDescription>
            Receita mensal recorrente estimada a partir dos planos atribuídos aos clientes.
          </DialogDescription>
        </DialogHeader>

        {/* Filtros: plano + período + cliente + valor mínimo + busca + exportar */}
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
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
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
                  Clientes ativos
                </p>
                <p className="text-lg font-black text-foreground">{summary.active}</p>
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
                        {fmtBRL(p.mrr)} · {p.active} ativo{p.active === 1 ? '' : 's'}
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
