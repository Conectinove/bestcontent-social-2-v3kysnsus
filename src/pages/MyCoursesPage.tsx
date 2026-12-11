import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Award,
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  PlayCircle,
  Search,
  TrendingUp,
  User as UserIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/context/AuthContext'
import { pb } from '@/lib/client'
import { loadStudentProfile, type StudentCourseEnrollment } from '@/services/student-profile'
import {
  CertificateDialog,
  formatCertificateDate,
  useCertificateLayout,
} from '@/components/courses/CertificateView'
import type { CourseCertificate } from '@/services/course-certificates'
import type { CtLabsCourse } from '@/services/ctlabs-courses'
import { COURSE_CATEGORIES } from '@/services/ctlabs-courses'
import type { CourseProgress } from '@/services/course-progress'
import {
  MyCourseCard,
  getCourseSituation,
  SITUATION_LABEL,
  type CourseSituation,
} from '@/components/courses/MyCourseCard'
import { UpcomingActivities, type UpcomingActivity } from '@/components/courses/UpcomingActivities'
import { StudentProgressPanel } from '@/components/courses/StudentProgressPanel'
import { listUpcomingDeadlines } from '@/services/course-deadlines'
import { WeeklyGoalCard } from '@/components/courses/WeeklyGoalCard'
import { CourseStudyPlanButton } from '@/components/courses/CourseStudyPlanButton'
import { getMyWeeklyGoal } from '@/services/course-weekly-goals'
import { cn } from '@/lib/utils'

/**
 * DASHBOARD DO ALUNO (/app/meus-cursos): matrículas da coleção
 * course_enrollments (0166) com % de progresso (course_progress), badge de
 * certificado (course_certificates) e nota dada (course_reviews). Cards com
 * hierarquia (capa, título, instrutor, %, aulas), filtros por situação, busca
 * por título, resumo no topo e "Próximas atividades" (prazos do Google
 * Calendar). Cada curso tem botão "Continuar"/"Começar" → /app/cursos/:slug.
 */

type SituationFilter = 'all' | CourseSituation

const SITUATION_FILTERS: { value: SituationFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'andamento', label: 'Em andamento' },
  { value: 'concluido', label: 'Concluídos' },
  { value: 'nao_iniciado', label: 'Não iniciados' },
]

function normalizeText(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Rótulo legível da categoria do curso (Design, Marketing, Vídeo, IA, Geral…). */
function courseCategoryLabel(value?: string): string {
  return COURSE_CATEGORIES.find((c) => c.value === value)?.label || value || 'Sem categoria'
}

export default function MyCoursesPage() {
  const { user, isAuthenticated } = useAuth()
  const certificateLayout = useCertificateLayout()
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<StudentCourseEnrollment[]>([])
  const [certOpen, setCertOpen] = useState(false)
  const [activeCert, setActiveCert] = useState<CourseCertificate | null>(null)
  /** Id do curso com o detalhe por aula expandido (null = todos recolhidos). */
  const [expanded, setExpanded] = useState<string | null>(null)
  /** Filtro por situação + categoria + busca por título (combináveis). */
  const [situation, setSituation] = useState<SituationFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [query, setQuery] = useState('')
  /** Prazos futuros (course_deadlines) para "Próximas atividades". */
  const [activities, setActivities] = useState<UpcomingActivity[]>([])
  const [activitiesLoading, setActivitiesLoading] = useState(true)
  /** Meta semanal (0171) — usada também nos PDFs de plano de estudo. */
  const [weeklyGoal, setWeeklyGoal] = useState<number | null>(null)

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

  // Meta semanal (best-effort: ausência de meta não bloqueia a página).
  useEffect(() => {
    let alive = true
    if (!isAuthenticated || !user) return
    getMyWeeklyGoal(user.id)
      .then((res) => {
        if (alive) setWeeklyGoal(res ? res.goal.target : null)
      })
      .catch(() => {
        /* sem meta */
      })
    return () => {
      alive = false
    }
  }, [isAuthenticated, user])

  const counts = useMemo(() => {
    let andamento = 0
    let concluido = 0
    let naoIniciado = 0
    for (const r of rows) {
      const s = getCourseSituation(r)
      if (s === 'andamento') andamento += 1
      else if (s === 'concluido') concluido += 1
      else naoIniciado += 1
    }
    return { andamento, concluido, naoIniciado }
  }, [rows])

  const certificates = useMemo(() => rows.filter((r) => r.certificate), [rows])

  /** Categorias realmente presentes nos cursos matriculados (chips dinâmicos). */
  const availableCategories = useMemo(() => {
    const set = new Set<string>()
    for (const r of rows) {
      const cat = (r.course?.category || '').trim()
      if (cat) set.add(cat)
    }
    return Array.from(set).sort((a, b) =>
      courseCategoryLabel(a).localeCompare(courseCategoryLabel(b)),
    )
  }, [rows])

  const filteredRows = useMemo(() => {
    const q = normalizeText(query.trim())
    return rows.filter((r) => {
      if (situation !== 'all' && getCourseSituation(r) !== situation) return false
      if (categoryFilter !== 'all' && (r.course?.category || '') !== categoryFilter) return false
      if (!q) return true
      const title = normalizeText(r.course?.title || '')
      const instrutor = normalizeText(r.course?.instrutor || '')
      return title.includes(q) || instrutor.includes(q)
    })
  }, [rows, situation, categoryFilter, query])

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

      {/* Painel de progresso geral do aluno (visão consolidada das matrículas) */}
      <StudentProgressPanel rows={rows} loading={loading} />

      {/* Resumo */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="rounded-2xl p-4 text-center">
          <p className="text-2xl font-bold text-primary tabular-nums">{rows.length}</p>
          <p className="text-xs text-muted-foreground">Total de cursos</p>
        </Card>
        <Card className="rounded-2xl p-4 text-center">
          <p className="flex items-center justify-center gap-1 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            <TrendingUp className="h-5 w-5" aria-hidden />
            {counts.andamento}
          </p>
          <p className="text-xs text-muted-foreground">Em andamento</p>
        </Card>
        <Card className="rounded-2xl p-4 text-center">
          <p className="flex items-center justify-center gap-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            <PlayCircle className="h-5 w-5" aria-hidden />
            {counts.concluido}
          </p>
          <p className="text-xs text-muted-foreground">Concluídos</p>
        </Card>
        <Card className="rounded-2xl p-4 text-center">
          <p className="flex items-center justify-center gap-1 text-2xl font-bold text-primary tabular-nums">
            <Award className="h-5 w-5" aria-hidden />
            {certificates.length}
          </p>
          <p className="text-xs text-muted-foreground">Certificados</p>
        </Card>
      </div>

      {/* Meta semanal de estudo (migration 0171) */}
      <WeeklyGoalCard userId={user.id} onGoalSaved={(g) => setWeeklyGoal(g)} />

      {/* Próximas atividades (prazos planejados pelo aluno, com ação de calendário) */}
      <UpcomingActivities
        activities={activities}
        loading={activitiesLoading}
        onCalendarCreated={() => {
          void loadActivities()
        }}
      />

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

        {/* Filtros por situação + busca por título */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por situação">
            {SITUATION_FILTERS.map((f) => {
              const active = situation === f.value
              const count =
                f.value === 'all'
                  ? rows.length
                  : f.value === 'andamento'
                    ? counts.andamento
                    : f.value === 'concluido'
                      ? counts.concluido
                      : counts.naoIniciado
              return (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSituation(f.value)}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-muted-foreground hover:bg-muted/60',
                  )}
                >
                  {f.label}
                  <span className="ml-1 tabular-nums opacity-70">{count}</span>
                </button>
              )
            })}
          </div>
          <div className="relative sm:ml-auto sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por título…"
              aria-label="Buscar curso por título"
              className="rounded-full pl-9"
            />
          </div>
        </div>

        {/* Filtro por categoria (ctlabs_courses.category) — combinável com situação e busca */}
        {!loading && availableCategories.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por categoria">
            <button
              key="cat-all"
              type="button"
              aria-pressed={categoryFilter === 'all'}
              onClick={() => setCategoryFilter('all')}
              className={cn(
                'rounded-full border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                categoryFilter === 'all'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-muted/60',
              )}
            >
              Todas
              <span className="ml-1 tabular-nums opacity-70">{rows.length}</span>
            </button>
            {availableCategories.map((cat) => {
              const active = categoryFilter === cat
              const count = rows.filter((r) => (r.course?.category || '') === cat).length
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategoryFilter(active ? 'all' : cat)}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-muted-foreground hover:bg-muted/60',
                  )}
                >
                  {courseCategoryLabel(cat)}
                  <span className="ml-1 tabular-nums opacity-70">{count}</span>
                </button>
              )
            })}
          </div>
        )}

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
        ) : filteredRows.length === 0 ? (
          <Card className="rounded-2xl p-6 text-center">
            <p className="text-sm font-semibold">Nenhum curso encontrado</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Ajuste o filtro de situação ou o termo buscado.
            </p>
          </Card>
        ) : (
          <ul className="space-y-3">
            {filteredRows.map((r) => (
              <li key={r.courseId}>
                <MyCourseCard
                  row={r}
                  weeklyGoal={weeklyGoal}
                  expanded={expanded === r.courseId}
                  onToggleExpand={() => setExpanded(expanded === r.courseId ? null : r.courseId)}
                  onOpenCertificate={(cert) => {
                    setActiveCert(cert)
                    setCertOpen(true)
                  }}
                  onCalendarCreated={() => {
                    void loadActivities()
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <CertificateDialog
        cert={activeCert}
        open={certOpen}
        onOpenChange={setCertOpen}
        layout={certificateLayout ?? undefined}
      />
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

// SITUATION_LABEL é reexportado para quem precisar dos rótulos dos filtros.
export { SITUATION_LABEL }
