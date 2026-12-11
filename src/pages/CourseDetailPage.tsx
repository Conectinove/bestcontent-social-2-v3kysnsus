import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, GraduationCap, Star, BookOpen } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  getPublishedCourseBySlug,
  listRatingStatsByCourse,
  type CtLabsCourse,
} from '@/services/ctlabs-courses'
import { getMyCourseProgress } from '@/services/course-progress'
import { Separator } from '@/components/ui/separator'
import {
  CourseProgressSection,
  CourseReviewsSection,
} from '@/components/courses/CourseReviewsAndProgress'
import {
  CertificateDialog,
  formatCertificateDate,
  useCertificateLayout,
} from '@/components/courses/CertificateView'
import {
  ensureCertificate,
  getMyCertificate,
  type CourseCertificate,
} from '@/services/course-certificates'
import { useAuth } from '@/context/AuthContext'
import { CourseStudyPlanButton } from '@/components/courses/CourseStudyPlanButton'
import { getMyWeeklyGoal } from '@/services/course-weekly-goals'

/**
 * Página de DETALHE público de um curso (/app/cursos/:slug): capa, categoria,
 * descrição e botão de ação. Só cursos publicados (404 amigável caso contrário).
 */
export default function CourseDetailPage() {
  const { slug } = useParams<{ slug: string }>()
  const certificateLayout = useCertificateLayout()
  const [course, setCourse] = useState<CtLabsCourse | null>(null)
  const [loading, setLoading] = useState(true)
  /** Média/contagem de avaliações exibida no topo (recarrega após avaliar). */
  const [rating, setRating] = useState<{ average: number; count: number } | null>(null)
  /** Certificado do aluno logado para este curso (null quando <100% ou sem login). */
  const [certificate, setCertificate] = useState<CourseCertificate | null>(null)
  const [certOpen, setCertOpen] = useState(false)
  /** Meta semanal do aluno (course_weekly_goals, 0171) — entra no PDF do plano. */
  const [weeklyGoal, setWeeklyGoal] = useState<number | null>(null)
  /** Aluno chegou a 100% de conclusão → libera o formulário de avaliação. */
  const [courseCompleted, setCourseCompleted] = useState(false)
  const { user, isAuthenticated } = useAuth()

  useEffect(() => {
    let alive = true
    if (!isAuthenticated || !user) return
    getMyWeeklyGoal(user.id)
      .then((res) => {
        if (alive) setWeeklyGoal(res ? res.goal.target : null)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [isAuthenticated, user])

  const loadCourse = useCallback(async () => {
    const row = await getPublishedCourseBySlug(slug || '')
    setCourse(row)
    return row
  }, [slug])

  const loadRating = useCallback(async (courseId: string) => {
    try {
      const stats = await listRatingStatsByCourse()
      setRating(stats.get(courseId) || { average: 0, count: 0 })
    } catch {
      setRating(null)
    }
  }, [])

  useEffect(() => {
    let mounted = true
    setLoading(true)
    loadCourse()
      .then(async (row) => {
        if (mounted && row) await loadRating(row.id)
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [slug, loadCourse, loadRating])

  const loadCertificate = useCallback(async () => {
    if (!course || !isAuthenticated || !user) {
      setCertificate(null)
      return
    }
    let cert = await getMyCertificate(course.id, user.id)
    // Mesma regra do portal (getCourseSituation em MyCourseCard): certificado
    // OU percent >= 100. Se o progresso já está concluído mas o certificado
    // nunca foi emitido (fluxo antigo), emite na hora para o card aparecer.
    if (!cert) {
      const progress = await getMyCourseProgress(course.id, user.id)
      if (progress && (progress.percent >= 100 || progress.completed_at)) {
        cert = await ensureCertificate({
          courseId: course.id,
          userId: user.id,
          userName: user.name || user.email,
          courseTitle: course.title,
          completedAt: progress.completed_at || new Date().toISOString(),
        })
      }
    }
    setCertificate(cert)
  }, [course, isAuthenticated, user])

  useEffect(() => {
    void loadCertificate()
  }, [loadCertificate])

  const refreshRating = useCallback(() => {
    if (course) loadRating(course.id)
  }, [course, loadRating])

  if (loading) {
    return (
      <div className="space-y-4 pb-12 animate-fade-in text-foreground">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="aspect-video w-full max-w-3xl rounded-2xl" />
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

  const actionUrl = course.link_url || '/app/cursos'

  return (
    <div className="space-y-5 pb-12 animate-fade-in text-foreground max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="rounded-xl -ml-2">
        <Link to="/app/cursos">
          <ArrowLeft className="w-4 h-4" />
          Catálogo de Cursos
        </Link>
      </Button>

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
            {course.featured && (
              <Badge className="gap-1 bg-primary text-primary-foreground">
                <Star className="w-3 h-3" />
                Destaque
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-black tracking-tight">{course.title}</h1>
          {/* Média geral de avaliações do curso (atualiza após o aluno avaliar) */}
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden />
            <span className="font-semibold text-foreground">
              {rating && rating.count > 0 ? rating.average.toFixed(1) : '—'}
            </span>
            <span>
              {rating && rating.count > 0
                ? `(${rating.count} avaliação${rating.count > 1 ? 'ões' : ''})`
                : 'Ainda sem avaliações'}
            </span>
          </div>
        </header>

        {course.description && (
          <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
            {course.description}
          </p>
        )}

        <div className="flex flex-wrap gap-2 pt-2">
          <Button asChild className="rounded-xl font-black">
            <Link to={`/app/cursos/${course.slug}/venda`}>
              <GraduationCap className="w-4 h-4" />
              Ver página de venda e se inscrever
            </Link>
          </Button>
          <Button asChild variant="outline" className="rounded-xl font-bold">
            <a
              href={actionUrl}
              {...(isExternal(actionUrl) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            >
              <BookOpen className="w-4 h-4" />
              Acessar curso
            </a>
          </Button>
          {course.items.length > 0 && (
            <CourseStudyPlanButton
              courseTitle={course.title}
              instrutor={course.instrutor || ''}
              items={course.items}
              weeklyGoal={weeklyGoal}
            />
          )}
        </div>
      </article>

      <Separator />

      {/* Certificado: exibido quando o progresso atinge 100% (course_certificates) */}
      {isAuthenticated && certificate && (
        <section aria-labelledby="cert-heading" className="space-y-3">
          <h2 id="cert-heading" className="text-lg font-semibold">
            Certificado de conclusão
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
            <div>
              <p className="text-sm font-semibold">
                Parabéns! Você concluiu este curso em{' '}
                {formatCertificateDate(certificate.completed_at || certificate.created)}.
              </p>
              <p className="text-xs text-muted-foreground">
                Código de verificação: <span className="font-mono">{certificate.code}</span>
              </p>
            </div>
            <Button size="sm" onClick={() => setCertOpen(true)}>
              Ver certificado
            </Button>
          </div>
        </section>
      )}

      {/* Progresso do aluno (checkbox de aulas + barra de %) — persistido no banco.
          percent recalculado no client filtrando aulas 'rascunho' (invisíveis ao aluno). */}
      <CourseProgressSection
        courseId={course.id}
        courseTitle={course.title}
        courseItems={course.items || []}
        onPercentChange={(percent) => {
          setCourseCompleted(percent >= 100)
          // Chegou a 100%: garante o certificado e recarrega o estado
          if (percent >= 100 && user && course) {
            void ensureCertificate({
              courseId: course.id,
              userId: user.id,
              userName: user.name || user.email,
              courseTitle: course.title,
              completedAt: new Date().toISOString(),
            }).then(() => loadCertificate())
          }
        }}
      />

      <Separator />

      {/* Avaliações: média geral + formulário do aluno + lista.
          Formulário liberado quando o aluno concluiu 100% do curso (ou já avaliou). */}
      <CourseReviewsSection
        courseId={course.id}
        courseCompleted={courseCompleted}
        onStatsChange={refreshRating}
      />

      <CertificateDialog
        cert={certificate}
        open={certOpen}
        onOpenChange={setCertOpen}
        layout={certificateLayout ?? undefined}
      />
    </div>
  )
}

function isExternal(url: string): boolean {
  return /^https?:\/\//i.test(url)
}
