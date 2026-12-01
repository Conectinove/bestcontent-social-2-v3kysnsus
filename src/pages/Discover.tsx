import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bookmark,
  BookmarkCheck,
  CalendarDays,
  Copy,
  Inbox,
  Loader2,
  RefreshCw,
  SearchX,
  Sparkles,
  Wand2,
} from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DiscoverFilterBar } from '@/components/discover/DiscoverFilterBar'
import { IdeaCard } from '@/components/discover/IdeaCard'
import { IdeaDetailDialog } from '@/components/discover/IdeaDetailDialog'
import { INSPIRATION_IDEAS } from '@/components/discover/inspiration-ideas'
import {
  normalizeDiscoverText,
  type FormatFilter,
  type FunnelFilter,
  type OriginFilter,
  type SortOrder,
  type SuggestedIdea,
} from '@/components/discover/discover-types'
import { useSavedDiscoverIdeas } from '@/hooks/use-saved-discover-ideas'
import { useAuth } from '@/context/AuthContext'
import { useSocial } from '@/context/SocialContext'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 12

const emptyStateCopy = {
  saved: {
    title: 'Nenhuma ideia salva ainda',
    text: 'Toque em "Salvar" em qualquer ideia (ou abra o detalhe) para guardá-la aqui. Ela fica salva na sua conta e continua lá mesmo depois de recarregar a página.',
  },
  filter: {
    title: 'Nada encontrado com esses filtros',
    text: 'Tente outro termo, limpe um segmento/formato/funil ou amplie a busca para ver mais ideias.',
  },
}

/**
 * EXPLORAR (/app/explorar): acervo de ideias curadas (INSPIRATION_IDEAS) +
 * aba Salvos (coleção discover_saved_ideas, migration 0172 — persistente).
 * Busca instantânea sem acentos, filtros com contagem, ordenação, paginação
 * em blocos de 12 (botão + sentinel de scroll), detalhe em diálogo e ação
 * "usar ideia" navegando para o criador (/app/content/new) com state.caption.
 */
export function Discover() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { brands, selectedBrandId } = useSocial()
  const brandId =
    selectedBrandId && selectedBrandId !== 'all' ? selectedBrandId : brands[0]?.id || undefined

  const {
    savedIdeas,
    savedCount,
    isSaved,
    pendingKey,
    loading: savedLoading,
    toggleSave,
  } = useSavedDiscoverIdeas(user?.id, brandId)

  const [tab, setTab] = useState<'all' | 'saved'>('all')
  const [searchInput, setSearchInput] = useState('')
  const [activeTag, setActiveTag] = useState('')
  const [origin, setOrigin] = useState<OriginFilter>('all')
  const [format, setFormat] = useState<FormatFilter>('all')
  const [funnel, setFunnel] = useState<FunnelFilter>('all')
  const [category, setCategory] = useState<string>('all')
  const [sortMode, setSortMode] = useState<SortOrder>('relevance')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [activeIdea, setActiveIdea] = useState<SuggestedIdea | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const loadMoreRef = useRef<HTMLDivElement | null>(null)

  const cleanQuery = useMemo(() => {
    const raw = searchInput.trim()
    if (raw.startsWith('#')) return raw.replace(/^#+/, '')
    return raw
  }, [searchInput])

  /** Fonte da listagem: acervo base ou ideias salvas (aba Salvos). */
  const sourceIdeas: SuggestedIdea[] = tab === 'saved' ? savedIdeas : INSPIRATION_IDEAS

  const categories = useMemo(() => {
    const set = new Set<string>()
    sourceIdeas.forEach((i) => i.category && set.add(i.category))
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [sourceIdeas])

  /** Busca sem acentos em título, descrição, categoria, tema, data e hashtags. */
  const matchesSearch = useCallback(
    (idea: SuggestedIdea) => {
      if (!cleanQuery) return true
      const q = normalizeDiscoverText(cleanQuery)
      const haystack = normalizeDiscoverText(
        [
          idea.title,
          idea.description,
          idea.category,
          idea.targetTheme || '',
          idea.dateLabel || '',
          idea.format || '',
          idea.funnelObjective || '',
          (idea.hashtags || []).join(' '),
        ].join(' '),
      )
      return haystack.includes(q)
    },
    [cleanQuery],
  )

  const filteredIdeas = useMemo(() => {
    let list = sourceIdeas.filter((i) => {
      if (tab === 'all' && origin === 'dates' && i.kind !== 'date') return false
      if (tab === 'all' && origin === 'trending' && i.kind === 'date') return false
      if (format !== 'all' && ideaFormatOf(i) !== format) return false
      if (funnel !== 'all' && i.funnelObjective !== funnel) return false
      if (category !== 'all' && i.category !== category) return false
      if (
        activeTag &&
        !(i.hashtags || []).some(
          (h) => h.toLowerCase().replace(/^#+/, '') === activeTag.toLowerCase().replace(/^#+/, ''),
        )
      )
        return false
      return matchesSearch(i)
    })
    if (sortMode === 'recent') list = [...list].reverse()
    return list
  }, [sourceIdeas, tab, origin, format, funnel, category, activeTag, matchesSearch, sortMode])

  const counts = useMemo(() => {
    const base = {
      origin: {} as Record<OriginFilter, number>,
      format: {} as Record<FormatFilter, number>,
      funnel: {} as Record<FunnelFilter, number>,
      category: {} as Record<string, number>,
    }
    const originCount: Record<OriginFilter, number> = {
      all: sourceIdeas.length,
      dates: 0,
      trending: 0,
    }
    const formatCount: Record<string, number> = {
      all: sourceIdeas.length,
      Reels: 0,
      Story: 0,
      Carrossel: 0,
      'Post Feed': 0,
    }
    const funnelCount: Record<string, number> = {
      all: sourceIdeas.length,
      Atração: 0,
      Autoridade: 0,
      Conversão: 0,
      Comunidade: 0,
    }
    const categoryCount: Record<string, number> = {}
    sourceIdeas.forEach((i) => {
      if (i.kind === 'date') originCount.dates += 1
      else originCount.trending += 1
      const f = ideaFormatOf(i)
      if (f && f in formatCount) formatCount[f] += 1
      if (i.funnelObjective && i.funnelObjective in funnelCount) funnelCount[i.funnelObjective] += 1
      if (i.category) categoryCount[i.category] = (categoryCount[i.category] || 0) + 1
    })
    return {
      ...base,
      origin: originCount,
      format: formatCount as Record<FormatFilter, number>,
      funnel: funnelCount as Record<FunnelFilter, number>,
      category: categoryCount,
    }
  }, [sourceIdeas])

  /** Reset da paginação quando qualquer critério muda. */
  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [tab, cleanQuery, origin, format, funnel, category, activeTag, sortMode])

  const visibleIdeas = useMemo(
    () => filteredIdeas.slice(0, visibleCount),
    [filteredIdeas, visibleCount],
  )
  const hasMore = visibleCount < filteredIdeas.length

  const loadMore = useCallback(() => {
    setVisibleCount((c) => Math.min(c + PAGE_SIZE, filteredIdeas.length))
  }, [filteredIdeas.length])

  // Sentinel de scroll: carrega o próximo bloco quando entra na viewport.
  useEffect(() => {
    const node = loadMoreRef.current
    if (!node || !hasMore) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMore()
      },
      { rootMargin: '240px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, loadMore])

  const totalIdeas = filteredIdeas.length
  const hasActiveFilters =
    Boolean(cleanQuery) ||
    Boolean(activeTag) ||
    origin !== 'all' ||
    format !== 'all' ||
    funnel !== 'all' ||
    category !== 'all' ||
    sortMode !== 'relevance'

  const clearAll = () => {
    setSearchInput('')
    setActiveTag('')
    setOrigin('all')
    setFormat('all')
    setFunnel('all')
    setCategory('all')
    setSortMode('relevance')
  }

  /** Usar ideia: leva o tema para o criador (CreatePost lê state.caption). */
  const handleUseIdea = useCallback(
    (idea: SuggestedIdea) => {
      const caption = [idea.title, idea.description].filter(Boolean).join('\n\n')
      navigate('/app/content/new', { state: { caption } })
    },
    [navigate],
  )

  /** Fallback copiar (fora do diálogo) com toast. */
  const handleCopy = useCallback(async (idea: SuggestedIdea) => {
    const text = [
      idea.title,
      idea.description,
      (idea.hashtags || []).map((h) => `#${h.replace(/^#+/, '')}`).join(' '),
    ]
      .filter(Boolean)
      .join('\n\n')
    try {
      await navigator.clipboard.writeText(text)
      toast({ title: 'Copiado!', description: `"${idea.title}" está na área de transferência.` })
    } catch {
      toast({
        title: 'Erro ao copiar',
        description: 'Não foi possível copiar o conteúdo.',
        variant: 'destructive',
      })
    }
  }, [])

  const handleToggleTag = useCallback((tag: string) => {
    const clean = tag.toLowerCase().replace(/^#+/, '')
    setActiveTag((prev) => (prev === clean ? '' : clean))
  }, [])

  const openDetail = useCallback((idea: SuggestedIdea) => {
    setActiveIdea(idea)
    setDetailOpen(true)
  }, [])

  const showSavedSkeleton = tab === 'saved' && savedLoading && savedCount === 0

  return (
    <div className="space-y-5 pb-12 animate-fade-in text-foreground">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Sparkles className="w-5 h-5" aria-hidden />
          </span>
          <h1 className="text-xl font-black tracking-tight sm:text-2xl">Explorar ideias</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Descubra ideias de conteúdo por data comercial, tendência e objetivo de funil — e salve as
          suas favoritas na conta.
        </p>
      </header>

      {/* Abas: Todas / Salvos (com contagem) */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as 'all' | 'saved')}>
        <TabsList aria-label="Origem das ideias">
          <TabsTrigger value="all" className="gap-1.5">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Todas
          </TabsTrigger>
          <TabsTrigger value="saved" className="gap-1.5">
            {savedLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:hidden" aria-hidden />
            ) : (
              <Bookmark className="h-3.5 w-3.5" aria-hidden />
            )}
            Salvos
            <Badge variant="secondary" className="ml-0.5 tabular-nums">
              {savedCount}
            </Badge>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <DiscoverFilterBar
        query={searchInput}
        onQueryChange={setSearchInput}
        origin={origin}
        onOriginChange={setOrigin}
        format={format}
        onFormatChange={setFormat}
        funnel={funnel}
        onFunnelChange={setFunnel}
        category={category}
        onCategoryChange={setCategory}
        categories={categories}
        sort={sortMode}
        onSortChange={setSortMode}
        counts={counts}
        totalIdeas={totalIdeas}
        visibleCount={visibleIdeas.length}
        hasActiveFilters={hasActiveFilters}
        onClearAll={clearAll}
      />

      {activeTag && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">Filtrando por hashtag:</span>
          <button
            type="button"
            onClick={() => setActiveTag('')}
            className="inline-flex items-center gap-1 rounded-full bg-purple-600 px-2.5 py-0.5 text-[11px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={`Remover filtro da hashtag ${activeTag}`}
          >
            #{activeTag} ✕
          </button>
        </div>
      )}

      {/* Estados vazios / carregando */}
      {showSavedSkeleton ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : totalIdeas === 0 ? (
        <EmptyState
          icon={
            tab === 'saved' ? (
              <Inbox className="h-8 w-8" aria-hidden />
            ) : (
              <SearchX className="h-8 w-8" aria-hidden />
            )
          }
          title={tab === 'saved' ? emptyStateCopy.saved.title : emptyStateCopy.filter.title}
          text={tab === 'saved' ? emptyStateCopy.saved.text : emptyStateCopy.filter.text}
        >
          {tab === 'saved' && (
            <Button type="button" variant="outline" size="sm" onClick={() => setTab('all')}>
              <Sparkles className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              Ver todas as ideias
            </Button>
          )}
        </EmptyState>
      ) : (
        <>
          <ul
            aria-label={tab === 'saved' ? 'Ideias salvas' : 'Ideias de conteúdo'}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            {visibleIdeas.map((idea) => {
              const saved = isSaved(idea)
              return (
                <li key={idea.id} className="flex">
                  <div className="relative flex w-full flex-col">
                    <IdeaCard
                      idea={idea}
                      saved={saved}
                      saving={pendingKey !== null}
                      activeTag={activeTag}
                      matchReason={cleanQuery ? 'Corresponde à sua busca' : undefined}
                      onOpen={() => openDetail(idea)}
                      onSave={() => void toggleSave(idea)}
                      onUse={() => handleUseIdea(idea)}
                      onToggleTag={handleToggleTag}
                    />
                  </div>
                </li>
              )
            })}
          </ul>

          {/* Bloco seguinte: botão + sentinel de scroll */}
          <div ref={loadMoreRef} aria-hidden={!hasMore} className="flex justify-center pt-2">
            {hasMore ? (
              <Button type="button" variant="outline" onClick={loadMore} className="gap-2">
                <RefreshCw className="h-4 w-4" aria-hidden />
                Carregar mais ({filteredIdeas.length - visibleIdeas.length} restantes)
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">
                Você viu todas as {totalIdeas} ideias {tab === 'saved' ? 'salvas' : 'disponíveis'}.
              </span>
            )}
          </div>
        </>
      )}

      <IdeaDetailDialog
        idea={activeIdea}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        isSaved={activeIdea ? isSaved(activeIdea) : false}
        savePending={Boolean(activeIdea && pendingKey !== null)}
        onToggleSave={(idea) => void toggleSave(idea)}
        onUseIdea={handleUseIdea}
      />
    </div>
  )
}

/** Formato efetivo da ideia (saved vem do banco sem tipo forte). */
function ideaFormatOf(idea: SuggestedIdea): string | undefined {
  return idea.format
}

function EmptyState({
  icon,
  title,
  text,
  children,
}: {
  icon: React.ReactNode
  title: string
  text: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
      <span className="text-muted-foreground">{icon}</span>
      <h2 className="text-base font-bold">{title}</h2>
      <p className="max-w-md text-sm text-muted-foreground">{text}</p>
      {children}
    </div>
  )
}

export default Discover
