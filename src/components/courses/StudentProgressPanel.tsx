import { Link } from 'react-router-dom'
import { Award, BookOpen, CheckCircle2, GraduationCap, PlayCircle, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import type { StudentCourseEnrollment } from '@/services/student-profile'

/**
 * PAINEL DE PROGRESSO GERAL DO ALUNO (topo de /app/meus-cursos): visão
 * consolidada das matrículas em course_enrollments (0166) + progresso por aula
 * (course_progress). Regra de percentual idêntica à do lado do aluno
 * (CourseProgressSection): aulas com status 'rascunho' NÃO contam no total nem
 * no percentual; curso sem aulas publicadas mostra estado "sem aulas".
 * Regra de concluído idêntica à de getCourseSituation (MyCourseCard):
 * certificado OU percent >= 100.
 * Tolerante a falha: curso sem course carregado entra com 0% sem quebrar.
 */

const XP_PER_LESSON = 10
/** Regra de concluído idêntica à de getCourseSituation (MyCourseCard): certificado OU percent >= 100. */
function isCourseCompleted(row: StudentCourseEnrollment, percent: number): boolean {
  return !!row.certificate || percent >= 100
}

interface CourseProgressSummary {
  courseId: string
  title: string
  slug: string
  done: number
  total: number
  percent: number
  /** false quando o curso não tem aulas publicadas (estado "sem aulas"). */
  hasLessons: boolean
  completed: boolean
}

/** Um curso que não carregou (course null) ou sem progresso vira 0% — nunca quebra o painel. */
function summarize(row: StudentCourseEnrollment): CourseProgressSummary {
  const allItems = Array.isArray(row.course?.items) ? row.course!.items : []
  const published = allItems.filter((it) => it && it.status !== 'rascunho')
  const total = published.length
  const publishedKeys = new Set(published.map((it) => it.key))
  const completedItems = Array.isArray(row.progress?.completed_items)
    ? row.progress!.completed_items
    : []
  const done = total > 0 ? completedItems.filter((k) => publishedKeys.has(k)).length : 0
  // Sem aulas publicadas: não conta como 100% (estado "sem aulas"), igual ao CourseProgressSection
  const percent = total > 0 ? Math.round((done / total) * 100) : completedItems.length > 0 ? 100 : 0
  // Regra de concluído idêntica a getCourseSituation (MyCourseCard): certificado OU percent >= 100
  const completed = isCourseCompleted(row, percent)
  return {
    courseId: row.courseId,
    title: row.course?.title || 'Curso indisponível',
    slug: row.course?.slug || '',
    done,
    total,
    percent,
    hasLessons: total > 0,
    completed,
  }
}

export function StudentProgressPanel({
  rows,
  loading,
}: {
  rows: StudentCourseEnrollment[]
  loading: boolean
}) {
  if (loading) {
    return (
      <section aria-busy="true" className="space-y-3">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </section>
    )
  }

  const summaries = rows.map(summarize)
  const inProgress = summaries.filter((s) => !s.completed && s.hasLessons)
  const completed = summaries.filter((s) => s.completed)
  const noLessons = summaries.filter((s) => !s.hasLessons && !s.completed)
  const totalDoneLessons = summaries.reduce((sum, s) => sum + s.done, 0)
  const xp = totalDoneLessons * XP_PER_LESSON
  const withLessons = summaries.filter((s) => s.hasLessons)
  const averagePercent =
    withLessons.length > 0
      ? Math.round(withLessons.reduce((sum, s) => sum + s.percent, 0) / withLessons.length)
      : 0

  const cards = [
    {
      label: 'Em andamento',
      value: inProgress.length,
      icon: PlayCircle,
      tone: 'text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Concluídos',
      value: completed.length,
      icon: CheckCircle2,
      tone: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Aulas concluídas',
      value: totalDoneLessons,
      icon: BookOpen,
      tone: 'text-primary',
    },
    {
      label: `XP de estudo · aulas × ${XP_PER_LESSON}`,
      value: xp,
      icon: Zap,
      tone: 'text-amber-600 dark:text-amber-400',
    },
  ]

  return (
    <section aria-labelledby="student-progress-heading" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="student-progress-heading" className="text-lg font-semibold">
          Seu progresso geral
        </h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          Média de progresso: {averagePercent}%
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label} className="rounded-2xl p-4 text-center">
            <p
              className={cn(
                'flex items-center justify-center gap-1 text-2xl font-bold tabular-nums',
                c.tone,
              )}
            >
              <c.icon className="h-5 w-5" aria-hidden />
              {c.value}
            </p>
            <p className="text-xs text-muted-foreground">{c.label}</p>
          </Card>
        ))}
      </div>

      {rows.length === 0 ? (
        <Card className="rounded-2xl p-8 text-center">
          <GraduationCap className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-semibold">Você ainda não se inscreveu em nenhum curso</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Explore o catálogo e inscreva-se gratuitamente para acompanhar seu progresso aqui.
          </p>
          <Button asChild className="mt-4 rounded-xl">
            <Link to="/app/cursos">
              <BookOpen className="mr-1 h-4 w-4" />
              Explorar catálogo
            </Link>
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {inProgress.length === 0 ? (
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm text-emerald-700 dark:text-emerald-400">
              🎉 Nenhum curso em andamento —{' '}
              {completed.length > 0
                ? 'você concluiu tudo que começou!'
                : 'suas aulas aparecerão aqui conforme você avança.'}
            </p>
          ) : (
            <ul className="space-y-2">
              {inProgress.map((s) => (
                <li key={s.courseId}>
                  <Card className="flex flex-wrap items-center gap-3 rounded-xl p-4">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-semibold">{s.title}</p>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {s.done} de {s.total} {s.total === 1 ? 'aula' : 'aulas'} ·{' '}
                          <span className="font-semibold text-foreground">{s.percent}%</span>
                        </span>
                      </div>
                      <Progress
                        value={s.percent}
                        className="h-2"
                        aria-label={`${s.percent}% do curso ${s.title} concluído`}
                      />
                    </div>
                    <Button asChild size="sm" variant="outline" className="rounded-xl font-bold">
                      <Link to={`/app/cursos/${s.slug}`}>Continuar</Link>
                    </Button>
                  </Card>
                </li>
              ))}
            </ul>
          )}

          {(completed.length > 0 || noLessons.length > 0) && (
            <div className="flex flex-wrap gap-1.5">
              {completed.map((s) => (
                <span
                  key={s.courseId}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400"
                >
                  <Award className="h-3.5 w-3.5" aria-hidden />
                  Concluído: {s.title}
                </span>
              ))}
              {noLessons.map((s) => (
                <span
                  key={s.courseId}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs font-bold text-muted-foreground"
                >
                  Sem aulas: {s.title}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
