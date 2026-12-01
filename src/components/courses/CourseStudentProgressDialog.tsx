import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Loader2, User as UserIcon } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { listProgressByCourse, type CourseProgress } from '@/services/course-progress'
import { resolveUserName } from '@/services/course-reviews'
import type { CtLabsCourse } from '@/services/ctlabs-courses'
import { ProgressDetailItems } from '@/components/courses/ProgressDetailItems'

/**
 * CourseStudentProgressDialog — painel admin: progresso de cada aluno em um
 * curso (coleção course_progress). Aberto pelo botão "Progresso" da lista de
 * cursos no CatalogCursosPanel. Cada aluno expande para o DETALHE por aula:
 * itens concluídos vs pendentes, datas e % geral (componente ProgressDetailItems).
 */
export function CourseStudentProgressDialog({
  course,
  onClose,
}: {
  course: CtLabsCourse | null
  onClose: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [rows, setRows] = useState<{ progress: CourseProgress; userName: string }[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)

  useEffect(() => {
    if (!course) return
    let alive = true
    setLoading(true)
    setExpanded(null)
    listProgressByCourse(course.id)
      .then(async (items) => {
        // Resolve o nome de cada aluno (expand user) para exibição.
        const named = await Promise.all(
          items.map(async (p) => ({
            progress: p,
            userName: await resolveUserName(p.user),
          })),
        )
        if (alive) setRows(named)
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
  }, [course])

  const courseItems = course?.items || []

  return (
    <Dialog open={course !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Progresso dos alunos — {course?.title}</DialogTitle>
          <DialogDescription>
            Percentual concluído por aluno a partir das aulas/itens marcados na página do curso.
            Expanda um aluno para ver o detalhe aula por aula.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Carregando progresso…
          </div>
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhum aluno iniciou este curso ainda.
          </p>
        ) : (
          <ul className="space-y-3 max-h-96 overflow-y-auto py-1" aria-label="Progresso dos alunos">
            {rows.map((row) => {
              const open = expanded === row.progress.id
              return (
                <li key={row.progress.id} className="rounded-lg border p-3">
                  <div className="flex items-center gap-2 text-sm">
                    <UserIcon className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden />
                    <span className="truncate font-medium">{row.userName}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                      {row.progress.completed_items.length} item(ns) ·{' '}
                      <span className="font-semibold text-foreground">{row.progress.percent}%</span>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 shrink-0 p-0"
                      aria-expanded={open}
                      aria-label={`${open ? 'Ocultar' : 'Ver'} detalhe por aula de ${row.userName}`}
                      onClick={() => setExpanded(open ? null : row.progress.id)}
                    >
                      {open ? (
                        <ChevronDown className="h-4 w-4" aria-hidden />
                      ) : (
                        <ChevronRight className="h-4 w-4" aria-hidden />
                      )}
                    </Button>
                  </div>
                  <Progress
                    value={row.progress.percent}
                    className="mt-2 h-2"
                    aria-label={`Progresso de ${row.userName}`}
                  />
                  {open && (
                    <div className="mt-3 border-t pt-3">
                      <ProgressDetailItems
                        items={courseItems}
                        data={{
                          percent: row.progress.percent,
                          completedItems: row.progress.completed_items,
                          completedAt: row.progress.completed_at,
                          updatedAt: row.progress.updated,
                        }}
                      />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
