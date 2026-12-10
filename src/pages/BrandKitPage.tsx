import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Download,
  CheckSquare,
  Square,
  Check,
  Copy,
  Share2,
  Heart,
  Wand2,
  Loader2,
  Sparkles,
  ImageIcon,
  X,
  Search,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AdvancedArtifactEditorModal } from '@/components/studio/AdvancedArtifactEditorModal'
import { TemplateVariationsModal } from '@/components/templates/TemplateVariationsModal'
import { BulkPresetDialogs } from '@/pages/brandKit/BulkPresetDialogs'
import { BrandAgentDock } from '@/components/brandkit/BrandAgentDock'
import { BrandLogosArea } from '@/components/brandkit/area/BrandLogosArea'
import { BrandGuidelinesArea } from '@/components/brandkit/area/BrandGuidelinesArea'
import { BrandFashionArea } from '@/components/brandkit/area/BrandFashionArea'
import { BrandSocialArea } from '@/components/brandkit/area/BrandSocialArea'
import { MudarCursoLogoKit } from '@/components/brandkit/MudarCursoLogoKit'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/context/AuthContext'
import { getBrands } from '@/services/brands'
import { getImageBankAssets, getAssetUrl, uploadImageBankAsset } from '@/services/image-bank'
import { listEditPresets } from '@/services/studio-edit-presets'
import type { StudioEditPreset } from '@/services/studio-edit-presets'
import { applyPresetToAssets } from '@/services/bulk-preset'
import { dataUrlToFile, rasterizeImageToFormat, type RasterizeFormat } from '@/lib/rasterize'

interface BrandAsset {
  id: string
  title: string
  description: string
  category: string
  imageUrl: string
  aspectRatio: string
  brand?: string
}

interface BrandRecord {
  id: string
  name: string
  color?: string
}

const EDITED_URLS_KEY = 'brandkit:edited-urls'

const inferAspectRatio = (w?: number, h?: number): string => {
  if (!w || !h) return '1:1'
  const ratio = w / h
  if (ratio < 0.7) return '9:16'
  if (ratio > 1.5) return '16:9'
  return '1:1'
}

const loadEditedUrls = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(EDITED_URLS_KEY) || '{}')
  } catch {
    return {}
  }
}

function BrandKitPage() {
  const { user } = useAuth()
  const { toast } = useToast()

  // Acervo (image_bank_assets) + marcas do usuário — lógica do antigo useBrandKit inline.
  const [brands, setBrands] = useState<BrandRecord[]>([])
  const [activeBrand, setActiveBrand] = useState<BrandRecord | null>(null)
  const [baseAssets, setBaseAssets] = useState<BrandAsset[]>([])
  const [assetsLoading, setAssetsLoading] = useState(true)
  const [assetsError, setAssetsError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!user?.id) {
      setAssetsLoading(false)
      setAssetsError('Faça login para ver o brand kit.')
      return
    }
    setAssetsLoading(true)
    setAssetsError(null)
    try {
      const [brandList, assetList] = await Promise.all([
        getBrands(user.id).catch(() => [] as BrandRecord[]),
        getImageBankAssets({}),
      ])
      const mapped: BrandAsset[] = (assetList || []).map((a) => ({
        id: a.id,
        title: a.name,
        description: (a.tags || []).join(', '),
        category: a.category || 'geral',
        imageUrl: getAssetUrl(a),
        aspectRatio: inferAspectRatio(a.width, a.height),
        brand: a.brand,
      }))
      setBrands(brandList as BrandRecord[])
      setActiveBrand(
        (prev) =>
          prev ||
          (brandList.length > 0
            ? ({
                id: brandList[0].id,
                name: brandList[0].name,
                color: brandList[0].color,
              } as BrandRecord)
            : null),
      )
      setBaseAssets(mapped)
    } catch (err: unknown) {
      setAssetsError((err as Error)?.message || 'Falha ao carregar o acervo da marca.')
    } finally {
      setAssetsLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    void reload()
  }, [reload])

  // Presets de edição avançada (coleção studio_edit_presets, serviço real).
  const [presets, setPresets] = useState<StudioEditPreset[]>([])
  useEffect(() => {
    if (!user?.id) return
    listEditPresets()
      .then(setPresets)
      .catch(() => setPresets([]))
  }, [user?.id])

  const categories = useMemo(() => {
    const unique = new Set<string>()
    baseAssets.forEach((a) => {
      const label = a.category || 'geral'
      unique.add(label)
    })
    return [
      { id: 'all', label: 'Todos' },
      ...Array.from(unique)
        .sort()
        .map((c) => ({ id: c, label: c })),
    ]
  }, [baseAssets])

  const [activeTab, setActiveTab] = useState('logos')
  const [activeCategory, setActiveCategory] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<'recent' | 'name'>('recent')
  const [favorites, setFavorites] = useState<Record<string, boolean>>({})
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [advancedAsset, setAdvancedAsset] = useState<BrandAsset | null>(null)
  const [variationsAsset] = useState<BrandAsset | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkProgress, setBulkProgress] = useState<{
    done: number
    total: number
    currentName: string
    ok: number
    failed: number
  } | null>(null)
  const [presetPickerOpen, setPresetPickerOpen] = useState(false)
  const [exportTarget, setExportTarget] = useState<BrandAsset | null>(null)
  const [exportFormat, setExportFormat] = useState<RasterizeFormat>('png')
  const [exporting, setExporting] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [editedUrls, setEditedUrls] = useState<Record<string, string>>(loadEditedUrls)
  const [agentArea, setAgentArea] = useState<'logos' | 'guias' | 'fashion' | 'redes'>('logos')
  const [seedPrompt, setSeedPrompt] = useState<string | null>(null)

  const activeBrandName = activeBrand?.name || 'MidiaViva'

  const filteredAssets = useMemo(() => {
    let list = baseAssets
    if (activeCategory !== 'all') {
      list = list.filter((a) => (a.category || 'geral') === activeCategory)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      list = list.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          (a.description || '').toLowerCase().includes(q) ||
          (a.category || '').toLowerCase().includes(q),
      )
    }
    if (sortBy === 'name') list = [...list].sort((a, b) => a.title.localeCompare(b.title))
    return list
  }, [baseAssets, activeCategory, searchQuery, sortBy])

  const askAgent = (prompt: string, area?: typeof agentArea) => {
    if (area) setAgentArea(area)
    setSeedPrompt(prompt + (seedPrompt ? '\n' : ''))
  }

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setFavorites((prev) => {
      const next = { ...prev, [id]: !prev[id] }
      toast({
        title: next[id] ? 'Adicionado aos favoritos' : 'Removido dos favoritos',
        description: 'Asset atualizado no seu Brand Kit.',
      })
      return next
    })
  }

  const handleDownload = (asset: BrandAsset, format: 'original' | 'editada') => {
    const url = format === 'editada' ? editedUrls[asset.id] || asset.imageUrl : asset.imageUrl
    window.open(url, '_blank')
    toast({
      title: `Download do asset "${asset.title}" iniciado.`,
    })
  }

  const handleCopyLink = (asset: BrandAsset) => {
    navigator.clipboard.writeText(asset.imageUrl)
    setCopiedId(asset.id)
    toast({ title: 'Link copiado!' })
    setTimeout(() => setCopiedId(null), 2500)
  }

  const handleShare = async (asset: BrandAsset) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${activeBrandName} — ${asset.title}`,
          text: asset.description || asset.title,
          url: asset.imageUrl,
        })
      } catch {
        /* ignored */
      }
    } else {
      handleCopyLink(asset)
    }
  }

  const handleDownloadFullKit = () => {
    toast({
      title: `Compilando Kit Completo da marca ${activeBrandName}…`,
      description: 'O download das variações principais começou.',
    })
    if (baseAssets[0]) window.open(baseAssets[0].imageUrl, '_blank')
  }

  const handleApplyBulkPreset = async (preset: StudioEditPreset) => {
    const items = selectedIds
      .map((id) => baseAssets.find((a) => a.id === id))
      .filter((a): a is BrandAsset => Boolean(a))
      .map((a) => ({
        assetId: a.id,
        srcUrl: a.imageUrl,
        name: a.title,
        category: a.category || 'geral',
        brand: activeBrand?.id,
        aspectRatio: a.aspectRatio,
        previousEditedUrl: editedUrls[a.id],
      }))
    setPresetPickerOpen(false)
    setBulkOpen(true)
    setBulkProgress({ done: 0, total: items.length, currentName: '', ok: 0, failed: 0 })
    const result = await applyPresetToAssets(items, {
      name: preset.name,
      settings: preset.settings,
    })
    setEditedUrls(loadEditedUrls())
    setBulkOpen(false)
    setBulkProgress(null)
    setSelectMode(false)
    setSelectedIds([])
    void reload()
    toast({
      title: `Preset "${preset.name}" aplicado em ${result.ok} asset(s)${result.failed ? `, ${result.failed} falharam` : ''}.`,
    })
  }

  const handleAdvancedSave = async (asset: BrandAsset, resultUrl: string) => {
    setAdvancedAsset(null)
    setSavingEdit(true)
    setEditedUrls((prev) => ({ ...prev, [asset.id]: resultUrl }))
    try {
      let file: File | null = null
      if (resultUrl.startsWith('data:')) {
        file = dataUrlToFile(resultUrl, `${asset.id}-editada.png`)
      } else {
        const blob = await fetch(resultUrl).then((r) => r.blob())
        file = new File([blob], `${asset.id}-editada.png`, { type: blob.type || 'image/png' })
      }
      if (!file) throw new Error('Não foi possível ler a mídia editada.')
      const saved = await uploadImageBankAsset(file, {
        name: `${asset.title} (editada)`,
        category: asset.category || 'geral',
        tags: ['brand_kit', 'edicao_avancada'],
        brand: activeBrand?.id,
      })
      const savedUrl = getAssetUrl(saved)
      if (savedUrl) {
        setEditedUrls((prev) => ({ ...prev, [asset.id]: savedUrl }))
      }
      toast({ title: 'Edição salva no acervo da marca.' })
    } catch (err: unknown) {
      toast({
        title: 'Falha ao salvar a edição',
        description: (err as Error)?.message || 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSavingEdit(false)
    }
  }

  const handleExportEdited = async () => {
    const asset = exportTarget
    if (!asset) return
    const editedUrl = editedUrls[asset.id]
    if (!editedUrl) return
    setExporting(true)
    try {
      const dataUrl = await rasterizeImageToFormat(editedUrl, exportFormat)
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `${asset.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-editada.${exportFormat === 'jpeg' ? 'jpg' : exportFormat}`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      toast({ title: `Exportado em ${exportFormat.toUpperCase()}.` })
      setExportTarget(null)
    } catch {
      window.open(editedUrl, '_blank')
      toast({
        title: 'Download indireto',
        description: 'O navegador bloqueou o download (CORS). Use "Salvar imagem como…".',
      })
      setExportTarget(null)
    } finally {
      setExporting(false)
    }
  }

  const isLoading = assetsLoading

  return (
    <div className="min-h-dvh bg-background">
      {/* HERO HEADER */}
      <div className="relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-primary/10 via-card to-primary/5">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-primary/15 blur-3xl rounded-full pointer-events-none" />
        <div className="absolute -bottom-32 -left-16 w-80 h-80 bg-primary/10 blur-3xl rounded-full pointer-events-none" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3">
              <Badge className="bg-primary text-primary-foreground font-extrabold tracking-wide uppercase px-3 py-1 border-0">
                Brand Portal
              </Badge>
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight">
                {activeBrandName} <span className="italic text-primary">Brand Kit</span>
              </h1>
              <p className="text-muted-foreground text-sm sm:text-base max-w-2xl">
                Identidade visual completa — logos, guias de marca, direção fashion e estratégia de
                redes sociais — com o <strong className="text-foreground">Agente de Marca</strong>{' '}
                ao lado para criar e refinar com você.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button onClick={handleDownloadFullKit} className="gap-2">
                <Download className="h-4 w-4" /> Baixar Kit
              </Button>
              <Button
                variant="outline"
                onClick={() => askAgent('Sugira melhorias rápidas no meu brand kit atual', 'guias')}
                className="gap-2"
              >
                <Sparkles className="h-4 w-4 text-primary" /> Revisar com agente
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* MAIN */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Card key={i} className="p-5 space-y-3 rounded-2xl">
                <div className="h-40 rounded-xl bg-muted animate-pulse" />
                <div className="h-4 w-2/3 rounded bg-muted animate-pulse" />
                <div className="h-3 w-1/2 rounded bg-muted animate-pulse" />
              </Card>
            ))}
          </div>
        ) : assetsError ? (
          <Card className="p-10 text-center space-y-3 rounded-3xl border-destructive/30">
            <X className="h-8 w-8 text-destructive mx-auto" />
            <h3 className="font-bold">Erro ao carregar o brand kit</h3>
            <p className="text-sm text-muted-foreground">{assetsError}</p>
            <Button variant="outline" onClick={() => void reload()} className="rounded-xl">
              Tentar novamente
            </Button>
          </Card>
        ) : (
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 lg:grid-cols-5 mb-8">
              <TabsTrigger value="logos">Logos</TabsTrigger>
              <TabsTrigger value="assets">Acervo</TabsTrigger>
              <TabsTrigger value="guias">Guias de Marca</TabsTrigger>
              <TabsTrigger value="fashion">Fashion</TabsTrigger>
              <TabsTrigger value="redes">Redes Sociais</TabsTrigger>
            </TabsList>

            {/* -------- LOGOS -------- */}
            <TabsContent value="logos" className="space-y-8">
              <p className="text-sm text-muted-foreground">
                Kit de logos completo da marca e criação assistida de novos conceitos.
              </p>
              <MudarCursoLogoKit />
              <BrandLogosArea onAskAgent={askAgent} />
            </TabsContent>

            {/* -------- ACERVO (conteúdo pré-existente preservado) -------- */}
            <TabsContent value="assets" className="space-y-8">
              {/* barra de ferramentas */}
              <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar asset por título ou categoria…"
                    className="pl-9 h-10 rounded-xl bg-card"
                    aria-label="Buscar assets do brand kit"
                  />
                </div>
                <div className="flex gap-2">
                  <Select value={sortBy} onValueChange={(v) => setSortBy(v as 'recent' | 'name')}>
                    <SelectTrigger
                      className="w-[160px] h-10 rounded-xl"
                      aria-label="Ordenar assets"
                    >
                      <SelectValue placeholder="Ordenar" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="recent">Mais recentes</SelectItem>
                      <SelectItem value="name">Nome (A–Z)</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    variant={selectMode ? 'default' : 'outline'}
                    onClick={() => {
                      if (selectMode) {
                        setSelectMode(false)
                        setSelectedIds([])
                      } else setSelectMode(true)
                    }}
                    className="h-10 rounded-xl gap-1.5"
                  >
                    {selectMode ? (
                      <CheckSquare className="h-4 w-4" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                    {selectMode ? 'Sair' : 'Selecionar'}
                  </Button>
                </div>
              </div>

              {selectMode && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3">
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedIds((prev) =>
                          prev.length === filteredAssets.length
                            ? []
                            : filteredAssets.map((a) => a.id),
                        )
                      }
                      className="flex items-center gap-1.5 font-bold text-foreground hover:text-primary"
                    >
                      {selectedIds.length === filteredAssets.length && filteredAssets.length > 0 ? (
                        <CheckSquare className="h-4 w-4 text-primary" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                      Selecionar todos ({filteredAssets.length})
                    </button>
                    <span className="text-muted-foreground">
                      {selectedIds.length} selecionado(s)
                    </span>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => setPresetPickerOpen(true)}
                    disabled={selectedIds.length === 0}
                    className="gap-1.5"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Aplicar preset em lote
                  </Button>
                </div>
              )}

              {/* chips de categoria */}
              <div className="flex items-center gap-2 overflow-x-auto pb-2">
                {categories.map((cat) => {
                  const active = activeCategory === cat.id
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      aria-pressed={active}
                      className={`px-4 py-2 rounded-full text-xs font-bold transition-colors shrink-0 ${
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted/70 text-muted-foreground hover:text-foreground border border-border/60'
                      }`}
                    >
                      {cat.label}
                    </button>
                  )
                })}
                {activeCategory !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setActiveCategory('all')}
                    className="text-xs text-primary hover:underline font-semibold shrink-0"
                  >
                    Limpar
                  </button>
                )}
              </div>

              {filteredAssets.length === 0 ? (
                <Card className="p-12 text-center rounded-3xl border-dashed space-y-3">
                  <ImageIcon className="h-10 w-10 text-muted-foreground mx-auto" />
                  <h3 className="font-bold">Nenhum asset encontrado</h3>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    Ajuste a busca ou os filtros para ver todo o acervo da marca.
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearchQuery('')
                      setActiveCategory('all')
                    }}
                    className="rounded-xl"
                  >
                    Ver todos
                  </Button>
                </Card>
              ) : (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredAssets.map((asset) => {
                    const isFav = Boolean(favorites[asset.id])
                    const isCopied = copiedId === asset.id
                    const isReels = asset.aspectRatio === '9:16'
                    const isBanner = asset.aspectRatio === '16:9'
                    const isSelected = selectMode && selectedIds.includes(asset.id)
                    return (
                      <div
                        key={asset.id}
                        className={
                          'group relative rounded-3xl overflow-hidden bg-card border transition-all flex flex-col ' +
                          (isSelected
                            ? 'border-primary border-2 shadow-xl'
                            : 'border-border/70 hover:border-primary/50 hover:shadow-xl')
                        }
                      >
                        {selectMode && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedIds((prev) =>
                                prev.includes(asset.id)
                                  ? prev.filter((x) => x !== asset.id)
                                  : [...prev, asset.id],
                              )
                            }}
                            className="absolute top-4 left-1/2 -translate-x-1/2 z-30 w-9 h-9 rounded-xl bg-black/70 backdrop-blur-md border-2 flex items-center justify-center"
                            aria-label={isSelected ? 'Desmarcar asset' : 'Marcar asset'}
                          >
                            {isSelected ? (
                              <Check className="h-5 w-5 text-primary" />
                            ) : (
                              <Square className="h-4 w-4 text-white/80" />
                            )}
                          </button>
                        )}

                        <div
                          className={`relative w-full overflow-hidden bg-muted ${isReels ? 'aspect-[9/16]' : isBanner ? 'aspect-[16/9]' : 'aspect-square'}`}
                        >
                          <img
                            src={editedUrls[asset.id] || asset.imageUrl}
                            alt={asset.title}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            loading="lazy"
                          />
                          {editedUrls[asset.id] && (
                            <div className="absolute top-4 left-4 z-20 flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/90 text-white shadow-md">
                              <Wand2 className="h-3 w-3" />
                              <span className="text-[10px] font-black uppercase">Editado</span>
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none" />
                          <button
                            onClick={(e) => toggleFavorite(asset.id, e)}
                            className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center text-white hover:scale-110 transition-transform"
                            aria-label="Favoritar asset"
                          >
                            <Heart
                              className={`h-4 w-4 ${isFav ? 'fill-rose-500 text-rose-500' : 'text-white/80'}`}
                            />
                          </button>
                          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/10">
                            <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                            <span className="text-[10px] font-black uppercase text-white">
                              {activeBrandName}
                            </span>
                          </div>
                          <div className="absolute bottom-4 right-4 z-20">
                            <Badge className="bg-black/70 border border-white/10 text-white font-mono text-[9px]">
                              {asset.aspectRatio}
                            </Badge>
                          </div>
                        </div>

                        <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                          <div className="space-y-1.5">
                            <Badge
                              variant="outline"
                              className="text-[10px] uppercase font-bold text-primary border-primary/30"
                            >
                              {asset.category || 'geral'}
                            </Badge>
                            <h3 className="font-bold text-sm line-clamp-2 group-hover:text-primary transition-colors">
                              {asset.title}
                            </h3>
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {asset.description}
                            </p>
                          </div>
                          <div className="space-y-2 pt-2 border-t border-border/60">
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  if (editedUrls[asset.id]) handleDownload(asset, 'editada')
                                  else handleDownload(asset, 'original')
                                }}
                                className="flex-1 h-9 rounded-xl gap-1.5 font-bold text-xs"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>
                                  {editedUrls[asset.id] ? 'Baixar Editada' : 'Baixar Original'}
                                </span>
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleCopyLink(asset)}
                                className="h-9 px-2.5 rounded-xl"
                                title="Copiar Link"
                              >
                                {isCopied ? (
                                  <Check className="h-3.5 w-3.5 text-primary" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void handleShare(asset)}
                                className="h-9 px-2.5 rounded-xl"
                                title="Compartilhar"
                              >
                                <Share2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setAdvancedAsset(asset)}
                              disabled={savingEdit}
                              className="w-full h-9 rounded-xl border-primary/40 text-primary hover:bg-primary/10 text-xs font-semibold gap-1.5"
                            >
                              <Wand2 className="h-3.5 w-3.5" /> Edição Avançada
                            </Button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </TabsContent>

            {/* -------- GUIAS DE MARCA -------- */}
            <TabsContent value="guias" className="space-y-6">
              <BrandGuidelinesArea onAskAgent={askAgent} />
            </TabsContent>

            {/* -------- FASHION -------- */}
            <TabsContent value="fashion" className="space-y-6">
              <BrandFashionArea onAskAgent={askAgent} />
            </TabsContent>

            {/* -------- REDES SOCIAIS -------- */}
            <TabsContent value="redes" className="space-y-6">
              <BrandSocialArea onAskAgent={askAgent} />
            </TabsContent>
          </Tabs>
        )}
      </div>

      {/* AGENT DOCK — desktop: coluna fixa; mobile: sheet com FAB (dentro do dock) */}
      <BrandAgentDock
        area={agentArea}
        seedPrompt={seedPrompt}
        onSeedConsumed={() => setSeedPrompt(null)}
      />

      {/* MODAIS EXISTENTES (preservados) */}
      {advancedAsset && (
        <AdvancedArtifactEditorModal
          open={Boolean(advancedAsset)}
          onOpenChange={(open) => !open && setAdvancedAsset(null)}
          doc={
            {
              id: advancedAsset.id,
              title: advancedAsset.title,
              doc_type: 'aula_lab',
              modules: [],
            } as never
          }
          onApplyArtifact={() => undefined}
        />
      )}

      {variationsAsset && (
        <TemplateVariationsModal
          open={Boolean(variationsAsset)}
          onOpenChange={() => undefined}
          template={null}
          onUse={() => undefined}
        />
      )}

      <BulkPresetDialogs open={bulkOpen} onOpenChange={setBulkOpen} progress={bulkProgress} />

      <Dialog open={presetPickerOpen} onOpenChange={setPresetPickerOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Escolher preset para o lote</DialogTitle>
            <DialogDescription>
              O preset escolhido será aplicado a {selectedIds.length} asset(s) selecionado(s).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 max-h-[60dvh] overflow-y-auto">
            {presets.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                Nenhum preset salvo ainda — crie um na Edição Avançada.
              </p>
            ) : (
              presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => void handleApplyBulkPreset(p)}
                  className="w-full text-left px-4 py-3 rounded-xl border border-border hover:border-primary/50 transition-colors text-sm font-semibold"
                >
                  {p.name}
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(exportTarget)} onOpenChange={(o) => !o && setExportTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Exportar edição</DialogTitle>
            <DialogDescription>Escolha o formato para baixar a versão editada.</DialogDescription>
          </DialogHeader>
          <Select value={exportFormat} onValueChange={(v) => setExportFormat(v as RasterizeFormat)}>
            <SelectTrigger className="w-full" aria-label="Formato de exportação">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="png">PNG</SelectItem>
              <SelectItem value="jpeg">JPG</SelectItem>
              <SelectItem value="webp">WebP</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={handleExportEdited} disabled={exporting} className="w-full gap-2">
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Baixar
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default BrandKitPage
export { BrandKitPage }
