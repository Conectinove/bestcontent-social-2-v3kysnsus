import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Award,
  BookOpen,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  LayoutDashboard,
  Star,
  User as UserIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/context/AuthContext'
import { pb } from '@/lib/client'
import { loadStudentProfile, type StudentCourseEnrollment } from '@/services/student-profile'
import { CertificateDialog, formatCertificateDate } from '@/components/courses/CertificateView'
import type { CourseCertificate } from '@/services/course-certificates'
import type { CtLabsCourse } from '@/services/ctlabs-courses'
import type { CourseProgress } from '@/services/course-progress'
import { ProgressDetailItems } from '@/components/courses/ProgressDetailItems'
import { UpcomingActivities, type UpcomingActivity } from '@/components/courses/UpcomingActivities'
import { listUpcomingDeadlines } from '@/services/course-deadlines'

/**
 * DASHBOARD DO ALUNO (/app/meus-cursos): matrículas da coleção
 * course_enrollments (0166) com % de progresso (course_progress), badge de
 * certificado (course_certificates) e nota dada (course_reviews). Cada curso
 * tem barra de progresso + botão "Continuar" → /app/cursos/:slug.
 */
export default function MyCoursesPage() {
  const { user, isAuthenticated } = useAuth()
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<StudentCourseEnrollment[]>([])
  const [certOpen, setCertOpen] = useState(false)
  const [activeCert, setActiveCert] = useState<CourseCertificate | null>(null)
  /** Id do curso com o detalhe por aula expandido (null = todos recolhidos). */
  const [expanded, setExpanded] = useState<string | null>(null)
  /** Prazos futuros (course_deadlines) para "Próximas atividades". */
  const [activities, setActivities] = useState<UpcomingActivity[]>([])
  const [activitiesLoading, setActivitiesLoading] = useState(true)

  useEffect(() => {
    let alive = true
    if (!isAuthenticated || !user) {
      setLoading(false)
      return
    }
    setLoading(true)
    Promise.all([
      loadStudentProfile(user.id),
      // Matrículas (0166) — fonte oficial do "Meus cursos".
      pb.collection('course_enrollments').getFullList({
        filter: `user = "${user.id}"`,
        sort: '-created',
        expand: 'course',
      }),
    ])
      .then(([profile, enrollmentRows]) => {
        if (!alive) return
        const byCourse = new Map(profile.enrollments.map((e) => [e.courseId, e]))
        const merged: StudentCourseEnrollment[] = []
        const seen = new Set<string>()
        // 1) matrículas (ordem de inscrição, mais recente primeiro)
        const enrollmentRecs = enrollmentRows as unknown as {
          course?: string
          expand?: { course?: CtLabsCourse }
        }[]
        for (const rec of enrollmentRecs) {
          const courseId = String(rec.course || '')
          if (!courseId || seen.has(courseId)) continue
          seen.add(courseId)
          const course = rec.expand?.course || null
          const known = byCourse.get(courseId)
          merged.push({
            courseId,
            course: course || known?.course || null,
            progress: known?.progress || emptyProgress(courseId, user.id),
            certificate: known?.certificate || null,
            myRating: known?.myRating || 0,
          })
        }
        // 2) histórico do perfil (progresso/avaliação sem matrícula registrada)
        for (const e of profile.enrollments) {
          if (!seen.has(e.courseId)) {
            seen.add(e.courseId)
            merged.push(e)
          }
        }
        setRows(merged)
      })
      .catch(() => {
        if (alive) setRows([])
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [isAuthenticated, user])

  const loadActivities = useCallback(async () => {
    if (!isAuthenticated || !user) return
    setActivitiesLoading(true)
    try {
      const deadlines = await listUpcomingDeadlines()
      const mapped: UpcomingActivity[] = deadlines.map((d) => ({
        id: `${d.course}:${d.item_key}`,
        courseTitle: d.expand?.course?.title || d.item_title,
        courseSlug: d.expand?.course?.slug || '',
        itemKey: d.item_key,
        lessonTitle: d.item_title,
        date: d.due_date,
      }))
      setActivities(mapped)
    } catch {
      setActivities([])
    } finally {
      setActivitiesLoading(false)
    }
  }, [isAuthenticated, user])

  useEffect(() => {
    let alive = true
    if (!isAuthenticated || !user) {
      setActivitiesLoading(false)
      return
    }
    void loadActivities()
    return () => {
      alive = false
    }
  }, [isAuthenticated, user, loadActivities])

  if (!isAuthenticated || !user) {
    return (
      <div className="pb-12 animate-fade-in text-foreground">
        <Card className="mx-auto max-w-lg rounded-2xl p-8 text-center">
          <UserIcon className="mx-auto h-8 w-8 text-muted-foreground" />
          <h1 className="mt-3 text-lg font-black">Entre na sua conta</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            O dashboard do aluno mostra seus cursos, progresso e certificados.
          </p>
          <Button asChild className="mt-4 rounded-xl">
            <Link to="/auth/login">Fazer login</Link>
          </Button>
        </Card>
      </div>
    )
  }

  const certificates = rows.filter((r) => r.certificate)
  const concluded = rows.filter((r) => r.progress.percent >= 100).length

  return (
    <div className="space-y-6 pb-12 animate-fade-in text-foreground">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <LayoutDashboard className="w-5 h-5" />
          </span>
          <h1 className="text-xl font-black tracking-tight">Meus cursos</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Acompanhe seu progresso, certificados e continue de onde parou.
        </p>
      </header>

      {/* Resumo */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="rounded-2xl p-4 text-center">
          <p className="text-2xl font-bold text-primary">{rows.length}</p>
          <p className="text-xs text-muted-foreground">Matrículas</p>
        </Card>
        <Card className="rounded-2xl p-4 text-center">
          <p className="text-2xl font-bold text-primary">{concluded}</p>
          <p className="text-xs text-muted-foreground">Concluídos</p>
        </Card>
        <Card className="rounded-2xl p-4 text-center">
          <p className="text-2xl font-bold text-primary">{certificates.length}</p>
          <p className="text-xs text-muted-foreground">Certificados</p>
        </Card>
      </div>

      {/* Próximas atividades (prazos planejados pelo aluno, com ação de calendário) */}
      <UpcomingActivities activities={activities} loading={activitiesLoading} />

      {/* Certificados conquistados */}
      {!loading && certificates.length > 0 && (
        <section aria-labelledby="certs-heading" className="space-y-3">
          <h2 id="certs-heading" className="text-lg font-semibold">
            Certificados
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {certificates.map((r) => (
              <li key={r.certificate!.id}>
                <Card className="flex h-full items-center gap-3 rounded-xl border-primary/30 bg-primary/5 p-4">
                  <Award className="h-8 w-8 shrink-0 text-primary" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {r.course?.title || r.certificate!.course_title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Concluído em{' '}
                      {formatCertificateDate(r.certificate!.completed_at || r.certificate!.created)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setActiveCert(r.certificate)
                      setCertOpen(true)
                    }}
                  >
                    Ver
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Lista de cursos */}
      <section aria-labelledby="courses-heading" className="space-y-3">
        <h2 id="courses-heading" className="text-lg font-semibold">
          Meus cursos
        </h2>
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        ) : rows.length === 0 ? (
          <Card className="rounded-2xl p-8 text-center">
            <GraduationCap className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm font-semibold">
              Você ainda não se inscreveu em nenhum curso
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Explore o catálogo e inscreva-se gratuitamente.
            </p>
            <Button asChild className="mt-4 rounded-xl">
              <Link to="/app/cursos">
                <BookOpen className="mr-1 h-4 w-4" />
                Ver catálogo
              </Link>
            </Button>
          </Card>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.courseId}>
                <Card className="rounded-xl p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold">
                          {r.course?.title || 'Curso removido do catálogo'}
                        </p>
                        {r.progress.percent >= 100 ? (
                          <Badge className="gap-1 bg-primary/15 text-primary" variant="secondary">
                            <Award className="h-3 w-3" /> Concluído
                          </Badge>
                        ) : r.progress.percent > 0 ? (
                          <Badge variant="outline" className="text-[10px] font-bold">
                            Em andamento
                          </Badge>
                        ) : null}
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <Progress
                          value={r.progress.percent}
                          className="h-2 flex-1"
                          aria-label={`${r.progress.percent}% concluído`}
                        />
                        <span className="text-xs font-semibold tabular-nums">
                          {r.progress.percent}%
                        </span>
                        {r.myRating > 0 && (
                          <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden />
                            {r.myRating}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {r.course ? (
                        <Button asChild size="sm" className="rounded-xl font-bold">
                          <Link to={`/app/cursos/${r.course.slug}`}>Continuar</Link>
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-xl"
                        aria-expanded={expanded === r.courseId}
                        aria-label={`${expanded === r.courseId ? 'Ocultar' : 'Ver'} detalhe das aulas de ${r.course?.title || 'curso'}`}
                        onClick={() => setExpanded(expanded === r.courseId ? null : r.courseId)}
                      >
                        {expanded === r.courseId ? (
                          <ChevronDown className="h-4 w-4" aria-hidden />
                        ) : (
                          <ChevronRight className="h-4 w-4" aria-hidden />
                        )}
                        Detalhe
                      </Button>
                    </div>
                  </div>
                  {expanded === r.courseId && (
                    <div className="mt-3 border-t pt-3">
                      <ProgressDetailItems
                        items={r.course?.items || []}
                        calendar={{
                          courseId: r.courseId,
                          courseTitle: r.course?.title || '',
                          onCreated: () => {
                            void loadActivities()
                          },
                        }}
                        data={{
                          percent: r.progress.percent,
                          completedItems: r.progress.completed_items || [],
                          completedAt: r.progress.completed_at,
                          updatedAt: r.progress.updated,
                        }}
                      />
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CertificateDialog cert={activeCert} open={certOpen} onOpenChange={setCertOpen} />
    </div>
  )
}

function emptyProgress(courseId: string, userId: string): CourseProgress {
  return {
    id: '',
    course: courseId,
    user: userId,
    completed_items: [],
    percent: 0,
  }
}
