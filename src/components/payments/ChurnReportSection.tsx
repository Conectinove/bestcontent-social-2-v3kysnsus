import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import {
  downloadChurnCsv,
  getChurnReport,
  type ChurnItem,
  type ChurnReport,
} from '@/services/churn-report'
import { Users, TrendingDown, Download, Loader2 } from 'lucide-react'

/**
 * Seção de churn do painel admin de pagamentos — lista de assinaturas
 * canceladas com filtro de período (data de cancelamento) e exportação CSV.
 * Backend: GET /backend/v1/asaas/admin/churn-report (asaas_billing.js).
 */

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatDate(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

const CYCLE_LABEL: Record<string, string> = { monthly: 'Mensal', yearly: 'Anual' }

export function ChurnReportSection() {
  const { toast } = useToast()
  const [report, setReport] = useState<ChurnReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const load = useCallback(
    async (f?: string, t?: string) => {
      setLoading(true)
      try {
        setReport(await getChurnReport(f || undefined, t || undefined))
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao carregar relatório de churn.'
        toast({ title: 'Erro no relatório de churn', description: message, variant: 'destructive' })
      } finally {
        setLoading(false)
      }
    },
    [toast],
  )

  useEffect(() => {
    void load()
  }, [load])

  const applyFilter = () => void load(from, to)
  const clearFilter = () => {
    setFrom('')
    setTo('')
    void load()
  }

  return (
    <Card className="rounded-2xl border-border/70 bg-card">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <TrendingDown className="h-4 w-4 text-red-500" /> Relatório de churn
          {report && (
            <Badge variant="destructive" className="ml-1 text-[10px] uppercase">
              {report.summary.cancelledCount} cancelados · MRR perdido{' '}
              {formatBRL(report.summary.lostMrr)}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Filtro de período */}
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-40 space-y-1">
            <Label htmlFor="churn-from" className="text-xs">
              De (cancelamento)
            </Label>
            <Input
              id="churn-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-9 rounded-xl text-xs"
            />
          </div>
          <div className="w-40 space-y-1">
            <Label htmlFor="churn-to" className="text-xs">
              Até
            </Label>
            <Input
              id="churn-to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="h-9 rounded-xl text-xs"
            />
          </div>
          <Button size="sm" variant="outline" className="rounded-xl text-xs" onClick={applyFilter}>
            <Users className="mr-1.5 h-3.5 w-3.5" /> Aplicar
          </Button>
          {(from || to) && (
            <Button size="sm" variant="ghost" className="rounded-xl text-xs" onClick={clearFilter}>
              Limpar
            </Button>
          )}
          <div className="flex-1" />
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl text-xs gap-1.5"
            disabled={!report || report.items.length === 0}
            onClick={() => report && downloadChurnCsv(report)}
          >
            <Download className="h-3.5 w-3.5" /> Exportar CSV
          </Button>
        </div>

        {/* Contagem por plano */}
        {report && Object.keys(report.summary.byPlan).length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(report.summary.byPlan).map(([plan, count]) => (
              <Badge key={plan} variant="outline" className="text-[10px] uppercase">
                {plan}: {count}
              </Badge>
            ))}
          </div>
        )}

        {/* Lista de cancelamentos */}
        {loading ? (
          <div className="space-y-2 py-2">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-10 w-full rounded-xl" />
            ))}
          </div>
        ) : !report || report.items.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Nenhuma assinatura cancelada
            {report?.period.applied ? ' no período selecionado' : ''}.
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {report.items.map((i: ChurnItem) => (
              <li
                key={i.userId}
                className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {i.userName || 'Usuário'}
                    <span className="font-normal text-muted-foreground"> · {i.userEmail}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Início {formatDate(i.startedAt)} · Cancelado em {formatDate(i.cancelledAt)}
                    {i.cancelReason ? ` · Motivo: ${i.cancelReason}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 sm:shrink-0">
                  <Badge variant="outline" className="text-[10px] uppercase">
                    {i.plan}
                  </Badge>
                  <Badge variant="secondary" className="text-[10px] uppercase">
                    {CYCLE_LABEL[i.cycle] || i.cycle}
                  </Badge>
                  <span className="text-sm font-bold tabular-nums">
                    {formatBRL(i.monthlyAmount)}/mês
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {loading && (
          <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Carregando churn…
          </p>
        )}
      </CardContent>
    </Card>
  )
}
