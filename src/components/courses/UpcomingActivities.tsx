import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ConnectorButton } from '@/components/skip/ConnectorButton'
import { AddToCalendarButton } from '@/components/courses/AddToCalendarButton'
import { listConnectors } from '@/lib/skipConnectors'

/**
 * PRÓXIMAS ATIVIDADES (dashboard do aluno /app/meus-cursos): prazos/aulas dos
 * cursos em que o aluno está matriculado, cada uma com ação de enviar ao
 * Google Calendar dele (conta do próprio usuário). Usuário sem o toolkit
 * conectado vê o botão de conectar no lugar da ação de enviar.
 */

export interface UpcomingActivity {
  /** Identificador estável (courseId + itemKey). */
  id: string
  courseTitle: string
  courseSlug: string
  itemKey: string
  lessonTitle: string
  /** Prazo (yyyy-mm-dd) — data de estudo planejada pelo aluno. */
  date: string
}

const TOOLKIT = 'googlecalendar'

export function UpcomingActivities({
  activities,
  loading,
}: {
  activities: UpcomingActivity[]
  loading?: boolean
}) {
  const [status, setStatus] = useState<'loading' | 'connected' | 'not_connected'>('loading')

  useEffect(() => {
    let alive = true
    listConnectors()
      .then((all) => {
        if (!alive) return
        const st = all.find((c) => c.toolkit === TOOLKIT)?.status
        setStatus(st === 'connected' ? 'connected' : 'not_connected')
      })
      .catch(() => {
        if (alive) setStatus('not_connected')
      })
    return () => {
      alive = false
    }
  }, [])

  const sorted = useMemo(
    () => [...activities].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10),
    [activities],
  )

  const refreshStatus = () => {
    listConnectors()
      .then((all) => {
        const st = all.find((c) => c.toolkit === TOOLKIT)?.status
        setStatus(st === 'connected' ? 'connected' : 'not_connected')
      })
      .catch(() => {
        /* a próxima ação reporta o erro */
      })
  }

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    )
  }

  return (
    <section aria-labelledby="upcoming-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="upcoming-heading" className="text-lg font-semibold">
          Próximas atividades
        </h2>
        {status === 'not_connected' && (
          <p className="text-xs text-muted-foreground">
            Conecte sua conta do Google Calendar para enviar os prazos à sua agenda.
          </p>
        )}
      </div>

      {sorted.length === 0 ? (
        <Card className="rounded-2xl p-6 text-center">
          <CalendarClock className="mx-auto h-7 w-7 text-muted-foreground" aria-hidden />
          <p className="mt-2 text-sm font-semibold">Nenhuma atividade planejada</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Use “Adicionar ao Google Calendar” em uma aula, no detalhe do curso, para planejar seu
            estudo.
          </p>
        </Card>
      ) : (
        <ul className="space-y-2">
          {sorted.map((a) => (
            <li key={a.id}>
              <Card className="flex flex-wrap items-center gap-3 rounded-xl p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <CalendarClock className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{a.lessonTitle}</p>
                  <p className="text-xs text-muted-foreground">
                    <Link
                      to={`/app/cursos/${a.courseSlug}`}
                      className="underline-offset-2 hover:underline"
                    >
                      {a.courseTitle}
                    </Link>
                    {' · '}
                    <time dateTime={a.date}>{formatDate(a.date)}</time>
                  </p>
                </div>
                <Badge variant="outline" className="text-[10px] font-bold">
                  Prazo
                </Badge>
                {status === 'connected' ? (
                  <AddToCalendarButton
                    summary={`${a.courseTitle} — ${a.lessonTitle}`}
                    description={`Prazo de estudo do curso ${a.courseTitle} (MidiaViva.ai). Aula: ${a.lessonTitle}.`}
                    defaultDate={new Date(`${a.date}T12:00:00`)}
                    className="rounded-xl"
                    onCreated={refreshStatus}
                  />
                ) : (
                  <ConnectorButton toolkit={TOOLKIT} name="Google Calendar" className="shrink-0" />
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function formatDate(iso: string): string {
  try {
    const d = new Date(`${iso}T12:00:00`)
    if (Number.isNaN(d.getTime())) return iso
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
  } catch {
    return iso
  }
}
