/**
 * AI Media Studio (/app/studio) — página refinada:
 * - tema via motor global (useGlobalAppTheme: mesmos temas, escopo,
 *   rede social ativa e applyNetworkAccent do Header — aplicar + persistir)
 * - gerador com abas Geral/Vídeo/Imagem/Áudio/3D, modelo, proporção,
 *   estilo e níveis Padrão (Recomendado)/Ultra/Mega
 * - agente avançado de designer (StudioAgentPanel / studio-agent) fixo à
 *   direita em telas grandes e em Sheet no mobile
 * - galeria com skeleton, estado vazio e erro com retry
 * A geração em si fica em src/services/ai-studio.ts (sem mudança de fluxo).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Boxes,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minimize2,
  Music,
  RefreshCw,
  Send,
  Sparkles,
  Video,
  Wand2,
} from 'lucide-react'
import { useSocial } from '@/context/SocialContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/hooks/use-toast'
import { ASPECT_RATIOS, STUDIO_TABS, useAiMediaStudio } from '@/hooks/useAiMediaStudio'
import { STUDIO_QUALITY_OPTIONS } from '@/services/ai-studio'
import { StudioThemeSwitcher } from '@/components/studio/StudioThemeSwitcher'
import { StudioAgentChatColumn } from '@/components/studio/StudioAgentChatColumn'
import { StudioGallery } from '@/components/studio/StudioGallery'
import { StudioMetricsBlock } from '@/components/studio/StudioMetricsBlock'
import { ScheduleEditModal } from '@/components/studio/ScheduleEditModal'
import { calculateStudioUsageMetrics } from '@/services/studio-metrics'
import { StudioDetailsModal } from '@/components/studio/StudioDetailsModal'
import { StudioShareModal } from '@/components/studio/StudioShareModal'
import { StudioVersionHistoryModal } from '@/components/studio/StudioVersionHistoryModal'
import { generateStudioVariations } from '@/services/studio-collaboration'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { StudioInjectedPrompt } from '@/components/StudioAgentPanel'
import { cn } from '@/lib/utils'
import type { StudioCreationRecord } from '@/services/ai-studio'

const TAB_ICONS: Record<string, React.ReactNode> = {
  geral: <Layers className="h-3.5 w-3.5" />,
  video: <Video className="h-3.5 w-3.5" />,
  image: <ImageIcon className="h-3.5 w-3.5" />,
  audio: <Music className="h-3.5 w-3.5" />,
  '3d': <Boxes className="h-3.5 w-3.5" />,
}

export default function AiMediaStudioPage() {
  const { brands } = useSocial()
  const { user } = useAuth()
  const studio = useAiMediaStudio(brands)
  const { appTheme } = studio

  const [detailsItem, setDetailsItem] = useState<StudioCreationRecord | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const promptRef = useRef<HTMLTextAreaElement | null>(null)

  // Colaboração do Studio: variações, compartilhamento e histórico de versões
  const [shareItem, setShareItem] = useState<StudioCreationRecord | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [historyItem, setHistoryItem] = useState<StudioCreationRecord | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [variationsPendingId, setVariationsPendingId] = useState<string | null>(null)
  // Editar/cancelar agendamento (badge "Agendado" da galeria)
  const [scheduleEditItem, setScheduleEditItem] = useState<StudioCreationRecord | null>(null)
  const [scheduleEditOpen, setScheduleEditOpen] = useState(false)
  const { toast } = useToast()

  // Analytics do Studio — métricas de uso + compartilhamentos (migration 0188/0190)
  const studioMetrics = useMemo(
    () => calculateStudioUsageMetrics(studio.creations),
    [studio.creations],
  )

  const openScheduleEdit = (creation: StudioCreationRecord) => {
    setScheduleEditItem(creation)
    setScheduleEditOpen(true)
  }

  const handleGenerateVariations = async (creation: StudioCreationRecord) => {
    if (!user?.id) return
    setVariationsPendingId(creation.id)
    try {
      await generateStudioVariations(creation)
      studio.reloadCreations()
      toast({
        title: 'Variações geradas!',
        description: 'Novas variações entraram na galeria "Meus materiais".',
      })
    } catch (err) {
      toast({
        title: 'Erro ao gerar variações',
        description: err instanceof Error ? err.message : 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setVariationsPendingId(null)
    }
  }

  const openShare = (creation: StudioCreationRecord) => {
    setShareItem(creation)
    setShareOpen(true)
  }

  const openHistory = (creation: StudioCreationRecord) => {
    setHistoryItem(creation)
    setHistoryOpen(true)
  }

  const agentModelName = studio.selectedModel
    ? `${studio.selectedModel.name} · ${studio.selectedModel.provider}`
    : undefined

  const openDetails = (item: StudioCreationRecord) => {
    setDetailsItem(item)
    setDetailsOpen(true)
  }

  const usePrompt = (p: string) => {
    studio.setPrompt(p)
    setDetailsOpen(false)
    promptRef.current?.focus()
    promptRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const activeQuality = useMemo(
    () => STUDIO_QUALITY_OPTIONS.find((q) => q.id === studio.qualityTier),
    [studio.qualityTier],
  )

  // Foco no prompt ao trocar de aba (acessível, sem roubar foco de selects)
  useEffect(() => {
    promptRef.current?.focus({ preventScroll: true })
  }, [studio.activeTab])

  const maximized = studio.windowMode === 'maximized'

  // Chips do agente preenchem o composer do próprio painel (via injectedPrompt,
  // consumido pelo StudioAgentPanel com onInjectConsumed).
  const [injectedPrompt, setInjectedPrompt] = useState<StudioInjectedPrompt | null>(null)
  const injectAgentPrompt = useCallback((text: string) => {
    setInjectedPrompt({ text, id: Date.now() })
  }, [])
  const consumeInjectedPrompt = useCallback(() => setInjectedPrompt(null), [])

  const qualityGrid = (
    <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Nível de qualidade">
      {STUDIO_QUALITY_OPTIONS.map((q) => {
        const active = studio.qualityTier === q.id
        return (
          <button
            key={q.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => studio.setQualityTier(q.id)}
            className={cn(
              'rounded-lg border p-2.5 text-left transition-colors',
              active
                ? 'border-primary/60 bg-primary/10'
                : 'border-border bg-card hover:border-primary/30 hover:bg-muted/40',
            )}
          >
            <span className="flex items-center gap-1.5 text-xs font-semibold">
              {q.name}
              {q.badge && (
                <Badge
                  variant={q.id === 'padrao' ? 'default' : 'secondary'}
                  className="px-1 py-0 text-[9px]"
                >
                  {q.badge}
                </Badge>
              )}
            </span>
            <span className="mt-1 block text-[10px] leading-snug text-muted-foreground">
              {q.description}
            </span>
          </button>
        )
      })}
    </div>
  )

  return (
    <div
      className={cn(
        'flex h-[calc(100dvh-var(--header-h,64px))] flex-col overflow-hidden',
        maximized && 'fixed inset-0 z-40',
      )}
      style={{ colorScheme: appTheme.theme.mode === 'dark' ? 'dark' : 'light' }}
    >
      {/* Barra superior: título + tema + maximizar + agente (mobile) */}
      <div className="flex items-center gap-2 border-b border-border bg-background/95 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold leading-tight">AI Media Studio</h1>
            <p className="truncate text-[11px] text-muted-foreground">
              Gere vídeo, imagem, áudio e 3D com IA — com agente de designer
            </p>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {/* Tema: mesmo motor do Header (presets por rede preservados) */}
          <StudioThemeSwitcher
            themes={appTheme.allThemes}
            themeId={appTheme.themeId}
            onSelect={appTheme.setThemeId}
            onCreateCustom={appTheme.addCustomTheme}
            onDeleteCustom={appTheme.removeCustomTheme}
            networkId={appTheme.networkId}
            onSelectNetwork={appTheme.setNetworkId}
            onApplyNetworkAccent={appTheme.applyNetworkAccent}
            onToggleShared={appTheme.toggleShared}
            onStartPreview={appTheme.startPreview}
            onCancelPreview={appTheme.cancelPreview}
            onImportTheme={appTheme.importTheme}
            onUpdateTheme={appTheme.updateCustomTheme}
            isSaving={appTheme.isSaving}
          />

          {/* Agente de designer no mobile (Sheet) */}
          <Sheet>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 lg:hidden"
                aria-label="Abrir agente de designer"
              >
                <Wand2 className="h-4 w-4" />
                <span className="hidden sm:inline">Agente</span>
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="flex w-[min(92vw,420px)] flex-col gap-3 p-4 sm:max-w-[420px]"
            >
              <SheetHeader className="p-0">
                <SheetTitle className="flex items-center gap-1.5 text-sm">
                  <Wand2 className="h-4 w-4 text-primary" />
                  Agente de designer
                </SheetTitle>
              </SheetHeader>
              <div className="min-h-0 flex-1">
                <StudioAgentChatColumn
                  generatorPrompt={studio.prompt}
                  activeTab={studio.activeTab}
                  modelName={agentModelName}
                  injectedPrompt={injectedPrompt}
                  onInjectPrompt={injectAgentPrompt}
                  onInjectConsumed={consumeInjectedPrompt}
                />
              </div>
            </SheetContent>
          </Sheet>

          <Button
            variant="outline"
            size="sm"
            onClick={studio.toggleMaximize}
            aria-label={maximized ? 'Restaurar janela' : 'Maximizar janela'}
            title={maximized ? 'Restaurar' : 'Maximizar'}
          >
            {maximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* Corpo: gerador + galeria + agente (lg) */}
      <div className="flex min-h-0 flex-1">
        <ScrollArea className="min-w-0 flex-1">
          <div
            className={cn(
              'mx-auto w-full space-y-6 p-4 lg:p-6',
              maximized ? 'max-w-6xl' : 'max-w-4xl',
            )}
          >
            {/* Gerador */}
            <section
              aria-label="Gerador de mídia"
              className="rounded-2xl border border-border bg-card p-4 shadow-sm lg:p-5"
            >
              <Tabs value={studio.activeTab} onValueChange={(v) => studio.setActiveTab(v as never)}>
                <TabsList className="mb-4 flex h-auto w-full flex-wrap gap-1">
                  {STUDIO_TABS.map((t) => (
                    <TabsTrigger key={t.id} value={t.id} className="gap-1.5">
                      {TAB_ICONS[t.id]}
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              <div className="grid gap-4 md:grid-cols-2">
                {/* Modelo */}
                <div className="space-y-1.5">
                  <Label htmlFor="studio-model">Modelo</Label>
                  <Select value={studio.selectedModelId} onValueChange={studio.setSelectedModelId}>
                    <SelectTrigger id="studio-model" aria-label="Selecionar modelo de IA">
                      <SelectValue placeholder="Escolha o modelo" />
                    </SelectTrigger>
                    <SelectContent>
                      {studio.models.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.name} · {m.provider}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {studio.selectedModel && (
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      {studio.selectedModel.description}{' '}
                      <span className="font-medium">
                        ({studio.selectedModel.relativeCost}× créditos)
                      </span>
                    </p>
                  )}
                </div>

                {/* Proporção */}
                <div className="space-y-1.5">
                  <Label htmlFor="studio-aspect">Proporção</Label>
                  <Select
                    value={studio.aspectRatio}
                    onValueChange={studio.setAspectRatio}
                    disabled={studio.activeTab === 'audio' || studio.activeTab === '3d'}
                  >
                    <SelectTrigger id="studio-aspect" aria-label="Selecionar proporção">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ASPECT_RATIOS.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {(studio.activeTab === 'audio' || studio.activeTab === '3d') && (
                    <p className="text-[11px] text-muted-foreground">
                      Proporção não se aplica a esta aba.
                    </p>
                  )}
                </div>
              </div>

              {/* Estilo */}
              <div className="mt-4 space-y-1.5">
                <Label htmlFor="studio-style">Estilo (opcional)</Label>
                <Input
                  id="studio-style"
                  value={studio.stylePreset}
                  onChange={(e) => studio.setStylePreset(e.target.value)}
                  placeholder="ex: cinematográfico, minimalista, retrô…"
                  autoComplete="off"
                />
              </div>

              {/* Qualidade */}
              <div className="mt-4 space-y-1.5">
                <Label>Qualidade</Label>
                {qualityGrid}
                {activeQuality && studio.qualityTier !== 'padrao' && (
                  <p className="text-[11px] text-muted-foreground">
                    {activeQuality.name}: custo {activeQuality.costMultiplier}× em créditos.
                  </p>
                )}
              </div>

              {/* Prompt */}
              <div className="mt-4 space-y-1.5">
                <Label htmlFor="studio-prompt">Descreva a mídia que você quer criar…</Label>
                <Textarea
                  id="studio-prompt"
                  ref={promptRef}
                  value={studio.prompt}
                  onChange={(e) => studio.setPrompt(e.target.value)}
                  placeholder="Descreva a mídia que você quer criar…"
                  className="min-h-[88px]"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault()
                      void studio.generate()
                    }
                  }}
                />
                <p className="text-[11px] text-muted-foreground">
                  {user?.id
                    ? 'Ctrl/⌘ + Enter gera. A criação entra na galeria e na Biblioteca.'
                    : 'Entre na sua conta para gerar e salvar mídias.'}
                </p>
              </div>

              {/* Erro de geração */}
              {studio.generateError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="flex-1">{studio.generateError}</span>
                  <button
                    type="button"
                    onClick={() => studio.setGenerateError(null)}
                    className="font-semibold underline underline-offset-2"
                    aria-label="Dispensar erro"
                  >
                    dispensar
                  </button>
                </div>
              )}

              <div className="mt-4 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  onClick={() => void studio.generate()}
                  disabled={studio.isGenerating || !studio.prompt.trim() || !user?.id}
                  className="gap-2"
                >
                  {studio.isGenerating ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {studio.isGenerating ? 'Gerando…' : 'Gerar mídia'}
                </Button>
              </div>
            </section>

            {/* Painel de analytics do Studio: uso + compartilhamentos/agendamentos */}
            <StudioMetricsBlock metrics={studioMetrics} creations={studio.creations} />

            {/* Galeria — componente único com skeleton, vazio e erro + retry */}
            <StudioGallery
              creations={studio.creations}
              isLoading={studio.isLoadingCreations}
              loadError={Boolean(studio.creationsError)}
              onRetry={studio.reloadCreations}
              onSelect={openDetails}
              onDelete={(creation) => void studio.removeCreation(creation)}
              onGenerateVariations={(creation) => void handleGenerateVariations(creation)}
              onShare={openShare}
              onEditSchedule={openScheduleEdit}
              variationsPendingId={variationsPendingId}
            />
          </div>
        </ScrollArea>

        {/* Agente avançado de designer (coluna fixa em telas grandes) */}
        <aside
          className="hidden w-[360px] shrink-0 border-l border-border bg-background/95 p-3 lg:block"
          aria-label="Agente de designer"
        >
          <StudioAgentChatColumn
            generatorPrompt={studio.prompt}
            activeTab={studio.activeTab}
            modelName={agentModelName}
            injectedPrompt={injectedPrompt}
            onInjectPrompt={injectAgentPrompt}
            onInjectConsumed={consumeInjectedPrompt}
          />
        </aside>
      </div>

      <StudioDetailsModal
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        item={detailsItem}
        onUsePrompt={usePrompt}
        onOpenPreview={setPreviewUrl}
        onGenerateVariations={(creation) => void handleGenerateVariations(creation)}
        onShare={openShare}
        onOpenHistory={openHistory}
        variationsPendingId={variationsPendingId}
      />

      <StudioShareModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        creation={shareItem}
        onDone={studio.reloadCreations}
      />

      <ScheduleEditModal
        open={scheduleEditOpen}
        onOpenChange={setScheduleEditOpen}
        creation={scheduleEditItem}
        onUpdated={studio.reloadCreations}
      />

      <StudioVersionHistoryModal
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        creation={historyItem}
        onRestored={() => studio.reloadCreations()}
      />

      {/* Prévia em tela cheia */}
      {previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Prévia em tela cheia"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => setPreviewUrl(null)}
        >
          <img
            src={previewUrl}
            alt="Prévia da mídia criada"
            width={1280}
            height={720}
            className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <Button
            variant="secondary"
            size="sm"
            className="absolute right-4 top-4"
            onClick={() => setPreviewUrl(null)}
          >
            Fechar
          </Button>
        </div>
      )}
    </div>
  )
}
