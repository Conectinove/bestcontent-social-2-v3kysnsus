import { useState, useEffect, useMemo } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import {
  Sparkles,
  Video,
  FileImage,
  Lightbulb,
  Calendar as CalendarIcon,
  BookOpen,
  ArrowRight,
  Share2,
  Wand2,
  Layers,
  Zap,
  PlusCircle,
  RefreshCw,
  SearchX,
  Hash,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { WhatToPostTodayModal } from '@/components/analytics/WhatToPostTodayModal'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/context/AuthContext'
import { useSocial } from '@/context/SocialContext'
import { createIdea, getIdeas } from '@/services/ideas'
import { evaluateIdeaRelevance, type SemanticMatchResult } from '@/services/semantic-search'
import pb from '@/lib/pocketbase/client'
import { IdeaCard } from '@/components/discover/IdeaCard'
import { DiscoverFilterBar } from '@/components/discover/DiscoverFilterBar'
import {
  normalizeDiscoverText,
  type FormatFilter,
  type FunnelFilter,
  type OriginFilter,
  type SortOrder,
  type SuggestedIdea,
} from '@/components/discover/discover-types'
import { INSPIRATION_IDEAS } from '@/components/discover/inspiration-ideas'

/**
 * EXPLORAR (/app/explorar): ideias, datas comerciais e tendências para criar
 * conteúdo. Busca semântica sem acentos, filtros por origem/formato/funil/
 * categoria com contagem, ordenação por relevância ou recência, cards com
 * capa/badges/hashtags e estados vazios distintos (sem resultado × sem
 * conteúdo). Compartilha tipos e helpers com os componentes em
 * src/components/discover/.
 */

export default function Discover() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const { selectedBrandId, brands } = useSocial()

  const [savedIdeaTitles, setSavedIdeaTitles] = useState<Set<string>>(new Set())
  const [savingId, setSavingId] = useState<string | null>(null)
  const [activeFilter, setActiveFilter] = useState<OriginFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all')
  const [funnelFilter, setFunnelFilter] = useState<FunnelFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [sortOrder, setSortOrder] = useState<SortOrder>('relevance')
  const [isWhatToPostModalOpen, setIsWhatToPostModalOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [dbTrends, setDbTrends] = useState<SuggestedIdea[]>([])
  const [trendsError, setTrendsError] = useState(false)

  // Suporte a âncora direta para rolar até a seção de inspiração se vier com hash #inspiracao
  useEffect(() => {
    if (location.hash === '#inspiracao') {
      const el = document.getElementById('secao-inspiracao')
      if (el) {
        setTimeout(() => {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 150)
      }
    }
  }, [location.hash])

  // Suporte a busca vinda da Command Palette (?q=... ou ?modal=what-to-post)
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const qParam = params.get('q')
    if (qParam) {
      setSearchQuery(qParam)
    }
    const modalParam = params.get('modal')
    if (modalParam === 'what-to-post') {
      setIsWhatToPostModalOpen(true)
    }
  }, [location.search])

  // Load existing ideas & trends from PocketBase
  const loadData = async () => {
    setIsLoading(true)
    try {
      const [ideasRes, trendsRes] = await Promise.allSettled([
        getIdeas(user?.id),
        pb.collection('trends').getList(1, 6, { sort: '-popularity_score' }),
      ])

      if (ideasRes.status === 'fulfilled' && Array.isArray(ideasRes.value)) {
        const titles = new Set<string>()
        ideasRes.value.forEach((r: any) => {
          if (r.title) titles.add(r.title.trim().toLowerCase())
        })
        setSavedIdeaTitles(titles)
      }

      if (trendsRes.status === 'fulfilled' && trendsRes.value?.items) {
        const trendsMapped: SuggestedIdea[] = trendsRes.value.items.map((t: any) => ({
          id: `trend-${t.id}`,
          kind: 'trending',
          title: t.title,
          description:
            t.description || 'Tendência identificada pela IA com alto potencial de engajamento.',
          category: 'Tendência IA',
          badge: `${t.popularity_score || 85}% Relevância`,
          format: 'Post Feed',
          coverImage:
            t.image_url ||
            'https://img.usecurling.com/p/600/400?q=digital%20marketing%20growth&color=purple',
          targetTheme: t.title,
        }))
        setDbTrends(trendsMapped)
        setTrendsError(false)
      } else if (trendsRes.status === 'rejected') {
        console.error('Falha ao carregar tendências:', trendsRes.reason)
        setTrendsError(true)
      }
    } catch (e) {
      console.error('Falha ao carregar explorar:', e)
      setTrendsError(true)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [user?.id])

  const activeBrand = brands.find((b: any) => b.id === selectedBrandId) || brands[0]

  const handleSaveIdea = async (idea: SuggestedIdea) => {
    if (!user?.id) {
      toast({
        title: 'Faça login para salvar',
        description: 'É necessário estar autenticado para salvar ideias na sua conta.',
        variant: 'destructive',
      })
      return
    }

    const normalizedTitle = idea.title.trim().toLowerCase()
    const isAlreadySaved = savedIdeaTitles.has(normalizedTitle)

    if (isAlreadySaved) {
      toast({
        title: 'Ideia já salva!',
        description: `"${idea.title}" já está guardada na sua Biblioteca de Ideias.`,
      })
      return
    }

    setSavingId(idea.id)
    try {
      await createIdea({
        user: user.id,
        brand: activeBrand?.id || undefined,
        title: idea.title,
        description: idea.description,
        source: idea.category,
      })

      setSavedIdeaTitles((prev) => new Set(prev).add(normalizedTitle))
      toast({
        title: 'Ideia salva com sucesso! 💡',
        description: `"${idea.title}" foi adicionada à sua coleção. Você pode usá-la no Criador a qualquer momento.`,
      })
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar ideia',
        description: err?.message || 'Não foi possível salvar agora. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSavingId(null)
    }
  }

  const handleCreateFromIdea = (idea: SuggestedIdea) => {
    const prompt = idea.targetTheme || idea.title
    const fmt = idea.format || 'Post Feed'
    // Se o formato sugerido for vídeo/reels, vai para o criador de vídeos; se for imagem/carrossel, para imagens
    if (fmt === 'Reels') {
      navigate(`/app/criar/videos?prompt=${encodeURIComponent(prompt)}`)
    } else {
      navigate(
        `/app/criar/imagens?prompt=${encodeURIComponent(prompt)}&format=${encodeURIComponent(fmt)}`,
      )
    }
  }

  // Combina ideias estáticas com tendências vindas do PocketBase sem duplicar títulos
  const allIdeas = useMemo(() => {
    const combined = [...INSPIRATION_IDEAS]
    dbTrends.forEach((trend) => {
      if (
        !combined.some((c) => normalizeDiscoverText(c.title) === normalizeDiscoverText(trend.title))
      ) {
        combined.push(trend)
      }
    })
    return combined
  }, [dbTrends])

  // Categorias (segmentos) disponíveis com contagem base (sem filtros ativos)
  const categories = useMemo(() => {
    const set = new Set<string>()
    allIdeas.forEach((i) => i.category && set.add(i.category))
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [allIdeas])

  // Contagens por filtro — sempre sobre o acervo completo (padrão "Meus cursos")
  const counts = useMemo(() => {
    const origin: Record<OriginFilter, number> = { all: allIdeas.length, dates: 0, trending: 0 }
    const format: Record<FormatFilter, number> = {
      all: allIdeas.length,
      Reels: 0,
      Story: 0,
      Carrossel: 0,
      'Post Feed': 0,
    }
    const funnel: Record<FunnelFilter, number> = {
      all: allIdeas.length,
      Atração: 0,
      Autoridade: 0,
      Conversão: 0,
      Comunidade: 0,
    }
    const category: Record<string, number> = {}
    allIdeas.forEach((idea) => {
      if (idea.kind === 'date') origin.dates += 1
      else origin.trending += 1
      const fmt = (idea.format || '') as FormatFilter
      if (fmt in format) format[fmt] += 1
      const fnl = (idea.funnelObjective || '') as FunnelFilter
      if (fnl in funnel) funnel[fnl] += 1
      if (idea.category) category[idea.category] = (category[idea.category] || 0) + 1
    })
    return { origin, format, funnel, category }
  }, [allIdeas])

  // Busca Semântica Inteligente + filtros, com ranqueamento por relevância
  const { filteredIdeas, semanticMatchesMap } = useMemo(() => {
    const matchesMap = new Map<string, SemanticMatchResult>()
    const q = searchQuery.trim()

    const candidates = allIdeas.filter((idea) => {
      // 1. Filtro das abas principais (Todas / Datas / Em alta)
      if (activeFilter === 'dates' && idea.kind !== 'date') return false
      if (activeFilter === 'trending' && idea.kind !== 'trending' && idea.kind !== 'curated') {
        return false
      }

      // 2. Filtro de categoria/segmento
      if (categoryFilter !== 'all' && idea.category !== categoryFilter) return false

      // 3. Filtro de formato (Reels / Story / Carrossel / Post Feed)
      if (formatFilter !== 'all') {
        const ideaFmt = (idea.format || '').toLowerCase()
        if (!ideaFmt.includes(formatFilter.toLowerCase())) return false
      }

      // 4. Filtro de objetivo de funil (Atração / Autoridade / Conversão / Comunidade)
      if (funnelFilter !== 'all') {
        const ideaFunnel = idea.funnelObjective || ''
        const ideaCategory = idea.category || ''
        const matchesFunnel =
          ideaFunnel.toLowerCase() === funnelFilter.toLowerCase() ||
          ideaCategory.toLowerCase().includes(funnelFilter.toLowerCase())
        if (!matchesFunnel) return false
      }

      // 5. Busca semântica por texto / intenção (normaliza acentos via serviço)
      if (q) {
        const evaluation = evaluateIdeaRelevance(q, {
          title: idea.title,
          description: idea.description,
          category: idea.category,
          targetTheme: idea.targetTheme,
          format: idea.format,
          funnelObjective: idea.funnelObjective,
          badge: idea.badge,
          hashtags: idea.hashtags,
        })
        if (!evaluation.isMatch) return false
        matchesMap.set(idea.id, evaluation)
      }

      return true
    })

    // Ordenação: mais relevantes (score da busca; empate mantém origem) ou mais recentes
    if (sortOrder === 'recent') {
      // Novidades do banco de dados primeiro (tendências carregadas por último)
      candidates.sort((a, b) => {
        const aTrend = a.id.startsWith('trend-') ? 1 : 0
        const bTrend = b.id.startsWith('trend-') ? 1 : 0
        return bTrend - aTrend
      })
    } else if (q) {
      candidates.sort((a, b) => {
        const scoreA = matchesMap.get(a.id)?.score || 0
        const scoreB = matchesMap.get(b.id)?.score || 0
        return scoreB - scoreA
      })
    }

    return { filteredIdeas: candidates, semanticMatchesMap: matchesMap }
  }, [allIdeas, activeFilter, categoryFilter, formatFilter, funnelFilter, searchQuery, sortOrder])

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    formatFilter !== 'all' ||
    funnelFilter !== 'all' ||
    categoryFilter !== 'all' ||
    activeFilter !== 'all'

  const clearAllFilters = () => {
    setSearchQuery('')
    setFormatFilter('all')
    setFunnelFilter('all')
    setCategoryFilter('all')
    setActiveFilter('all')
    setSortOrder('relevance')
  }

  const handleToggleTag = (tag: string) => {
    const clean = tag.toLowerCase().replace(/^#+/, '')
    const current = normalizeDiscoverText(searchQuery).replace(/^#+/, '').trim()
    setSearchQuery(current === clean ? '' : tag)
  }

  const activeTag = normalizeDiscoverText(searchQuery).replace(/^#+/, '').trim()

  return (
    <div className="w-full max-w-full space-y-10 overflow-x-hidden pb-12">
      {/* 1. SEÇÃO: Comece por aqui */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Sparkles className="h-4 w-4" aria-hidden />
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                Comece por aqui
              </h1>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Escolha uma ferramenta rápida para criar, planejar ou organizar o conteúdo da sua
              marca.
            </p>
          </div>
          {activeBrand && (
            <Badge
              variant="outline"
              className="self-start border-primary/30 bg-primary/5 px-3 py-1 text-xs text-primary sm:self-auto"
            >
              Marca ativa: <span className="ml-1 font-bold">{activeBrand.name}</span>
            </Badge>
          )}
        </div>

        {/* Grid dos 5 cards principais: Novo/Vídeo com IA, Popular/Post ou carrossel, Inspiração, Calendário, Biblioteca */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {/* Card 1: Novo / Vídeo com IA */}
          <Link
            to="/app/criar/videos"
            className="group relative flex flex-col justify-between rounded-2xl border border-border bg-card/70 p-4 transition-all duration-200 hover:border-purple-500/50 hover:bg-card hover:shadow-lg"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 transition-transform group-hover:scale-105 dark:text-purple-400">
                  <Video className="h-5 w-5" aria-hidden />
                </div>
                <Badge className="bg-purple-600 text-[10px] font-bold uppercase tracking-wide text-white hover:bg-purple-600">
                  Novo
                </Badge>
              </div>
              <h3 className="text-base font-bold text-foreground transition-colors group-hover:text-purple-600">
                Vídeo com IA
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Roteiro, cenas e narração prontos em segundos para Reels, TikTok e Shorts.
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-xs font-semibold text-purple-600 dark:text-purple-400">
              <span>Criar vídeo</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                aria-hidden
              />
            </div>
          </Link>

          {/* Card 2: Popular / Post ou carrossel */}
          <Link
            to="/app/criar/imagens"
            className="group relative flex flex-col justify-between rounded-2xl border border-border bg-card/70 p-4 transition-all duration-200 hover:border-blue-500/50 hover:bg-card hover:shadow-lg"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 transition-transform group-hover:scale-105 dark:text-blue-400">
                  <FileImage className="h-5 w-5" aria-hidden />
                </div>
                <Badge className="bg-blue-600 text-[10px] font-bold uppercase tracking-wide text-white hover:bg-blue-600">
                  Popular
                </Badge>
              </div>
              <h3 className="text-base font-bold text-foreground transition-colors group-hover:text-blue-600">
                Post ou carrossel
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Uma arte ou vários slides com visual profissional e copywriting pronto.
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <span>Criar imagem</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                aria-hidden
              />
            </div>
          </Link>

          {/* Card 3: Inspiração */}
          <a
            href="#secao-inspiracao"
            onClick={(e) => {
              e.preventDefault()
              const el = document.getElementById('secao-inspiracao')
              el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
            className="group relative flex flex-col justify-between rounded-2xl border border-border bg-card/70 p-4 transition-all duration-200 hover:border-amber-500/50 hover:bg-card hover:shadow-lg"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 transition-transform group-hover:scale-105 dark:text-amber-400">
                  <Lightbulb className="h-5 w-5" aria-hidden />
                </div>
                <Badge
                  variant="outline"
                  className="border-amber-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-600"
                >
                  Ideias
                </Badge>
              </div>
              <h3 className="text-base font-bold text-foreground transition-colors group-hover:text-amber-600">
                Inspiração
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Ideias e tendências personalizadas para o nicho da sua marca.
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <span>Ver ideias</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                aria-hidden
              />
            </div>
          </a>

          {/* Card 4: Calendário */}
          <Link
            to="/app/calendar"
            className="group relative flex flex-col justify-between rounded-2xl border border-border bg-card/70 p-4 transition-all duration-200 hover:border-emerald-500/50 hover:bg-card hover:shadow-lg"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 transition-transform group-hover:scale-105 dark:text-emerald-400">
                  <CalendarIcon className="h-5 w-5" aria-hidden />
                </div>
                <Badge
                  variant="outline"
                  className="border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-600"
                >
                  Planejar
                </Badge>
              </div>
              <h3 className="text-base font-bold text-foreground transition-colors group-hover:text-emerald-600">
                Calendário
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Agende e publique nas redes no melhor horário para o seu público.
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <span>Abrir agenda</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                aria-hidden
              />
            </div>
          </Link>

          {/* Card 5: Biblioteca */}
          <Link
            to="/app/library"
            className="group relative flex flex-col justify-between rounded-2xl border border-border bg-card/70 p-4 transition-all duration-200 hover:border-indigo-500/50 hover:bg-card hover:shadow-lg"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 transition-transform group-hover:scale-105 dark:text-indigo-400">
                  <BookOpen className="h-5 w-5" aria-hidden />
                </div>
                <Badge
                  variant="outline"
                  className="border-indigo-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-600"
                >
                  Acervo
                </Badge>
              </div>
              <h3 className="text-base font-bold text-foreground transition-colors group-hover:text-indigo-600">
                Biblioteca
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Tudo o que você já criou: rascunhos, agendados e artes salvas.
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <span>Acessar acervo</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                aria-hidden
              />
            </div>
          </Link>
        </div>
      </section>

      {/* 2. BANNER: Um post, todas as redes */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-purple-900/40 via-purple-800/20 to-background p-6 shadow-xl sm:p-8 lg:p-10">
        <div className="pointer-events-none absolute -mr-10 -mt-10 right-0 top-0 h-80 w-80 rounded-full bg-purple-500/20 blur-3xl" />
        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-purple-300">
            <Zap className="h-3.5 w-3.5 text-purple-400" aria-hidden />
            Omnichannel Inteligente
          </div>
          <h2 className="text-2xl font-black tracking-tight text-foreground sm:text-4xl">
            Um post, todas as redes
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Crie uma vez. A IA adapta para o feed, o story e cada rede conectada, no tamanho certo
            de cada uma (Instagram, TikTok, LinkedIn, YouTube, Facebook e X).
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              asChild
              size="lg"
              className="gap-2 bg-primary font-bold text-primary-foreground shadow-md hover:bg-primary/90"
            >
              <Link to="/app/criar">
                <Wand2 className="h-4 w-4" aria-hidden />
                Criar conteúdo agora
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="border-purple-500/30 font-medium hover:bg-purple-500/10"
            >
              <Link to="/app/social-hub">
                <Share2 className="mr-2 h-4 w-4" aria-hidden />
                Conectar redes sociais
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* 3. BLOCO: Criar para todas as redes */}
      <section className="flex flex-col justify-between gap-6 rounded-2xl border border-border bg-card/60 p-6 shadow-sm sm:p-8 md:flex-row md:items-center">
        <div className="max-w-2xl space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <Layers className="h-4 w-4" aria-hidden />
            Criar para todas as redes
          </div>
          <h3 className="text-xl font-black text-foreground sm:text-2xl">Encontrou uma ideia?</h3>
          <p className="text-sm text-muted-foreground">
            Transforme o tema em conteúdo com a cara da sua marca em segundos, pronto para aprovação
            ou publicação.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <Button
            asChild
            size="lg"
            className="bg-primary px-6 font-bold text-primary-foreground shadow-md hover:bg-primary/90"
          >
            <Link to="/app/criar">
              <Sparkles className="mr-2 h-4 w-4" aria-hidden />
              Criar conteúdo
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="font-medium">
            <Link to="/app/templates">Templates prontos</Link>
          </Button>
        </div>
      </section>

      {/* 4. SEÇÃO: Inspiração (âncora #secao-inspiracao) */}
      <section id="secao-inspiracao" className="scroll-mt-6 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Lightbulb className="h-5 w-5 text-amber-500" aria-hidden />
              <h2 className="text-xl font-black text-foreground sm:text-2xl">Inspiração</h2>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              Tendências, datas, notícias e ideias com copywriting e formato prontos
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsWhatToPostModalOpen(true)}
              className="h-9 gap-1.5 rounded-xl border-purple-500/30 bg-purple-600/10 text-xs font-bold text-purple-700 hover:bg-purple-600/20 dark:text-purple-300"
            >
              <Sparkles className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" aria-hidden />
              <span>O que postar hoje? (IA)</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={loadData}
              disabled={isLoading}
              title="Atualizar ideias"
              aria-label="Atualizar ideias"
              className="h-9 w-9 rounded-xl p-0 text-muted-foreground hover:text-foreground"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden />
            </Button>
          </div>
        </div>

        {/* Busca em tempo real + filtros com contagem + ordenação */}
        <DiscoverFilterBar
          query={searchQuery}
          onQueryChange={setSearchQuery}
          origin={activeFilter}
          onOriginChange={setActiveFilter}
          format={formatFilter}
          onFormatChange={setFormatFilter}
          funnel={funnelFilter}
          onFunnelChange={setFunnelFilter}
          category={categoryFilter}
          onCategoryChange={setCategoryFilter}
          categories={categories}
          sort={sortOrder}
          onSortChange={setSortOrder}
          counts={counts}
          totalIdeas={allIdeas.length}
          visibleCount={filteredIdeas.length}
          hasActiveFilters={hasActiveFilters}
          onClearAll={clearAllFilters}
        />

        {/* Erro no carregamento de tendências — nunca falha em silêncio */}
        {!isLoading && trendsError && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3"
          >
            <p className="text-sm text-destructive">
              Não foi possível carregar as tendências do momento. Verifique sua conexão e tente
              novamente.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadData()}
              className="gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/20"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
              Tentar novamente
            </Button>
          </div>
        )}

        {/* Loading Skeleton */}
        {isLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i} className="overflow-hidden rounded-2xl border border-border bg-card/50">
                <Skeleton className="aspect-video w-full" />
                <CardContent className="space-y-3 p-5">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                </CardContent>
                <div className="mt-2 flex justify-between gap-2 border-t border-border/40 p-5 pt-0">
                  <Skeleton className="h-8 w-20" />
                  <Skeleton className="h-8 w-24" />
                </div>
              </Card>
            ))}
          </div>
        ) : allIdeas.length === 0 ? (
          /* Estado vazio: sem conteúdo nenhum (banco + estático vazios) */
          <Card className="space-y-4 rounded-2xl border-dashed border-2 bg-card/40 p-8 text-center sm:p-12">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-500">
              <Lightbulb className="h-6 w-6" aria-hidden />
            </div>
            <div className="mx-auto max-w-md space-y-1">
              <h3 className="text-lg font-bold text-foreground">Ainda não há ideias por aqui</h3>
              <p className="text-sm text-muted-foreground">
                Assim que novas tendências forem detectadas pela IA, elas aparecem nesta seção. Você
                já pode criar sua primeira ideia do zero agora mesmo.
              </p>
            </div>
            <div className="flex justify-center pt-2">
              <Button
                size="sm"
                onClick={() => navigate('/app/criar')}
                className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                <PlusCircle className="h-4 w-4" aria-hidden />
                Criar ideia do zero
              </Button>
            </div>
          </Card>
        ) : filteredIdeas.length === 0 ? (
          /* Estado vazio: sem resultado para os filtros/busca atuais */
          <Card className="space-y-4 rounded-2xl border-dashed border-2 bg-card/40 p-8 text-center sm:p-12">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-purple-500/10 text-purple-500">
              <SearchX className="h-6 w-6" aria-hidden />
            </div>
            <div className="mx-auto max-w-md space-y-1">
              <h3 className="text-lg font-bold text-foreground">Nenhuma ideia encontrada</h3>
              <p className="text-sm text-muted-foreground">
                {searchQuery.trim() ? (
                  <>
                    Nada para{' '}
                    <span className="font-semibold text-foreground">“{searchQuery.trim()}”</span>{' '}
                    com os filtros atuais. Tente outro termo (sem acento funciona igual), limpe os
                    filtros ou crie a ideia do zero.
                  </>
                ) : (
                  'Nenhuma ideia corresponde aos filtros selecionados. Limpe os filtros ou escolha outra categoria.'
                )}
              </p>
              {hasActiveFilters && (
                <div className="flex flex-wrap justify-center gap-1.5 pt-2">
                  {searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-muted/70"
                    >
                      <Hash className="h-3 w-3" aria-hidden />
                      Busca: “{searchQuery.trim()}”
                    </button>
                  )}
                  {categoryFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('all')}
                      className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-muted/70"
                    >
                      {categoryFilter}
                    </button>
                  )}
                  {formatFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setFormatFilter('all')}
                      className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-muted/70"
                    >
                      {formatFilter}
                    </button>
                  )}
                  {funnelFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setFunnelFilter('all')}
                      className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-muted/70"
                    >
                      {funnelFilter}
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Button variant="outline" size="sm" onClick={clearAllFilters}>
                Limpar filtros
              </Button>
              <Button
                size="sm"
                onClick={() => navigate('/app/criar')}
                className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                <PlusCircle className="h-4 w-4" aria-hidden />
                Criar ideia do zero
              </Button>
            </div>
          </Card>
        ) : (
          /* Grid de Ideias & Cards de Inspiração */
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredIdeas.map((idea) => (
              <IdeaCard
                key={idea.id}
                idea={idea}
                saved={savedIdeaTitles.has(idea.title.trim().toLowerCase())}
                saving={savingId === idea.id}
                matchReason={semanticMatchesMap.get(idea.id)?.matchReason}
                additionalBadge={semanticMatchesMap.get(idea.id)?.additionalBadge}
                activeTag={activeTag}
                onSave={() => void handleSaveIdea(idea)}
                onUse={() => handleCreateFromIdea(idea)}
                onToggleTag={handleToggleTag}
              />
            ))}
          </div>
        )}
      </section>

      {/* Modal O que postar hoje? (IA) com sincronização dos filtros da tela Explorar */}
      <WhatToPostTodayModal
        open={isWhatToPostModalOpen}
        onOpenChange={setIsWhatToPostModalOpen}
        brandName={activeBrand?.name || 'Sua Marca'}
        brandNiche={activeBrand?.segment || 'Geral'}
        brandTone={activeBrand?.tone || 'Profissional e dinâmico'}
        network="Instagram"
        initialFormat={formatFilter !== 'all' ? formatFilter : undefined}
        initialObjective={funnelFilter !== 'all' ? funnelFilter : undefined}
        onApplyIdea={(idea) => {
          setIsWhatToPostModalOpen(false)
          navigate(
            `/app/criar/imagens?prompt=${encodeURIComponent(idea.title)}&format=${encodeURIComponent(
              idea.format || 'Post Feed',
            )}`,
          )
        }}
      />
    </div>
  )
}
