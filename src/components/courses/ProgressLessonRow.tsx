import { Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CourseItem } from '@/services/ctlabs-courses'
import { CourseLessonComments } from '@/components/courses/CourseLessonComments'
import { LessonCalendarAction } from '@/components/courses/LessonCalendarAction'

/**
 * Uma aula na lista de progresso do aluno, com TRAVA SEQUENCIAL:
 * quando `locked`, o checkbox fica desabilitado e a mensagem
 * "Conclua a aula anterior para desbloquear" aparece com cadeado.
 */
export function ProgressLessonRow({
  item,
  done,
  locked,
  saving,
  onToggle,
  courseId,
  courseTitle,
}: {
  item: CourseItem
  done: boolean
  locked: boolean
  saving: boolean
  onToggle: () => void
  courseId: string
  courseTitle: string
}) {
  return (
    <li
      className={cn(
        'rounded-md border p-3 transition-colors',
        done ? 'border-emerald-500/30 bg-emerald-500/5' : 'hover:bg-muted/40',
        locked && 'opacity-60',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={done}
            onChange={onToggle}
            disabled={saving || locked}
            aria-disabled={locked}
            className="h-4 w-4 accent-primary"
          />
          <span className={done ? 'line-through text-muted-foreground' : ''}>{item.title}</span>
        </label>
        {locked && (
          <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
            <Lock className="h-3.5 w-3.5" aria-hidden />
            Conclua a aula anterior para desbloquear
          </span>
        )}
      </div>
      {locked && (
        <p className="mt-1 text-xs text-muted-foreground sm:hidden">Conclua a aula anterior</p>
      )}
      {!locked && (
        <>
          <CourseLessonComments courseId={courseId} itemId={item.key} lessonTitle={item.title} />
          <div className="mt-2">
            <LessonCalendarAction
              courseId={courseId}
              courseTitle={courseTitle}
              itemKey={item.key}
              itemTitle={item.title}
            />
          </div>
        </>
      )}
    </li>
  )
}
