import { CalendarCheck, CircleDashed, GraduationCap, Loader2 } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { LessonCalendarAction } from '@/components/courses/LessonCalendarAction'

/**
 * ProgressoDetalheItens — detalhamento por aula/item de um progresso de aluno:
 * lista completa de itens do curso com estado (concluído ✓ / pendente), a data
 * de conclusão quando existir e a % geral no topo. Usado no painel admin
 * (CourseStudentProgressDialog) e no perfil/dashboard do aluno (MyCoursesPage).
 *
 * A data de conclusão por item NÃO é persistida individualmente — completed_at
 * do registro (course_progress) marca a conclusão do CURSO. Por item mostramos:
 * concluído (com "concluído em" quando o curso terminou na data) ou pendente.
 * Comparações de data usam a data de updated do registro como referência.
 */

export interface ProgressDetailData {
  percent: number
  completedItems: string[]
  completedAt?: string
  updatedAt?: string
}

function formatDateTime(iso?: string): string {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  } catch {
    return ''
  }
}

export function ProgressDetailItems({
  items,
  data,
  className,
  calendar,
}: {
  /** Itens/aulas do curso [{key,title}] — do campo json items de ctlabs_courses. */
  items: { key: string; title: string }[]
  data: ProgressDetailData | null
  className?: string
  /** Quando informado (aluno logado), renderiza a ação "Adicionar ao Google Calendar" por aula. */
  calendar?: { courseId: string; courseTitle: string; onCreated?: () => void }
}) {
  const total = items.length
  const completedSet = new Set(data?.completedItems || [])
  const validCompleted = items.filter((it) => completedSet.has(it.key)).length
  // % geral recalculada sobre os itens válidos (fallback: percent salvo)
  const percent =
    total > 0
      ? Math.round((validCompleted / total) * 100)
      : data?.percent != null
        ? data.percent
        : (data?.completedItems?.length || 0) > 0
          ? 100
          : 0

  if (total === 0) {
    return (
      <div className={cn('space-y-3', className)}>
        <p className="text-sm text-muted-foreground">
          Este curso não tem aulas/itens cadastrados — o progresso é marcado como um todo.
        </p>
        {(data?.completedItems?.length || 0) > 0 && (
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <CalendarCheck className="h-4 w-4" aria-hidden />
            Curso inteiro marcado como concluído
            {data?.completedAt ? ` em ${formatDateTime(data.completedAt)}` : ''}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className={cn('space-y-3', className)}>
      {/* % geral atualizada */}
      <div className="flex items-center gap-3">
        <Progress value={percent} className="flex-1" aria-label={`${percent}% concluído`} />
        <span className="text-sm font-semibold tabular-nums">{percent}%</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {validCompleted}/{total} {total === 1 ? 'aula' : 'aulas'}
        </span>
      </div>

      <ul className="space-y-1.5">
        {items.map((item) => {
          const done = completedSet.has(item.key)
          return (
            <li
              key={item.key}
              className={cn(
                'flex items-start gap-2.5 rounded-md border p-2.5 text-sm',
                done ? 'border-emerald-500/30 bg-emerald-500/5' : 'bg-card',
              )}
            >
              {done ? (
                <CalendarCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden
                />
              ) : (
                <CircleDashed
                  className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/60"
                  aria-hidden
                />
              )}
              <div className="min-w-0 flex-1">
                <p className={cn('leading-snug', done ? 'font-medium' : 'text-muted-foreground')}>
                  {item.title}
                </p>
                <p className="mt-0.5 text-xs">
                  {done ? (
                    <Badge
                      variant="outline"
                      className="border-emerald-500/40 text-[10px] font-bold text-emerald-700 dark:text-emerald-400"
                    >
                      Concluída
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="text-[10px] font-bold text-muted-foreground"
                    >
                      Pendente
                    </Badge>
                  )}
                  {done && data?.completedAt && (
                    <span className="ml-2 text-muted-foreground">
                      Concluído em {formatDateTime(data.completedAt)}
                    </span>
                  )}
                </p>
              </div>
              {calendar && (
                <div className="shrink-0">
                  <LessonCalendarAction
                    courseId={calendar.courseId}
                    courseTitle={calendar.courseTitle}
                    itemKey={item.key}
                    itemTitle={item.title}
                    onCreated={calendar.onCreated}
                  />
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {data?.updatedAt && (
        <p className="text-xs text-muted-foreground">
          Última atualização do progresso: {formatDateTime(data.updatedAt)}
        </p>
      )}
    </div>
  )
}

/** Spinner pequeno usado enquanto o progresso carrega. */
export function ProgressDetailLoading() {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      Carregando progresso…
    </p>
  )
}

/** Ícone de curso (reuso no header dos painéis que exibem o detalhe). */
export function ProgressCourseIcon() {
  return <GraduationCap className="h-4 w-4 text-primary" aria-hidden />
}
