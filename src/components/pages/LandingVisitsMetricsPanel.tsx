// Painel de métricas de visitas de UMA landing page — montado no
// LandingPagesBuilder, junto do LandingLeadsPanel. Busca via
// fetchLandingVisitsMetrics (rota autenticada do dono/admin, hook
// landing_visits.js) e mostra totais + gráfico diário + visitas recentes.
import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BarChart3, Eye, RefreshCw, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { fetchLandingVisitsMetrics, type LandingVisitsMetrics } from '@/services/landing-visits'

function formatDayLabel(iso: string): string {
  // '2026-12-13' -> '13/12'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${m[3]}/${m[2]}` : iso.slice(5)
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

/**
 * LandingVisitsMetricsPanel — totais (24h/7d/30d/total), leads, gráfico
 * diário de visitas (recharts BarChart, padrão de NewUsersChart) e lista
 * de visitas recentes. Estado vazio amigável quando tudo vem zerado.
 */
export function LandingVisitsMetricsPanel({ pageId }: { pageId: string }) {
  const [metrics, setMetrics] = useState<LandingVisitsMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    if (!pageId) return
    setLoading(true)
    setError(null)
    try {
      setMetrics(await fetchLandingVisitsMetrics(pageId))
    } catch {
      setError('Não foi possível carregar as métricas de visitas.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId])

  const totalCards = [
    { label: 'Últimas 24h', value: metrics?.last24h ?? 0 },
    { label: 'Últimos 7 dias', value: metrics?.last7d ?? 0 },
    { label: 'Últimos 30 dias', value: metrics?.last30d ?? 0 },
    { label: 'Total', value: metrics?.total ?? 0 },
  ]

  const everythingZero =
    !!metrics &&
    metrics.total === 0 &&
    metrics.unique === 0 &&
    metrics.leads === 0 &&
    (metrics.daily?.length ?? 0) === 0

  return (
    <Card className="rounded-2xl border-border/80 bg-card p-4 sm:p-5" aria-busy={loading}>
      <div className="flex flex-wrap items-center gap-2">
        <BarChart3 className="h-5 w-5 text-primary" aria-hidden="true" />
        <h2 className="text-base font-bold">Visitas desta landing</h2>
        {metrics && metrics.unique > 0 && (
          <span className="text-xs text-muted-foreground">
            ({metrics.unique} visitante{metrics.unique > 1 ? 's' : ''} único
            {metrics.unique > 1 ? 's' : ''})
          </span>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={() => void load()}
          disabled={loading}
          aria-label="Recarregar métricas de visitas"
        >
          <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} aria-hidden="true" />
        </Button>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Visitas registradas na página publicada (dedupe por sessão do navegador).
      </p>

      {loading ? (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      ) : error ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
          <p className="text-sm text-destructive">{error}</p>
          <Button size="sm" variant="outline" onClick={() => void load()}>
            Tentar novamente
          </Button>
        </div>
      ) : everythingZero ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Nenhuma visita registrada ainda — a métrica aparece aqui assim que alguém abrir a landing
          publicada.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Totais */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {totalCards.map((c) => (
              <div
                key={c.label}
                className="rounded-xl border border-border/80 bg-background p-3 text-center"
              >
                <p className="text-2xl font-black leading-none">{c.value}</p>
                <p className="mt-1 text-[11px] font-medium text-muted-foreground">{c.label}</p>
              </div>
            ))}
          </div>

          {/* Leads */}
          <div className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
            <UserPlus className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <p className="text-sm">
              <span className="font-bold">{metrics?.leads ?? 0}</span> lead
              {(metrics?.leads ?? 0) === 1 ? '' : 's'} capturado
              {(metrics?.leads ?? 0) === 1 ? '' : 's'} nesta landing
            </p>
          </div>

          {/* Série diária */}
          {(metrics?.daily?.length ?? 0) > 0 && (
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.daily} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatDayLabel}
                    tick={{ fontSize: 11 }}
                    stroke="var(--muted-foreground)"
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11 }}
                    stroke="var(--muted-foreground)"
                  />
                  <Tooltip
                    labelFormatter={(l) => `Dia ${formatDayLabel(String(l))}`}
                    formatter={(v) => [`${v}`, 'Visitas']}
                  />
                  <Bar dataKey="count" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Visitas recentes */}
          {(metrics?.recent?.length ?? 0) > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Visitas recentes
              </p>
              <ul className="divide-y divide-border/60 rounded-xl border border-border/80">
                {metrics.recent.slice(0, 8).map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="truncate font-mono text-[11px] text-muted-foreground">
                      sessão {v.session_id.slice(0, 8)}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatDateTime(v.created)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
