import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  ListChecks,
  Loader2,
  LogIn,
  Share2,
  Star,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/context/AuthContext'
import {
  getPublishedCourseBySlug,
  listRatingStatsByCourse,
  type CtLabsCourse,
} from '@/services/ctlabs-courses'
import { CourseReviewsSection } from '@/components/courses/CourseReviewsAndProgress'
import { enrollInCourse, getMyEnrollment } from '@/services/catalog-import'

/**
 * PÁGINA DE VENDA de um curso (/app/cursos/:slug/venda): título, descrição,
 * atividades/módulos do catálogo e CTA principal "Inscrever-se gratuitamente"
 * (decisão do usuário: inscrição SEM pagamento). Sem login → redireciona para
 * /login?redirect= e volta ao curso após autenticar.
 */
export default function CourseSalesPage() {
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user, isAuthenticated } = useAuth()
  const [course, setCourse] = useState<CtLabsCourse | null>(null)
  const [loading, setLoading] = useState(true)
  const [rating, setRating] = useState<{ average: number; count: number } | null>(null)
  const [enrolled, setEnrolled] = useState(false)
  const [enrolling, setEnrolling] = useState(false)

  const loadRating = useCallback(async (courseId: string) => {
    try {
      const stats = await listRatingStatsByCourse()
      setRating(stats.get(courseId) || null)
    } catch {
      /* avaliações são opcionais na página de venda */
    }
  }, [])

  useEffect(() => {
    let mounted = true
    setLoading(true)
    getPublishedCourseBySlug(slug || '')
      .then(async (row) => {
        if (!mounted) return
        setCourse(row)
        if (row) await loadRating(row.id)
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [slug, loadRating])

  /** Recarrega a média do topo após o aluno avaliar. */
  const refreshRating = useCallback(() => {
    if (course) void loadRating(course.id)
  }, [course, loadRating])

  const loadEnrollment = useCallback(async () => {
    if (!course || !isAuthenticated || !user) {
      setEnrolled(false)
      return
    }
    const mine = await getMyEnrollment(course.id)
    setEnrolled(Boolean(mine))
  }, [course, isAuthenticated, user])

  useEffect(() => {
    void loadEnrollment()
  }, [loadEnrollment])

  const handleEnroll = async () => {
    if (!course) return
    // Não logado → login e volta para esta página de venda.
    if (!isAuthenticated) {
      navigate(`/login?redirect=${encodeURIComponent(`/app/cursos/${slug}/venda`)}`)
      return
    }
    setEnrolling(true)
    try {
      const res = await enrollInCourse(course.id)
      setEnrolled(true)
      toast({
        title: res.already ? 'Você já estava inscrito!' : 'Inscrição realizada!',
        description: `"${course.title}" está disponível no seu perfil de aluno.`,
      })
    } catch {
      toast({
        variant: 'destructive',
        title: 'Não foi possível concluir a inscrição',
        description: 'Tente novamente em instantes.',
      })
    } finally {
      setEnrolling(false)
    }
  }

  /** Compartilhar: copia o link da página de venda (mesmo padrão do catálogo). */
  const handleShare = (c: CtLabsCourse) => {
    const url = `${window.location.origin}/app/cursos/${c.slug}/venda`
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url)
      toast({
        title: 'Link copiado!',
        description: 'O link da página de venda foi copiado para sua área de transferência.',
      })
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 pb-12 animate-fade-in text-foreground max-w-3xl">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="aspect-video w-full rounded-2xl" />
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    )
  }

  if (!course) {
    return (
      <div className="pb-12 animate-fade-in text-foreground">
        <Card className="p-8 rounded-2xl text-center max-w-lg mx-auto">
          <BookOpen className="w-8 h-8 mx-auto text-muted-foreground" />
          <h1 className="mt-3 text-lg font-black">Curso não encontrado</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ele pode ter sido despublicado ou removido do catálogo.
          </p>
          <Button asChild className="mt-4 rounded-xl" variant="outline">
            <Link to="/app/cursos">
              <ArrowLeft className="w-4 h-4" />
              Voltar ao catálogo
            </Link>
          </Button>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-12 animate-fade-in text-foreground max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="rounded-xl -ml-2">
        <Link to="/app/cursos">
          <ArrowLeft className="w-4 h-4" />
          Catálogo de Cursos
        </Link>
      </Button>

      {/* Capa + título + descrição */}
      <article className="space-y-4">
        <div className="relative aspect-video w-full rounded-2xl overflow-hidden border border-border/80 bg-muted">
          {course.thumb_url ? (
            <img
              src={course.thumb_url}
              alt={`Capa do curso ${course.title}`}
              width={1280}
              height={720}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
              <GraduationCap className="w-12 h-12" />
            </div>
          )}
        </div>

        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {course.category && (
              <Badge variant="outline" className="text-[10px] font-bold">
                {course.category}
              </Badge>
            )}
            <Badge className="bg-emerald-600 text-white text-[10px] font-bold">
              Inscrição gratuita
            </Badge>
            {course.featured && (
              <Badge className="gap-1 bg-primary text-primary-foreground">
                <Star className="w-3 h-3" />
                Destaque
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight flex-1 min-w-0">{course.title}</h1>
            {/* Compartilhar: copia o link desta página de venda (padrão do catálogo) */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl shrink-0 gap-1.5"
              aria-label={`Compartilhar a página de venda do curso ${course.title}`}
              onClick={() => handleShare(course)}
            >
              <Share2 className="w-4 h-4" aria-hidden />
              Compartilhar
            </Button>
          </div>
          {rating && rating.count > 0 && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden />
              <span className="font-semibold text-foreground">{rating.average.toFixed(1)}</span>
              <span>({rating.count} avaliações)</span>
            </div>
          )}
        </header>

        {course.description && (
          <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
            {course.description}
          </p>
        )}
      </article>

      <Separator />

      {/* CTA principal: inscrição gratuita (sem pagamento) */}
      <section aria-labelledby="enroll-heading" className="space-y-3">
        <h2 id="enroll-heading" className="sr-only">
          Inscrição
        </h2>
        {enrolled ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden />
            <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
              Inscrito neste curso
            </p>
            <Button asChild size="sm" className="rounded-xl font-bold ml-auto">
              <Link to="/app/cursos">
                <BookOpen className="w-4 h-4" />
                Ir para o curso
              </Link>
            </Button>
          </div>
        ) : (
          <Button
            size="lg"
            className="rounded-xl font-black w-full sm:w-auto"
            data-testid="enroll-button"
            onClick={handleEnroll}
            disabled={enrolling}
          >
            {enrolling ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
            ) : isAuthenticated ? (
              <CheckCircle2 className="w-4 h-4" aria-hidden />
            ) : (
              <LogIn className="w-4 h-4" aria-hidden />
            )}
            {isAuthenticated ? 'Inscrever-se gratuitamente' : 'Entrar para se inscrever'}
          </Button>
        )}
        {!isAuthenticated && !enrolled && (
          <p className="text-xs text-muted-foreground">
            Você precisa entrar na sua conta para se inscrever — voltamos para esta página depois do
            login.
          </p>
        )}
      </section>

      <Separator />

      {/* Atividades/módulos vindos do catálogo */}
      {course.items.length > 0 && (
        <section aria-labelledby="items-heading" className="space-y-3">
          <h2 id="items-heading" className="flex items-center gap-2 text-lg font-bold">
            <ListChecks className="w-5 h-5 text-primary" aria-hidden />
            O que você vai aprender
            <span className="text-sm font-medium text-muted-foreground">
              ({course.items.length} {course.items.length === 1 ? 'atividade' : 'atividades'})
            </span>
          </h2>
          <ol className="space-y-2">
            {course.items.map((item, index) => (
              <li
                key={item.key}
                className="flex items-start gap-3 rounded-xl border border-border/60 bg-card p-3"
              >
                <span className="mt-0.5 flex w-6 h-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-black text-primary">
                  {index + 1}
                </span>
                <span className="text-sm leading-relaxed">{item.title}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <Separator />

      {/* Avaliações: média geral + formulário do aluno (estrelas + comentário, com edição) */}
      <CourseReviewsSection courseId={course.id} onStatsChange={refreshRating} />
    </div>
  )
}
