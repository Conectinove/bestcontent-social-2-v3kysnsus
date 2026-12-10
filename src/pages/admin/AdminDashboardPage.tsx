import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CreditCard, Layers, RefreshCw, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/hooks/use-toast'
import { getAdminDashboardMetrics } from '@/services/admin-dashboard-metrics'
import type { AdminDashboardMetrics } from '@/services/admin-dashboard-metrics'
import { AdminDashboardMetrics as AdminMetricsCards } from '@/components/admin/AdminDashboardMetrics'

/**
 * Dashboard admin (/app/admin) — página inicial do painel admin do MidiaViva.
 * Exibe métricas consolidadas do portal (rota /backend/v1/admin/metrics) e
 * atalhos para as seções admin já existentes (pagamentos, planos, usuários).
 */
export default function AdminDashboardPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadMetrics = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      setError(null)
      try {
        setMetrics(await getAdminDashboardMetrics(30))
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
    [toast],
  )

  useEffect(() => {
    loadMetrics()
  }, [loadMetrics])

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

        <AdminMetricsCards
          metrics={metrics}
          loading={loading}
          error={error}
          onRetry={() => loadMetrics()}
        />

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
          Métricas consolidadas de todos os usuários — nenhum dado pessoal é exibido aqui.
        </p>
      </div>
    </div>
  )
}
