/**
 * Painel "Meu Conteúdo" — métricas do usuário logado (MidiaViva v0.0.449).
 * Totais (criados/publicados/agendados), por rede (inclui TikTok manual) e
 * evolução mensal. Fonte: serviço content-metrics (coleção posts, filtro user).
 */
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, Instagram, Facebook, Music2, RefreshCw, ImagePlus } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/context/AuthContext'
import {
  getContentMetrics,
  type ContentMetrics as ContentMetricsData,
  type ContentMetricsPeriod,
} from '@/services/content-metrics'
import { cn } from '@/lib/utils'
import { ContentMetricsCharts } from '@/components/content-metrics/ContentMetricsCharts'

const NETWORK_META: Record<string, { label: string; icon: typeof Instagram; tint: string }> = {
  instagram: { label: 'Instagram', icon: Instagram, tint: 'text-pink-500' },
  facebook: { label: 'Facebook', icon: Facebook, tint: 'text-blue-500' },
  tiktok: { label: 'TikTok (manual)', icon: Music2, tint: 'text-foreground' },
  linkedin: { label: 'LinkedIn', icon: BarChart3, tint: 'text-sky-600' },
  x: { label: 'X / Twitter', icon: BarChart3, tint: 'text-foreground' },
}

function networkMeta(key: string) {
  return (
    NETWORK_META[key] || {
      label: key.charAt(0).toUpperCase() + key.slice(1) || 'Outras',
      icon: BarChart3,
      tint: 'text-muted-foreground',
    }
  )
}

export default function ContentMetricsPage() {
  const { user } = useAuth()
  const [metrics, setMetrics] = useState<ContentMetricsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<ContentMetricsPeriod>('tudo')

  const load = useCallback(
    async (p: ContentMetricsPeriod) => {
      if (!user?.id) return
      setLoading(true)
      try {
        const data = await getContentMetrics(undefined, p)
        setMetrics(data)
      } finally {
        setLoading(false)
      }
    },
    [user?.id],
  )

  useEffect(() => {
    load(period)
  }, [load, period])

  const handlePeriodChange = (p: ContentMetricsPeriod) => {
    if (p === period) return
    setPeriod(p)
  }

  const totals = metrics?.totals || { total: 0, published: 0, scheduled: 0, draft: 0 }
  const evolution = metrics?.evolution || []

  return (
    <div className="space-y-6 animate-fade-in p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="page-title flex items-center gap-2">
            Meu Conteúdo <BarChart3 className="w-6 h-6 text-primary" />
          </h1>
          <p className="page-description">
            Totais, por rede e evolução do SEU conteúdo (sem leitura de dados de outros usuários).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => load(period)}
            className="gap-2 rounded-xl"
          >
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} /> Atualizar
          </Button>
          <Button
            asChild
            size="sm"
            className="gap-2 rounded-xl bg-primary hover:bg-primary/90 text-white"
          >
            <Link to="/app/criar">
              <ImagePlus className="w-4 h-4" /> Criar conteúdo
            </Link>
          </Button>
        </div>
      </div>

      {/* Totais */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Posts criados', value: totals.total, hint: 'Total no período' },
          { label: 'Publicados', value: totals.published, hint: 'Publicados nas redes' },
          { label: 'Agendados', value: totals.scheduled, hint: 'Na fila do calendário' },
          { label: 'Em rascunho/revisão', value: totals.draft, hint: 'Ainda não publicados' },
        ].map((c) => (
          <Card key={c.label} className="border-border/70">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{c.label}</p>
              {loading ? (
                <Skeleton className="h-8 w-16 mt-1" />
              ) : (
                <p className="text-2xl font-bold mt-1">{c.value}</p>
              )}
              <p className="text-[11px] text-muted-foreground/70 mt-0.5">{c.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Por rede */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" /> Por rede
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(metrics?.byNetwork || []).map((n) => {
            const meta = networkMeta(n.network)
            const Icon = meta.icon
            const share = n.total > 0 ? Math.round((n.published / n.total) * 100) : 0
            return (
              <div
                key={n.network}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border/60 bg-muted/30"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={cn('w-4 h-4 shrink-0', meta.tint)} />
                  <span className="text-sm font-medium truncate">{meta.label}</span>
                </div>
                <div className="flex items-center gap-4 text-xs text-muted-foreground shrink-0">
                  <span>{n.total} posts</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    {n.published} publicados
                  </span>
                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                    {n.scheduled} agendados
                  </span>
                  <span className="hidden sm:inline w-14 text-right">{share}% pub.</span>
                </div>
              </div>
            )
          })}
          {!loading && (metrics?.byNetwork || []).every((n) => n.total === 0) && (
            <p className="text-sm text-muted-foreground p-3">
              Nenhum post ainda — crie um conteúdo para ver as métricas aqui.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Gráficos: evolução temporal e comparação por rede (com período) */}
      <ContentMetricsCharts
        evolution={evolution}
        byNetwork={metrics?.byNetwork || []}
        loading={loading}
        period={period}
        onPeriodChange={handlePeriodChange}
      />

      {/* Evolução mensal (últimos 6 meses) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" /> Evolução (últimos 6 meses)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-6 gap-2">
            {evolution.map((p) => (
              <div key={p.label} className="flex flex-col items-center gap-1 min-w-0">
                <span className="text-[10px] text-muted-foreground truncate">{p.label}</span>
                <span className="text-sm font-bold">{p.posts + p.published}</span>
                <span className="text-[10px] text-muted-foreground">{p.published} publ.</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            Total = posts criados no mês (publicados + agendados + rascunhos).
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
