import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  GraduationCap,
  Search,
  Share2,
  SlidersHorizontal,
  Star,
  BookOpen,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  listPublishedCourses,
  listRatingStatsByCourse,
  COURSE_CATEGORIES,
  type CtLabsCourse,
} from '@/services/ctlabs-courses'
import { Progress } from '@/components/ui/progress'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'

/** Opções do filtro "nota mínima" e da ordenação do catálogo. */
const MIN_RATING_OPTIONS = [
  { value: '0', label: 'Qualquer nota' },
  { value: '3', label: '3+ estrelas' },
  { value: '4', label: '4+ estrelas' },
  { value: '4.5', label: '4.5+ estrelas' },
]

const SORT_OPTIONS = [
  { value: 'relevance', label: 'Relevância (destaques)' },
  { value: 'rating', label: 'Melhor avaliados' },
  { value: 'recent', label: 'Mais recentes' },
]

/** Rótulo legível do segmento (categoria) gravado no curso. */
function categoryLabel(value?: string): string {
  return COURSE_CATEGORIES.find((c) => c.value === value)?.label || value || ''
}

/**
 * Listagem pública de cursos (/app/cursos): somente PUBLICADOS, com busca por
 * texto, filtro por SEGMENTO (categoria do curso), nota mínima, ordenação e
 * destaque. Destaques primeiro (ordem do banco).
 */
export default function CoursesCatalogPage() {
  const { toast } = useToast()
  const [courses, setCourses] = useState<CtLabsCourse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [featuredOnly, setFeaturedOnly] = useState(false)
  const [minRating, setMinRating] = useState('0')
  const [sortBy, setSortBy] = useState('relevance')
  const [ratingStats, setRatingStats] = useState<Map<string, { average: number; count: number }>>(
    new Map(),
  )

  useEffect(() => {
    let mounted = true
    Promise.all([listPublishedCourses(), listRatingStatsByCourse().catch(() => new Map())])
      .then(([rows, stats]) => {
        if (!mounted) return
        setCourses(rows)
        setRatingStats(stats)
      })
      .catch(() => {
        if (mounted) setError('Não foi possível carregar o catálogo agora. Tente novamente.')
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [])

  // Segmentos disponíveis = categorias realmente presentes nos cursos publicados
  // (label legível via COURSE_CATEGORIES; valores fora do select aparecem como vêm).
  const segments = useMemo(() => {
    const set = new Set<string>()
    for (const c of courses) if (c.category) set.add(c.category)
    return Array.from(set).sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b)))
  }, [courses])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const min = Number(minRating) || 0
    const list = courses.filter((c) => {
      if (featuredOnly && !c.featured) return false
      if (category !== 'all' && c.category !== category) return false
      if (min > 0) {
        const stat = ratingStats.get(c.id)
        // Sem avaliações não atende "nota mínima"
        if (!stat || stat.average < min) return false
      }
      if (q) {
        const hay = `${c.title} ${c.description} ${c.category}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    if (sortBy === 'rating') {
      list.sort(
        (a, b) =>
          (ratingStats.get(b.id)?.average || 0) - (ratingStats.get(a.id)?.average || 0) ||
          a.title.localeCompare(b.title),
      )
    } else if (sortBy === 'recent') {
      list.sort((a, b) => String(b.created || '').localeCompare(String(a.created || '')))
    }
    return list
  }, [courses, query, category, featuredOnly, minRating, sortBy, ratingStats])

  const handleShare = (course: CtLabsCourse) => {
    const url = `${window.location.origin}/app/cursos/${course.slug}/venda`
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url)
      toast({
        title: 'Link copiado!',
        description: 'O link da página de venda foi copiado para sua área de transferência.',
      })
    }
  }

  return (
    <div className="space-y-6 pb-12 animate-fade-in text-foreground">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </span>
          <h1 className="text-xl font-black tracking-tight">Catálogo de Cursos</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Busque e filtre os cursos publicados — destaque em primeiro lugar.
        </p>
      </header>

      {/* Busca avançada: texto + segmento + nota + ordenação + destaque (publicado já vem filtrado do banco) */}
      <Card className="p-4 rounded-2xl border border-border/80 bg-card">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="relative lg:col-span-3 sm:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por título, descrição ou categoria…"
              className="pl-9"
              type="search"
              aria-label="Buscar cursos"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filter-segment" className="sr-only">
              Filtrar por segmento
            </Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="filter-segment" aria-label="Filtrar por segmento">
                <SelectValue placeholder="Todos os segmentos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os segmentos</SelectItem>
                {segments.map((seg) => (
                  <SelectItem key={seg} value={seg}>
                    {categoryLabel(seg)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filter-min-rating" className="sr-only">
              Nota mínima
            </Label>
            <Select value={minRating} onValueChange={setMinRating}>
              <SelectTrigger id="filter-min-rating" aria-label="Filtrar por nota mínima">
                <SelectValue placeholder="Qualquer nota" />
              </SelectTrigger>
              <SelectContent>
                {MIN_RATING_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filter-sort" className="sr-only">
              Ordenação
            </Label>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger id="filter-sort" aria-label="Ordenar catálogo">
                <SelectValue placeholder="Relevância" />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={featuredOnly ? 'default' : 'outline'}
              size="sm"
              className="rounded-xl text-xs font-bold gap-1.5 w-full"
              onClick={() => setFeaturedOnly((v) => !v)}
              aria-pressed={featuredOnly}
            >
              <Star className="w-3.5 h-3.5" />
              {featuredOnly ? 'Somente destaques' : 'Todos'}
            </Button>
          </div>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          {filtered.length} de {courses.length} curso(s) publicado(s)
        </p>
      </Card>

      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="p-4 rounded-2xl space-y-3">
              <Skeleton className="h-32 w-full rounded-xl" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </Card>
          ))}
        </div>
      )}

      {error && (
        <div
          className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
          role="alert"
        >
          {error}
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <Card className="p-8 rounded-2xl text-center">
          <BookOpen className="w-8 h-8 mx-auto text-muted-foreground" />
          <p className="mt-3 text-sm font-semibold">Nenhum curso encontrado</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {courses.length === 0
              ? 'Ainda não há cursos publicados no catálogo.'
              : 'Tente outro termo de busca ou remova os filtros.'}
          </p>
        </Card>
      )}

      {!loading && filtered.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((course) => (
            <Card
              key={course.id}
              className="group rounded-2xl border border-border/80 bg-card overflow-hidden p-0 hover:border-primary/50 transition-colors"
            >
              <Link
                to={`/app/cursos/${course.slug}`}
                className="block focus-visible:outline-2 focus-visible:outline-primary"
              >
                <div className="relative aspect-video w-full bg-muted">
                  {course.thumb_url ? (
                    <img
                      src={course.thumb_url}
                      alt={`Capa do curso ${course.title}`}
                      width={640}
                      height={360}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                      <GraduationCap className="w-10 h-10" />
                    </div>
                  )}
                  {course.featured && (
                    <Badge className="absolute top-2 left-2 gap-1 bg-primary text-primary-foreground">
                      <Star className="w-3 h-3" />
                      Destaque
                    </Badge>
                  )}
                </div>
              </Link>
              <div className="p-4 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  {course.category ? (
                    <Badge variant="outline" className="text-[10px] font-bold">
                      {categoryLabel(course.category)}
                    </Badge>
                  ) : (
                    <span />
                  )}
                  {/* Compartilhar: copia o link direto da página de venda */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-primary shrink-0"
                    aria-label={`Compartilhar a página de venda do curso ${course.title}`}
                    onClick={() => handleShare(course)}
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden />
                  </Button>
                </div>
                <Link to={`/app/cursos/${course.slug}`} className="block group/title">
                  <h2 className="text-sm font-black leading-snug group-hover:text-primary transition-colors">
                    {course.title}
                  </h2>
                </Link>
                {(() => {
                  const stat = ratingStats.get(course.id)
                  return stat && stat.count > 0 ? (
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-hidden />
                      <span className="font-semibold text-foreground">
                        {stat.average.toFixed(1)}
                      </span>
                      <span>({stat.count})</span>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">Sem avaliações</p>
                  )
                })()}
                {course.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2">{course.description}</p>
                )}
                {/* CTA claro para a página de venda (inscrição gratuita) */}
                <Link
                  to={`/app/cursos/${course.slug}/venda`}
                  className="pt-1 inline-flex items-center gap-1.5 text-xs font-bold text-primary group-hover:gap-2.5 transition-all focus-visible:outline-2 focus-visible:outline-primary"
                >
                  Ver curso e se inscrever
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
