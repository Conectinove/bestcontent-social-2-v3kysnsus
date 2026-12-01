import { Link } from 'react-router-dom'
import { Award, BookOpen, ChevronDown, ChevronRight, Star } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { ProgressDetailItems } from '@/components/courses/ProgressDetailItems'
import { CourseStudyPlanButton } from '@/components/courses/CourseStudyPlanButton'
import type { StudentCourseEnrollment } from '@/services/student-profile'

/**
 * CARD DE CURSO MATRICULADO (dashboard do aluno /app/meus-cursos): capa
 * (thumb_url), título, instrutor, badge de situação, % grande, "X de Y aulas",
 * certificado em destaque quando emitido e ações Continuar/Começar + Detalhe
 * (expande o progresso por aula). Tipagem por situação reusada pelos filtros
 * da página e pelos cards de resumo.
 */

export type CourseSituation = 'concluido' | 'andamento' | 'nao_iniciado'

export const SITUATION_LABEL: Record<CourseSituation, string> = {
  concluido: 'Concluído',
  andamento: 'Em andamento',
  nao_iniciado: 'Não iniciado',
}

export function getCourseSituation(row: StudentCourseEnrollment): CourseSituation {
  if (row.certificate || row.progress.percent >= 100) return 'concluido'
  if (row.progress.percent > 0 || (row.progress.completed_items || []).length > 0)
    return 'andamento'
  return 'nao_iniciado'
}

export function SituationBadge({ situation }: { situation: CourseSituation }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'shrink-0 text-[10px] font-bold uppercase tracking-wide',
        situation === 'concluido' && 'border-primary/40 bg-primary/10 text-primary',
        situation === 'andamento' &&
          'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
      )}
    >
      {situation === 'concluido' && <Award className="mr-1 h-3 w-3" aria-hidden />}
      {SITUATION_LABEL[situation]}
    </Badge>
  )
}

export interface MyCourseCardProps {
  row: StudentCourseEnrollment
  expanded: boolean
  onToggleExpand: () => void
  onOpenCertificate: (certificate: NonNullable<StudentCourseEnrollment['certificate']>) => void
  /** Recarrega as próximas atividades quando um evento é criado no calendário. */
  onCalendarCreated?: () => void
  /** Meta semanal do aluno (aulas/semana) — entra no cálculo do PDF. */
  weeklyGoal?: number | null
}

export function MyCourseCard({
  row,
  expanded,
  onToggleExpand,
  onOpenCertificate,
  onCalendarCreated,
  weeklyGoal,
}: MyCourseCardProps) {
  const situation = getCourseSituation(row)
  const items = row.course?.items || []
  const total = items.length
  const completedSet = new Set(row.progress.completed_items || [])
  const completed = items.filter((it) => completedSet.has(it.key)).length
  const percent = row.progress.percent
  const thumb = (row.course?.thumb_url || '').trim()
  const instrutor = (row.course?.instrutor || '').trim()
  const courseTitle = row.course?.title || 'Curso removido do catálogo'

  return (
    <Card className="overflow-hidden rounded-2xl">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start">
        {thumb ? (
          <img
            src={thumb}
            alt=""
            loading="lazy"
            className="aspect-video w-full shrink-0 rounded-xl object-cover sm:w-44"
          />
        ) : (
          <div
            aria-hidden
            className="flex aspect-video w-full shrink-0 items-center justify-center rounded-xl bg-muted sm:w-44"
          >
            <BookOpen className="h-7 w-7 text-muted-foreground" />
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 flex-1 truncate text-sm font-bold sm:text-base">
              {courseTitle}
            </h3>
            <SituationBadge situation={situation} />
          </div>
          {instrutor && (
            <p className="truncate text-xs text-muted-foreground">Instrutor: {instrutor}</p>
          )}

          <div className="flex items-center gap-3">
            <span className="w-12 shrink-0 text-xl font-black tabular-nums text-primary">
              {percent}%
            </span>
            <Progress
              value={percent}
              className="h-2 min-w-0 flex-1"
              aria-label={`${percent}% do curso concluído`}
            />
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {total > 0
              ? `${completed} de ${total} ${total === 1 ? 'aula concluída' : 'aulas concluídas'}`
              : 'Progresso marcado por curso (sem lista de aulas)'}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {row.certificate && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 rounded-full border-primary/40 bg-primary/5 px-3 text-xs font-bold text-primary hover:bg-primary/10"
                onClick={() => onOpenCertificate(row.certificate!)}
              >
                <Award className="mr-1 h-3.5 w-3.5" aria-hidden />
                Certificado emitido
              </Button>
            )}
            {row.myRating > 0 && (
              <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden />
                Sua nota: {row.myRating}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-row gap-2 sm:flex-col sm:items-stretch">
          {row.course && (
            <Button asChild size="sm" className="flex-1 rounded-xl font-bold sm:flex-none">
              <Link to={`/app/cursos/${row.course.slug}`}>
                {situation === 'nao_iniciado' ? 'Começar' : 'Continuar'}
              </Link>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="flex-1 rounded-xl sm:flex-none"
            aria-expanded={expanded}
            aria-label={`${expanded ? 'Ocultar' : 'Ver'} detalhe das aulas de ${courseTitle}`}
            onClick={onToggleExpand}
          >
            {expanded ? (
              <ChevronDown className="h-4 w-4" aria-hidden />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden />
            )}
            Detalhe
          </Button>
          {row.course && items.length > 0 && (
            <CourseStudyPlanButton
              courseTitle={courseTitle}
              instrutor={instrutor}
              items={items}
              completedItems={row.progress.completed_items || []}
              weeklyGoal={weeklyGoal}
            />
          )}
        </div>
      </div>

      {expanded && (
        <div className="border-t px-4 py-3">
          <ProgressDetailItems
            items={items}
            calendar={{
              courseId: row.courseId,
              courseTitle: row.course?.title || '',
              onCreated: onCalendarCreated,
            }}
            data={{
              percent: row.progress.percent,
              completedItems: row.progress.completed_items || [],
              completedAt: row.progress.completed_at,
              updatedAt: row.progress.updated,
            }}
          />
        </div>
      )}
    </Card>
  )
}
