import { useState, useEffect, useCallback } from 'react'
import {
  ShieldCheck,
  Sparkles,
  Check,
  Loader2,
  RefreshCw,
  Power,
  Layers,
  BarChart3,
  Calendar,
  Users2,
  GraduationCap,
  Trophy,
  Bell,
  Target,
  Brain,
  Search,
  ExternalLink,
  Plus,
  Upload,
  Pencil,
  Trash2,
  AlertTriangle,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/hooks/use-toast'
import {
  MasterModule,
  MasterModuleCategory,
  listMasterModules,
  toggleMasterModule,
  isSeedModule,
} from '@/services/master-modules'
import { Link } from 'react-router-dom'
import { pb } from '@/lib/pocketbase/client'
import {
  ModuleFormDialog,
  ModuleImportDialog,
  ModuleDeleteDialog,
} from '@/components/brandkit/MasterModuleDialogs'
import { MasterModulePermissionsDialog } from '@/components/brandkit/MasterModulePermissionsDialog'
import { MasterModuleLogsDialog } from '@/components/brandkit/MasterModuleLogsDialog'
import { MasterPlansManager } from '@/components/brandkit/MasterPlanDialogs'
import { MasterModuleUsageDashboard } from '@/components/brandkit/MasterModuleUsageDashboard'
import { MasterModuleNotifySettings } from '@/components/brandkit/MasterModuleNotifySettings'
import { MasterFinanceDialog } from '@/components/brandkit/MasterFinanceDialog'
import { CreatedPagesSection } from '@/components/master/CreatedPagesSection'
import type { MasterModuleWithContent } from '@/services/master-module-content'
import {
  trackModuleAccess,
  loadExternalAnalytics,
  getMasterModuleSettings,
} from '@/services/master-module-usage'
import { History, KeyRound, PackagePlus, TrendingUp, Wallet } from 'lucide-react'

const CATEGORY_LABELS: Record<string, { label: string; icon: typeof Layers; color: string }> = {
  criacao: {
    label: 'Estúdio & Criação com IA',
    icon: Sparkles,
    color: 'text-purple-600 dark:text-purple-400',
  },
  negocio: {
    label: 'Gestão, Vendas & Clientes',
    icon: BarChart3,
    color: 'text-blue-600 dark:text-blue-400',
  },
  engajamento: {
    label: 'Comunidade & Aprendizado',
    icon: Users2,
    color: 'text-emerald-600 dark:text-emerald-400',
  },
  sistema: {
    label: 'Sistema & Comunicação',
    icon: Bell,
    color: 'text-amber-600 dark:text-amber-400',
  },
}

const FEATURE_ICONS: Record<string, typeof Sparkles> = {
  ai_media_studio: Sparkles,
  second_brain: Brain,
  analytics_performance: BarChart3,
  crm_pipeline: Target,
  calendar_scheduler: Calendar,
  client_portal: Users2,
  community: Users2,
  academy: GraduationCap,
  journey_gamification: Trophy,
  notifications_center: Bell,
  ads_manager: Target,
  seo_tools: Search,
}

export function MasterSettingsPanel(_props: { brandId?: string } = {}) {
  const [modules, setModules] = useState<MasterModuleWithContent[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<MasterModule | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [deleting, setDeleting] = useState<MasterModule | null>(null)
  const [permDialogModule, setPermDialogModule] = useState<MasterModule | null>(null)
  const [logsOpen, setLogsOpen] = useState(false)
  const [logsModule, setLogsModule] = useState<{ key: string; title: string } | null>(null)
  const [plansOpen, setPlansOpen] = useState(false)
  const [usageOpen, setUsageOpen] = useState(false)
  const [financeOpen, setFinanceOpen] = useState(false)
  const authUserId = pb.authStore.record?.id || ''

  // Analytics externa (GA4): carrega o gtag.js quando o master configurou um ID.
  useEffect(() => {
    let active = true
    getMasterModuleSettings()
      .then((s) => {
        if (active && s) loadExternalAnalytics(s)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    try {
      const list = await listMasterModules()
      setModules(list)
      setLoadError(list.every((m) => m.id.startsWith('seed_')))
    } catch (err) {
      console.error('Erro ao carregar módulos master:', err)
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleToggle = async (mod: MasterModule, value: boolean) => {
    if (mod.id.startsWith('seed_')) return // fallback offline: nada para persistir
    setTogglingId(mod.id)
    // Otimista: atualiza já, reverte se o banco recusar.
    setModules((prev) => prev.map((m) => (m.id === mod.id ? { ...m, enabled: value } : m)))
    try {
      const updated = await toggleMasterModule(mod.id, value)
      setModules((prev) =>
        prev.map((m) => (m.id === updated.id ? { ...m, enabled: updated.enabled } : m)),
      )
    } catch (err: any) {
      setModules((prev) => prev.map((m) => (m.id === mod.id ? { ...m, enabled: !value } : m)))
      toast({
        title: 'Erro ao salvar o módulo',
        description: err?.message || 'Falha ao persistir o estado no banco.',
        variant: 'destructive',
        action: (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleToggle(mod, value)}
          >
            Tentar novamente
          </Button>
        ),
      })
    } finally {
      setTogglingId(null)
    }
  }

  const handleToggleAll = async (enable: boolean) => {
    const targets = modules.filter((m) => !m.id.startsWith('seed_') && m.enabled !== enable)
    for (const mod of targets) {
      await handleToggle(mod, enable)
    }
    if (targets.length > 0) {
      toast({
        title: enable ? 'Todos os módulos ativados' : 'Todos os módulos desativados',
        description: `${targets.length} ${targets.length === 1 ? 'módulo atualizado' : 'módulos atualizados'} no banco.`,
      })
    }
  }

  const activeCount = modules.filter((m) => m.enabled).length

  if (loading) {
    return (
      <div className="p-12 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
        <span>Carregando preferências do Usuário Master...</span>
      </div>
    )
  }

  const categories: MasterModuleCategory[] = ['criacao', 'negocio', 'engajamento', 'sistema']
  const isFallback = modules.every((m) => m.id.startsWith('seed_'))

  return (
    <div className="space-y-6">
      {/* Header do Painel Master */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-border/80">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-purple-600/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-foreground">Configurações do Usuário Master</h3>
            <Badge
              variant="outline"
              className="text-[10px] border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300 font-semibold"
            >
              Controle Global
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Ative ou suspenda as principais funções e módulos da plataforma. Crie, importe, refine e
            exclua módulos — tudo persistido no banco.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="text-xs font-mono py-1 px-2.5">
            {activeCount} de {modules.length} ativas
          </Badge>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
            className="bg-purple-600 hover:bg-purple-700 text-white font-bold gap-1.5 shadow-sm text-xs h-8"
          >
            <Plus className="w-3.5 h-3.5" />
            Criar módulo
          </Button>
        </div>
      </div>

      {/* Ações em lote + importar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-muted/40 border border-border/70 text-xs">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Power className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          <span>Controles rápidos em massa:</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => handleToggleAll(true)}
            className="text-xs h-7 px-2.5 hover:bg-purple-500/10 hover:text-purple-600"
          >
            Ativar Todas
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => handleToggleAll(false)}
            className="text-xs h-7 px-2.5 text-muted-foreground hover:text-destructive"
          >
            Desativar Todas
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setImportOpen(true)}
            className="text-xs h-7 px-2.5 text-muted-foreground hover:text-purple-600"
          >
            <Upload className="w-3 h-3 mr-1" />
            Importar
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setLogsModule(null)
              setLogsOpen(true)
            }}
            className="text-xs h-7 px-2.5 text-muted-foreground hover:text-purple-600"
          >
            <History className="w-3 h-3 mr-1" />
            Histórico
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPlansOpen(true)}
            className="text-xs h-7 px-2.5 text-muted-foreground hover:text-purple-600"
          >
            <PackagePlus className="w-3 h-3 mr-1" />
            Planos
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setUsageOpen(true)}
            className="text-xs h-7 px-2.5 text-muted-foreground hover:text-purple-600"
          >
            <TrendingUp className="w-3 h-3 mr-1" />
            Performance
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setFinanceOpen(true)}
            className="text-xs h-7 px-2.5 text-muted-foreground hover:text-purple-600"
          >
            <Wallet className="w-3 h-3 mr-1" />
            Financeiro
          </Button>
        </div>
      </div>

      {(loadError || isFallback) && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
          <span className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            Não foi possível carregar o catálogo do banco — exibindo os 12 módulos padrão. Os
            toggles não serão salvos até a conexão voltar.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-6 px-2 text-xs"
            onClick={load}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Páginas criadas com conteúdo importado (embed/html/json) — 0152 */}
      <CreatedPagesSection modules={modules} onChanged={load} />

      {/* Lista de módulos agrupados por categoria */}
      <div className="space-y-6">
        {categories.map((catKey) => {
          const catMeta = CATEGORY_LABELS[catKey]
          if (!catMeta) return null
          const CatIcon = catMeta.icon
          const items = modules.filter((m) => m.category === catKey)
          if (items.length === 0) return null

          return (
            <div key={catKey} className="space-y-3">
              <div className="flex items-center gap-2">
                <CatIcon className={`w-4 h-4 ${catMeta.color}`} />
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {catMeta.label}
                </h4>
                <div className="flex-1 border-b border-border/60" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {items.map((feat) => {
                  const Icon = FEATURE_ICONS[feat.key] || Sparkles
                  const isEnabled = feat.enabled
                  const isSeed = isSeedModule(feat)

                  return (
                    <Card
                      key={feat.id}
                      className={`border transition-all duration-200 rounded-xl overflow-hidden ${
                        isEnabled
                          ? 'border-purple-500/30 bg-card hover:border-purple-500/60 shadow-sm'
                          : 'border-border/60 bg-muted/20 opacity-75'
                      }`}
                    >
                      <CardContent className="p-4 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                              isEnabled
                                ? 'bg-purple-600/10 text-purple-600 dark:text-purple-400 border border-purple-500/20'
                                : 'bg-muted text-muted-foreground border border-border/80'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>

                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-foreground">
                                {feat.title}
                              </span>
                              {feat.badge && (
                                <Badge
                                  variant="outline"
                                  className="text-[9px] px-1.5 py-0 border-purple-500/30 text-purple-600 dark:text-purple-400"
                                >
                                  {feat.badge}
                                </Badge>
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-2">
                              {feat.description}
                            </p>

                            <div className="flex items-center gap-3 flex-wrap pt-1">
                              {feat.link && (
                                <Link
                                  to={feat.link}
                                  className="inline-flex items-center gap-1 text-[10px] font-medium text-purple-600 dark:text-purple-400 hover:underline"
                                >
                                  <span>Abrir módulo</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </Link>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditing(feat)
                                  setFormOpen(true)
                                }}
                                className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground hover:text-purple-600 dark:hover:text-purple-400"
                                aria-label={`Refinar módulo ${feat.title}`}
                              >
                                <Pencil className="w-2.5 h-2.5" />
                                <span>Refinar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPermDialogModule(feat)}
                                className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground hover:text-purple-600 dark:hover:text-purple-400"
                                aria-label={`Permissões por usuário do módulo ${feat.title}`}
                              >
                                <KeyRound className="w-2.5 h-2.5" />
                                <span>Permissões</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setLogsModule({ key: feat.key, title: feat.title })
                                  setLogsOpen(true)
                                }}
                                className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground hover:text-purple-600 dark:hover:text-purple-400"
                                aria-label={`Histórico de alterações do módulo ${feat.title}`}
                              >
                                <History className="w-2.5 h-2.5" />
                                <span>Histórico</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleting(feat)}
                                className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                                  isSeed
                                    ? 'text-muted-foreground/50 hover:text-destructive/80'
                                    : 'text-muted-foreground hover:text-destructive'
                                }`}
                                aria-label={`Excluir módulo ${feat.title}`}
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                                <span>Excluir</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 pt-0.5">
                          <Switch
                            checked={isEnabled}
                            disabled={togglingId === feat.id || feat.id.startsWith('seed_')}
                            onCheckedChange={(checked) => handleToggle(feat, checked)}
                            aria-label={`Ativar ${feat.title}`}
                          />
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {/* Footer */}
      <div className="pt-4 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Todas as alterações — ligar/desligar, criar, importar, refinar e excluir — são gravadas
          diretamente no banco.
        </p>
        <Button
          type="button"
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
          className="bg-purple-600 hover:bg-purple-700 text-white font-bold gap-1.5 shadow-sm text-xs h-9 px-4 w-full sm:w-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Criar módulo
        </Button>
      </div>

      <ModuleFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        module={editing}
        onSaved={load}
      />
      <ModuleImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        existing={modules}
        onImported={load}
      />
      <ModuleDeleteDialog
        module={deleting}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        onDeleted={load}
      />
      <MasterModulePermissionsDialog
        open={!!permDialogModule}
        onOpenChange={(open) => {
          if (!open) setPermDialogModule(null)
        }}
        module={permDialogModule}
      />
      <MasterModuleLogsDialog
        open={logsOpen}
        onOpenChange={setLogsOpen}
        moduleKey={logsModule?.key || null}
        moduleTitle={logsModule?.title || null}
      />
      <MasterPlansManager
        open={plansOpen}
        onOpenChange={setPlansOpen}
        modules={modules}
        ownerId={authUserId}
        onChanged={load}
      />
      <MasterModuleUsageDashboard
        open={usageOpen}
        onOpenChange={setUsageOpen}
        modules={modules.map((m) => ({ key: m.key, name: m.title }))}
      />
      <MasterModuleNotifySettings open={usageOpen} />
      <MasterFinanceDialog
        open={financeOpen}
        onOpenChange={setFinanceOpen}
        masterUserId={authUserId}
      />
    </div>
  )
}
