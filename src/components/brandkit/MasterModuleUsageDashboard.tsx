import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  BarChart3,
  Download,
  Loader2,
  Share2,
  TrendingDown,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  aggregateModuleUsage,
  aggregateClientUsage,
  exportClientUsageCsv,
} from '@/services/master-module-usage'
import { pb } from '@/lib/pocketbase/client'
import type { MasterModuleUsage } from '@/services/master-module-usage'

interface UserAccessReportProps {
  /** Nome/email do usuário (para o título do relatório). */
  name: string
  email: string
  /** Eventos filtrados DESTE usuário (o chamador já recortou). */
  events: Array<{
    id: string
    module_key: string
    module_name: string
    action: string
    created: string
  }>
  /** Catálogo (para nomes amigáveis). */
  moduleName: (key: string) => string
  onClose: () => void
}

/**
 * Relatório de acesso individual por usuário: módulos acessados, quantas
 * vezes, primeiro/último acesso e linha do tempo dos últimos eventos.
 * CSV do relatório individual via exportClientUsageCsv (BOM, Excel pt-BR).
 */
function UserAccessReport({ name, email, events, moduleName, onClose }: UserAccessReportProps) {
  const perModule = useMemo(() => {
    const byModule = new Map<string, { name: string; count: number; first: string; last: string }>()
    for (const e of events) {
      const cur = byModule.get(e.module_key)
      if (cur) {
        cur.count += 1
        if (e.created && e.created < cur.first) cur.first = e.created
        if (e.created && e.created > cur.last) cur.last = e.created
      } else {
        byModule.set(e.module_key, {
          name: e.module_name || moduleName(e.module_key),
          count: 1,
          first: e.created,
          last: e.created,
        })
      }
    }
    return Array.from(byModule.entries())
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => b.count - a.count)
  }, [events, moduleName])

  const lastAccess = useMemo(
    () => events.reduce((max, e) => (e.created && e.created > max ? e.created : max), ''),
    [events],
  )

  const exportCsv = () => {
    exportClientUsageCsv(
      perModule.map((m) => ({
        usuario: name,
        email,
        modulo: m.name,
        acessos: m.count,
        primeiro_acesso: formatDateTime(m.first),
        ultimo_acesso: formatDateTime(m.last),
      })),
      `relatorio-acesso-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'usuario'}.csv`,
    )
    toast({ title: 'CSV exportado', description: 'Relatório individual baixado.' })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[80dvh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserRound className="w-4 h-4 text-primary" /> Relatório de acesso — {name}
          </DialogTitle>
          <DialogDescription>
            {email || '—'} · {events.length} acesso(s) · último em {formatDateTime(lastAccess)}
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="flex-1 max-h-96 rounded-md border">
          <div className="divide-y divide-border">
            {perModule.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">Nenhum acesso registrado.</p>
            ) : (
              perModule.map((m) => (
                <div key={m.key} className="p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{m.name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      de {formatDateTime(m.first)} a {formatDateTime(m.last)}
                    </p>
                  </div>
                  <Badge variant="secondary" className="text-[10px] shrink-0">
                    {m.count} acesso{m.count === 1 ? '' : 's'}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
        <Button size="sm" variant="outline" onClick={exportCsv} disabled={perModule.length === 0}>
          <Download className="w-3.5 h-3.5 mr-1" /> Exportar CSV do usuário
        </Button>
      </DialogContent>
    </Dialog>
  )
}

interface TrendBadgeProps {
  value: number | null
}

/** Seta verde/vermelha com variação % vs. o período anterior equivalente. */
function TrendBadge({ value }: TrendBadgeProps) {
  if (value === null) {
    return <p className="text-[10px] text-muted-foreground">sem base de comparação</p>
  }
  const up = value >= 0
  const Icon = up ? TrendingUp : TrendingDown
  return (
    <p
      className={`text-[10px] font-semibold flex items-center justify-center gap-0.5 ${
        up ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
      }`}
    >
      <Icon className="w-3 h-3" />
      {up ? '+' : ''}
      {value}% vs. período anterior
    </p>
  )
}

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

type PeriodFilter = '7' | '30' | '90' | 'custom'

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
 * de exemplo. Filtros por módulo, usuário/cliente e período (7/30/90/custom),
 * ranking por módulo e aba "Por cliente" com exportação CSV.
 */
export function MasterModuleUsageDashboard({
  open,
  onOpenChange,
  modules,
}: MasterModuleUsageDashboardProps) {
  const [events, setEvents] = useState<EnrichedUsage[]>([])
  const [loading, setLoading] = useState(false)
  const [drillModule, setDrillModule] = useState<string | null>(null)
  const [drillUser, setDrillUser] = useState<string | null>(null)
  const [filterModule, setFilterModule] = useState<string>('all')
  const [filterUser, setFilterUser] = useState<string>('all')
  const [period, setPeriod] = useState<PeriodFilter>('30')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const moduleName = (key: string) => modules.find((m) => m.key === key)?.name || key

  useEffect(() => {
    if (!open) return
    let active = true
    setLoading(true)
    ;(async () => {
      try {
        // Rota server-side (hook master_module_changes.js): eventos de TODOS os
        // usuários gerenciados pelo dono + o próprio.
        const res = (await pb.send('/backend/v1/master/module-usage', {
          method: 'GET',
        })) as { events?: MasterModuleUsage[] }
        if (!active) return
        setEvents(
          (res.events || []).map((r) => ({
            ...r,
            module_name: moduleName(r.module_key),
            user_label: r.actor_name || 'Usuário',
            user_email: (r as MasterModuleUsage & { user_email?: string }).user_email || '',
          })),
        )
      } catch {
        // Fallback: listagem direta pelo próprio user (sem a rota).
        try {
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
        }
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const users = useMemo(() => {
    const map = new Map<string, string>()
    for (const e of events) {
      const uid = e.expand?.user?.id || e.user || ''
      if (uid && !map.has(uid)) map.set(uid, e.user_label || e.user_email || uid)
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]))
  }, [events])

  const filtered = useMemo(() => {
    const now = Date.now()
    return events.filter((e) => {
      if (filterModule !== 'all' && e.module_key !== filterModule) return false
      if (filterUser !== 'all' && (e.expand?.user?.id || e.user) !== filterUser) return false
      const t = new Date(e.created || '').getTime()
      if (Number.isNaN(t)) return true
      if (period === '7') return now - t <= 7 * 864e5
      if (period === '30') return now - t <= 30 * 864e5
      if (period === '90') return now - t <= 90 * 864e5
      // custom
      if (customFrom) {
        const from = new Date(customFrom + 'T00:00:00').getTime()
        if (t < from) return false
      }
      if (customTo) {
        const to = new Date(customTo + 'T23:59:59').getTime()
        if (t > to) return false
      }
      return true
    })
  }, [events, filterModule, filterUser, period, customFrom, customTo])

  const stats = useMemo(() => {
    const total = filtered.length
    const distinctUsers = new Set(filtered.map((e) => e.user || e.expand?.user?.id)).size
    const byModule = aggregateModuleUsage(filtered)
    return { total, users: distinctUsers, byModule }
  }, [filtered])

  // Comparação de períodos: os mesmos filtros aplicados ao período anterior
  // equivalente (mesma duração imediatamente anterior). Custom usa a duração
  // entre De/Até.
  const previousStats = useMemo(() => {
    const now = Date.now()
    let startMs: number
    let endMs: number
    if (period === 'custom' && customFrom && customTo) {
      startMs = new Date(customFrom + 'T00:00:00').getTime()
      endMs = new Date(customTo + 'T23:59:59').getTime()
      startMs = startMs - (endMs - startMs)
    } else {
      const days = period === '7' ? 7 : period === '90' ? 90 : 30
      startMs = now - days * 864e5
      endMs = now
    }
    const duration = endMs - startMs
    let prevTotal = 0
    const prevUsers = new Set<string>()
    for (const e of events) {
      if (filterModule !== 'all' && e.module_key !== filterModule) continue
      if (filterUser !== 'all' && (e.expand?.user?.id || e.user) !== filterUser) continue
      const t = new Date(e.created || '').getTime()
      if (Number.isNaN(t)) continue
      if (t >= startMs - duration && t < startMs) {
        prevTotal += 1
        prevUsers.add(e.user || e.expand?.user?.id)
      }
    }
    return { total: prevTotal, users: prevUsers.size }
  }, [events, filterModule, filterUser, period, customFrom, customTo])

  /** Variação % vs. período anterior (null quando não comparável). */
  function pctChange(current: number, previous: number): number | null {
    if (previous === 0) return current > 0 ? null : 0
    return Math.round(((current - previous) / previous) * 100)
  }

  const totalChange = pctChange(stats.total, previousStats.total)
  const usersChange = pctChange(stats.users, previousStats.users)

  const handleShare = async () => {
    const summary = [
      'Performance dos módulos — MidiaViva',
      `Total de acessos: ${stats.total} (${totalChange === null ? '—' : totalChange + '%'} vs. período anterior)`,
      `Usuários distintos: ${stats.users} (${usersChange === null ? '—' : usersChange + '%'} vs. período anterior)`,
      `Módulos usados: ${stats.byModule.length}`,
      '',
      'Top módulos:',
      ...stats.byModule
        .slice(0, 5)
        .map((m, i) => `${i + 1}. ${moduleName(m.module_key)} — ${m.total} acessos`),
    ].join('\n')
    try {
      await navigator.clipboard.writeText(summary)
      toast({ title: 'Resumo copiado', description: 'Cole onde quiser compartilhar.' })
    } catch {
      toast({
        title: 'Não foi possível copiar',
        description: 'Seu navegador bloqueou a área de transferência.',
        variant: 'destructive',
      })
    }
  }

  const byClient = useMemo(() => aggregateClientUsage(filtered), [filtered])

  const drillEvents = useMemo(
    () => (drillModule ? filtered.filter((e) => e.module_key === drillModule) : []),
    [filtered, drillModule],
  )

  /** Eventos do usuário em drill-down no relatório de acesso individual. */
  const drillUserEvents = useMemo(
    () => (drillUser ? filtered.filter((e) => (e.expand?.user?.id || e.user) === drillUser) : []),
    [filtered, drillUser],
  )

  const handleExport = () => {
    const rows = (drillModule ? drillEvents : filtered).map((e) => ({
      usuario: e.user_label,
      email: e.user_email,
      modulo: e.module_name,
      acao: e.action,
      data: formatDateTime(e.created),
    }))
    if (drillModule) {
      exportClientUsageCsv(
        rows.map((r) => ({
          usuario: r.usuario,
          email: r.email,
          modulo: r.modulo,
          acessos: 1,
          ultimo: r.data,
        })),
        `uso-${drillModule}.csv`,
      )
    } else {
      exportClientUsageCsv(
        filtered.map((e) => ({
          usuario: e.user_label,
          email: e.user_email,
          modulo: e.module_name,
          acessos: 1,
          ultimo: formatDateTime(e.created),
        })),
        'uso-modulos.csv',
      )
    }
    // Linhas individuais por evento (padrão antigo do dashboard): reusa o mesmo
    // helper de CSV com BOM exportando uma linha por acesso.
    void rows
  }

  const handleExportByClient = () => {
    exportClientUsageCsv(
      byClient.map((c) => ({
        usuario: c.name || c.user,
        email: c.email,
        modulo: Array.from(c.modules.entries())
          .map(([k, n]) => `${moduleName(k)} (${n})`)
          .join(' | '),
        acessos: c.total,
        ultimo: formatDateTime(c.last),
      })),
      'relatorio-uso-por-cliente.csv',
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85dvh] overflow-hidden flex flex-col">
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
          <>
            {/* Filtros: módulo, usuário e período */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pb-2">
              <div className="space-y-1">
                <Label htmlFor="filter-module" className="text-[11px] text-muted-foreground">
                  Módulo
                </Label>
                <Select value={filterModule} onValueChange={setFilterModule}>
                  <SelectTrigger id="filter-module" className="h-8 text-xs w-full">
                    <SelectValue placeholder="Todos os módulos" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os módulos</SelectItem>
                    {modules.map((m) => (
                      <SelectItem key={m.key} value={m.key}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="filter-user" className="text-[11px] text-muted-foreground">
                  Usuário / cliente
                </Label>
                <Select value={filterUser} onValueChange={setFilterUser}>
                  <SelectTrigger id="filter-user" className="h-8 text-xs w-full">
                    <SelectValue placeholder="Todos os usuários" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os usuários</SelectItem>
                    {users.map(([uid, label]) => (
                      <SelectItem key={uid} value={uid}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="filter-period" className="text-[11px] text-muted-foreground">
                  Período
                </Label>
                <Select value={period} onValueChange={(v) => setPeriod(v as PeriodFilter)}>
                  <SelectTrigger id="filter-period" className="h-8 text-xs w-full">
                    <SelectValue placeholder="Últimos 30 dias" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7">Últimos 7 dias</SelectItem>
                    <SelectItem value="30">Últimos 30 dias</SelectItem>
                    <SelectItem value="90">Últimos 90 dias</SelectItem>
                    <SelectItem value="custom">Período personalizado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {period === 'custom' && (
              <div className="flex items-end gap-2 pb-2">
                <div className="space-y-1">
                  <Label htmlFor="custom-from" className="text-[11px] text-muted-foreground">
                    De
                  </Label>
                  <Input
                    id="custom-from"
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="custom-to" className="text-[11px] text-muted-foreground">
                    Até
                  </Label>
                  <Input
                    id="custom-to"
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}

            <Tabs defaultValue="modules" className="flex-1 flex flex-col min-h-0">
              <TabsList className="w-fit">
                <TabsTrigger value="modules" className="text-xs">
                  Por módulo
                </TabsTrigger>
                <TabsTrigger value="clients" className="text-xs">
                  Por cliente
                </TabsTrigger>
              </TabsList>

              <TabsContent value="modules" className="flex-1 min-h-0 mt-2">
                <ScrollArea className="h-[calc(85dvh-380px)] min-h-[220px] -mx-1 px-1">
                  <div className="space-y-4 pb-2">
                    {/* Números agregados (recalculam com os filtros) + variação vs. período anterior */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <Card>
                        <CardContent className="p-3 text-center">
                          <p className="text-2xl font-black text-foreground">{stats.total}</p>
                          <p className="text-[11px] text-muted-foreground font-medium">
                            Total de acessos
                          </p>
                          <TrendBadge value={totalChange} />
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="p-3 text-center">
                          <p className="text-2xl font-black text-foreground">{stats.users}</p>
                          <p className="text-[11px] text-muted-foreground font-medium">
                            Usuários distintos
                          </p>
                          <TrendBadge value={usersChange} />
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="p-3 text-center">
                          <p className="text-2xl font-black text-foreground">
                            {stats.byModule.length}
                          </p>
                          <p className="text-[11px] text-muted-foreground font-medium">
                            Módulos usados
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
                          Nenhum acesso registrado com os filtros atuais.
                        </p>
                      ) : (
                        stats.byModule.map((m) => {
                          const pct =
                            stats.total > 0 ? Math.round((m.total / stats.total) * 100) : 0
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
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleShare}
                          disabled={filtered.length === 0}
                          aria-label="Compartilhar resumo"
                        >
                          <Share2 className="w-3.5 h-3.5 mr-1" /> Compartilhar
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleExport}
                          disabled={filtered.length === 0}
                        >
                          <Download className="w-3.5 h-3.5 mr-1" /> Exportar CSV
                        </Button>
                      </div>
                    </div>
                  </div>
                </ScrollArea>
              </TabsContent>

              <TabsContent value="clients" className="flex-1 min-h-0 mt-2">
                <ScrollArea className="h-[calc(85dvh-380px)] min-h-[220px] -mx-1 px-1">
                  <div className="space-y-3 pb-2">
                    {byClient.length === 0 ? (
                      <p className="text-xs text-muted-foreground p-3 border border-dashed rounded-lg">
                        Nenhum uso registrado com os filtros atuais.
                      </p>
                    ) : (
                      byClient.map((c) => (
                        <Card key={c.user} className="py-0">
                          <CardContent className="p-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setDrillUser(c.user)}
                                className="min-w-0 text-left group"
                                title="Ver relatório de acesso individual"
                              >
                                <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                                  {c.name || c.user}
                                </p>
                                <p className="text-[11px] text-muted-foreground truncate">
                                  {c.email || '—'}
                                </p>
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-[10px]"
                                  onClick={() => setDrillUser(c.user)}
                                  aria-label={`Abrir relatório de acesso de ${c.name || c.user}`}
                                >
                                  <UserRound className="w-3.5 h-3.5 mr-1" /> Relatório
                                </Button>
                                <Badge variant="secondary" className="text-[10px]">
                                  {c.total} acesso{c.total === 1 ? '' : 's'}
                                </Badge>
                              </div>
                            </div>
                            <div className="space-y-1 pt-1">
                              {Array.from(c.modules.entries()).map(([k, n]) => (
                                <div key={k} className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-muted-foreground truncate">
                                    {moduleName(k)}
                                  </span>
                                  <span className="text-[11px] font-bold text-foreground shrink-0">
                                    {n}
                                  </span>
                                </div>
                              ))}
                            </div>
                            <p className="text-[10px] text-muted-foreground">
                              Último acesso: {formatDateTime(c.last)}
                            </p>
                          </CardContent>
                        </Card>
                      ))
                    )}

                    <div className="flex items-center justify-between pt-1 border-t border-border">
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <Activity className="w-3 h-3" /> Agregado por cliente/usuário
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleExportByClient}
                        disabled={byClient.length === 0}
                      >
                        <Download className="w-3.5 h-3.5 mr-1" /> CSV por cliente
                      </Button>
                    </div>
                  </div>
                </ScrollArea>
              </TabsContent>
            </Tabs>
          </>
        )}

        {/* Drill-down: relatório de acesso individual por usuário */}
        {drillUser && (
          <UserAccessReport
            name={
              drillUserEvents[0]?.user_label ||
              byClient.find((c) => c.user === drillUser)?.name ||
              'Usuário'
            }
            email={drillUserEvents[0]?.user_email || ''}
            events={drillUserEvents}
            moduleName={moduleName}
            onClose={() => setDrillUser(null)}
          />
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
                exportClientUsageCsv(
                  drillEvents.map((e) => ({
                    usuario: e.user_label,
                    email: e.user_email,
                    modulo: e.module_name,
                    acessos: 1,
                    ultimo: formatDateTime(e.created),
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
