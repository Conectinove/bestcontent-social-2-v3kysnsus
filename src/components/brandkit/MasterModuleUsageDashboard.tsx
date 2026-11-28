import { useEffect, useMemo, useState } from 'react'
import { Activity, BarChart3, Download, Loader2, Users } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { aggregateModuleUsage, exportUsageCsv } from '@/services/master-module-usage'
import type { MasterModuleUsage } from '@/services/master-module-usage'

interface MasterModuleUsageDashboardProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Catálogo atual (para nomes amigáveis dos módulos). */
  modules: Array<{ key: string; name: string }>
}

interface EnrichedUsage extends MasterModuleUsage {
  module_name: string
  user_label: string
  user_email: string
}

/** Formata data ISO no padrão pt-BR curto com hora. */
function formatDateTime(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Dashboard de performance + relatório de uso por módulo do Controle Global.
 * Todos os números derivam de eventos reais (master_module_usage) — sem dados
 * de exemplo. Drill-down por módulo com exportação CSV.
 */
export function MasterModuleUsageDashboard({
  open,
  onOpenChange,
  modules,
}: MasterModuleUsageDashboardProps) {
  const [events, setEvents] = useState<EnrichedUsage[]>([])
  const [loading, setLoading] = useState(false)
  const [drillModule, setDrillModule] = useState<string | null>(null)

  const moduleName = (key: string) => modules.find((m) => m.key === key)?.name || key

  useEffect(() => {
    if (!open) return
    let active = true
    setLoading(true)
    ;(async () => {
      try {
        const pb = (await import('@/lib/pocketbase/client')).default
        const rows = await pb.collection('master_module_usage').getFullList<MasterModuleUsage>({
          filter: `user = "${pb.authStore.record?.id}"`,
          sort: '-created',
          expand: 'user',
        })
        if (!active) return
        setEvents(
          rows.map((r) => ({
            ...r,
            module_name: moduleName(r.module_key),
            user_label: r.expand?.user?.name || r.actor_name || 'Usuário',
            user_email: r.expand?.user?.email || '',
          })),
        )
      } catch (err) {
        console.warn('[UsageDashboard] Erro ao carregar eventos:', err)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const stats = useMemo(() => {
    const total = events.length
    const users = new Set(events.map((e) => e.user || e.expand?.user?.id)).size
    const byModule = aggregateModuleUsage(events)
    // Janelas de tempo: 7 e 30 dias.
    const now = Date.now()
    const in7 = events.filter((e) => now - new Date(e.created || '').getTime() <= 7 * 864e5).length
    const in30 = events.filter(
      (e) => now - new Date(e.created || '').getTime() <= 30 * 864e5,
    ).length
    return { total, users, byModule, in7, in30 }
  }, [events])

  const drillEvents = useMemo(
    () => (drillModule ? events.filter((e) => e.module_key === drillModule) : []),
    [events, drillModule],
  )

  const handleExport = () => {
    const rows = (drillModule ? drillEvents : events).map((e) => ({
      usuario: e.user_label,
      email: e.user_email,
      modulo: e.module_name,
      acao: e.action,
      data: formatDateTime(e.created),
    }))
    exportUsageCsv(rows, drillModule ? `uso-${drillModule}.csv` : 'uso-modulos.csv')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85dvh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" /> Performance dos módulos
          </DialogTitle>
          <DialogDescription>
            Uso real dos módulos do Controle Global (eventos gravados no banco).
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Carregando métricas…
          </div>
        ) : (
          <ScrollArea className="flex-1 -mx-1 px-1">
            <div className="space-y-4 pb-2">
              {/* Números agregados */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-2xl font-black text-foreground">{stats.total}</p>
                    <p className="text-[11px] text-muted-foreground font-medium">
                      Total de acessos
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-2xl font-black text-foreground">{stats.in30}</p>
                    <p className="text-[11px] text-muted-foreground font-medium">Últimos 30 dias</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-2xl font-black text-foreground">{stats.in7}</p>
                    <p className="text-[11px] text-muted-foreground font-medium">Últimos 7 dias</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-2xl font-black text-foreground">{stats.users}</p>
                    <p className="text-[11px] text-muted-foreground font-medium">
                      Usuários distintos
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Ranking de módulos mais usados */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Módulos mais usados
                </p>
                {stats.byModule.length === 0 ? (
                  <p className="text-xs text-muted-foreground p-3 border border-dashed rounded-lg">
                    Nenhum acesso registrado ainda. Os eventos aparecem aqui assim que os módulos
                    forem abertos.
                  </p>
                ) : (
                  stats.byModule.map((m) => {
                    const pct = stats.total > 0 ? Math.round((m.total / stats.total) * 100) : 0
                    return (
                      <div key={m.module_key} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setDrillModule(m.module_key)}
                            className="text-sm font-semibold text-foreground hover:text-primary transition-colors text-left truncate"
                            title="Ver relatório de uso deste módulo"
                          >
                            {moduleName(m.module_key)}
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Badge variant="secondary" className="text-[10px] gap-1">
                              <Users className="w-3 h-3" /> {m.users.size}
                            </Badge>
                            <span className="text-xs font-bold text-muted-foreground">
                              {m.total} · {pct}%
                            </span>
                          </div>
                        </div>
                        <Progress value={pct} className="h-1.5" />
                        <p className="text-[10px] text-muted-foreground">
                          Último acesso: {formatDateTime(m.last)}
                        </p>
                      </div>
                    )
                  })
                )}
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-border">
                <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Activity className="w-3 h-3" /> Derivado de eventos reais do banco
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleExport}
                  disabled={events.length === 0}
                >
                  <Download className="w-3.5 h-3.5 mr-1" /> Exportar CSV
                </Button>
              </div>
            </div>
          </ScrollArea>
        )}

        {/* Drill-down: relatório de uso de um módulo */}
        <Dialog open={!!drillModule} onOpenChange={(o) => !o && setDrillModule(null)}>
          <DialogContent className="max-w-lg max-h-[80dvh] flex flex-col">
            <DialogHeader>
              <DialogTitle>
                Relatório de uso — {drillModule ? moduleName(drillModule) : ''}
              </DialogTitle>
              <DialogDescription>
                {drillEvents.length} acesso(s) registrado(s) · clique em Exportar CSV para baixar.
              </DialogDescription>
            </DialogHeader>
            <ScrollArea className="flex-1 max-h-96 rounded-md border">
              <div className="divide-y divide-border text-xs">
                {drillEvents.length === 0 ? (
                  <p className="p-4 text-muted-foreground">Nenhum acesso registrado.</p>
                ) : (
                  drillEvents.map((ev) => (
                    <div key={ev.id} className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground truncate">{ev.user_label}</p>
                        <p className="text-muted-foreground truncate">{ev.user_email || '—'}</p>
                      </div>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {formatDateTime(ev.created)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                exportUsageCsv(
                  drillEvents.map((e) => ({
                    usuario: e.user_label,
                    email: e.user_email,
                    modulo: e.module_name,
                    acao: e.action,
                    data: formatDateTime(e.created),
                  })),
                  `uso-${drillModule}.csv`,
                )
              }
              disabled={drillEvents.length === 0}
            >
              <Download className="w-3.5 h-3.5 mr-1" /> Exportar CSV do módulo
            </Button>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  )
}
