import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CreditCard,
  FileSpreadsheet,
  FileText,
  Layers,
  Printer,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/hooks/use-toast'
import {
  getAdminDashboardMetrics,
  resolvePresetRange,
  type AdminDashboardMetrics,
  type PeriodPreset,
} from '@/services/admin-dashboard-metrics'
import { AdminDashboardMetrics as AdminMetricsCards } from '@/components/admin/AdminDashboardMetrics'
import { RevenueChart } from '@/components/admin/RevenueChart'
import { NewUsersChart } from '@/components/admin/NewUsersChart'
import { RetentionChart } from '@/components/admin/RetentionChart'
import { RevenueByProduct, type RevenueBreakdown } from '@/components/admin/RevenueByProduct'
import { CancelReasonsBlock } from '@/components/admin/CancelReasonsBlock'
import { ChurnAlertsBlock } from '@/components/admin/ChurnAlertsBlock'
import { PeriodFilterBar } from '@/components/admin/PeriodFilterBar'
import {
  downloadFile,
  metricsToCsv,
  metricsToHtml,
  printMetricsPdf,
} from '@/lib/admin-metrics-export'

/**
 * Dashboard admin (/app/admin) — página inicial do painel admin do MidiaViva.
 * Métricas consolidadas do portal (GET /backend/v1/admin/metrics) com filtro
 * de período, gráfico de receita dos últimos 12 meses, exportações CSV/HTML/PDF
 * (geradas no frontend) e variação vs. mês anterior nos cards comparáveis.
 */
export default function AdminDashboardPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [preset, setPreset] = useState<PeriodPreset>('30d')
  const [customRange, setCustomRange] = useState<{ from: string; to: string } | null>(null)
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const effectiveRange = useMemo(() => {
    if (preset === 'custom') return customRange
    return resolvePresetRange(preset)
  }, [preset, customRange])

  const loadMetrics = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      setError(null)
      try {
        const range = preset === 'custom' ? customRange : resolvePresetRange(preset)
        if (!range?.from || !range?.to) {
          setMetrics(null)
          setError('Escolha as datas inicial e final do período.')
          return
        }
        setMetrics(await getAdminDashboardMetrics(range.from, range.to))
      } catch (err: unknown) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Erro ao carregar métricas.'
        setError(msg)
        if (!silent) {
          toast({
            title: 'Erro nas métricas',
            description: msg,
            variant: 'destructive',
          })
        }
      } finally {
        setLoading(false)
      }
    },
    [preset, customRange, toast],
  )

  useEffect(() => {
    loadMetrics()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, customRange])

  const fileStamp = metrics?.period
    ? `${metrics.period.from}_${metrics.period.to}`
    : new Date().toISOString().slice(0, 10)

  const handleExport = (kind: 'csv' | 'html' | 'pdf') => {
    if (!metrics) {
      toast({
        title: 'Nada para exportar ainda',
        description: 'As métricas do período ainda não carregaram.',
        variant: 'destructive',
      })
      return
    }
    try {
      if (kind === 'csv') {
        downloadFile(
          metricsToCsv(metrics),
          'text/csv;charset=utf-8;',
          `metricas-admin-${fileStamp}.csv`,
        )
      } else if (kind === 'html') {
        downloadFile(
          metricsToHtml(metrics),
          'text/html;charset=utf-8;',
          `metricas-admin-${fileStamp}.html`,
        )
      } else {
        printMetricsPdf(metrics)
      }
    } catch (err: unknown) {
      toast({
        title: 'Falha na exportação',
        description: err instanceof Error ? err.message : 'Erro ao gerar o arquivo.',
        variant: 'destructive',
      })
    }
  }

  const links = [
    {
      to: '/app/admin/pagamentos',
      icon: CreditCard,
      label: 'Pagamentos',
      desc: 'Faturas, analytics, churn e exportações',
    },
    {
      to: '/app/admin/planos',
      icon: Layers,
      label: 'Planos',
      desc: 'Gerenciar planos e ciclos Asaas',
    },
    {
      to: '/app/admin/usuarios',
      icon: ShieldCheck,
      label: 'Usuários',
      desc: 'Cargos e permissões da organização',
    },
  ]

  return (
    <div className="min-h-dvh bg-gradient-to-b from-primary/5 via-background to-background">
      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Dashboard Admin</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Visão geral do portal, {user?.name ? user.name.split(' ')[0] : 'admin'} — métricas
              atualizadas em tempo real do banco.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="rounded-xl text-xs"
            onClick={() => loadMetrics()}
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />{' '}
            Atualizar
          </Button>
        </header>

        <PeriodFilterBar
          preset={preset}
          customRange={customRange}
          loading={loading}
          onPreset={(p) => setPreset(p)}
          onCustom={(r) => {
            setPreset('custom')
            setCustomRange(r)
          }}
          onExport={handleExport}
          exportDisabled={!metrics}
        />

        <AdminMetricsCards
          metrics={metrics}
          loading={loading}
          error={error}
          onRetry={() => loadMetrics()}
        />

        <RevenueChart series={metrics?.monthly || []} loading={loading} />

        <NewUsersChart
          series={(metrics?.monthlyUsers?.length ? metrics.monthlyUsers : metrics?.monthly) || []}
          loading={loading}
        />

        <RetentionChart series={metrics?.monthly || []} loading={loading} />

        <section
          aria-label="Receita por produto e motivos de cancelamento"
          className="grid grid-cols-1 lg:grid-cols-2 gap-4"
        >
          <RevenueByProduct
            items={(metrics?.revenueByProduct as RevenueBreakdown[] | undefined) || []}
            loading={loading}
            period={metrics?.period || null}
          />
          <CancelReasonsBlock
            reasons={metrics?.cancelReasons || []}
            cancelledWithoutReason={metrics?.subscriptions?.cancelledWithoutReason || 0}
            loading={loading}
          />
        </section>

        <ChurnAlertsBlock />

        <section aria-label="Atalhos do painel admin" className="space-y-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
            Seções do painel
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {links.map((l) => (
              <Link key={l.to} to={l.to} className="group block">
                <Card className="rounded-2xl border-border/70 h-full transition group-hover:border-primary/40 group-hover:shadow-sm">
                  <CardContent className="p-4 flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <l.icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold">{l.label}</p>
                      <p className="text-xs text-muted-foreground truncate">{l.desc}</p>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </section>

        <p className="text-[11px] text-muted-foreground">
          Métricas consolidadas de todos os usuários — nenhum dado pessoal é exibido ou exportado
          aqui. Exportações geradas no seu navegador (CSV, HTML e PDF).
        </p>
      </div>
    </div>
  )
}
