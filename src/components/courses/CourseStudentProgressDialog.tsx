import { useEffect, useState } from 'react'
import { Loader2, User as UserIcon } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { listProgressByCourse } from '@/services/course-progress'
import { resolveUserName } from '@/services/course-reviews'
import type { CtLabsCourse } from '@/services/ctlabs-courses'

/**
 * CourseStudentProgressDialog — painel admin: progresso de cada aluno em um
 * curso (coleção course_progress). Aberto pelo botão "Progresso" da lista de
 * cursos no CatalogCursosPanel.
 */
export function CourseStudentProgressDialog({
  course,
  onClose,
}: {
  course: CtLabsCourse | null
  onClose: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [rows, setRows] = useState<
    { id: string; userName: string; percent: number; completedCount: number; updated: string }[]
  >([])

  useEffect(() => {
    if (!course) return
    let alive = true
    setLoading(true)
    listProgressByCourse(course.id)
      .then(async (items) => {
        // Resolve o nome de cada aluno (expand user) para exibição.
        const named = await Promise.all(
          items.map(async (p) => ({
            id: p.id,
            userName: await resolveUserName(p.user),
            percent: p.percent,
            completedCount: p.completed_items.length,
            updated: p.updated || '',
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

  return (
    <Dialog open={course !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Progresso dos alunos — {course?.title}</DialogTitle>
          <DialogDescription>
            Percentual concluído por aluno a partir das aulas/itens marcados na página do curso.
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
          <ul className="space-y-3 max-h-80 overflow-y-auto py-1" aria-label="Progresso dos alunos">
            {rows.map((row) => (
              <li key={row.id} className="rounded-lg border p-3">
                <div className="flex items-center gap-2 text-sm">
                  <UserIcon className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden />
                  <span className="truncate font-medium">{row.userName}</span>
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                    {row.completedCount} item(ns) · {row.percent}%
                  </span>
                </div>
                <Progress
                  value={row.percent}
                  className="mt-2 h-2"
                  aria-label={`Progresso de ${row.userName}`}
                />
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
