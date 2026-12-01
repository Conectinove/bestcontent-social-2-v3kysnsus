import { useEffect, useState } from 'react'
import { ConnectorButton } from '@/components/skip/ConnectorButton'
import { AddToCalendarButton } from '@/components/courses/AddToCalendarButton'
import { listConnectors } from '@/lib/skipConnectors'
import { markDeadlineSent, upsertCourseDeadline } from '@/services/course-deadlines'
import { useToast } from '@/hooks/use-toast'

const TOOLKIT = 'googlecalendar'

/**
 * Ação de calendário por AULA nas telas de curso: sem o Google Calendar
 * conectado, mostra o botão de conectar (conta do próprio usuário); conectado,
 * mostra "Adicionar ao Google Calendar" com seletor de data. Ao criar o
 * evento, o prazo é salvo em course_deadlines (upsert por curso+aula) e
 * marcado como enviado (sent_to_calendar = true).
 */
export function LessonCalendarAction({
  courseId,
  courseTitle,
  itemKey,
  itemTitle,
  onCreated,
}: {
  courseId: string
  courseTitle: string
  itemKey: string
  itemTitle: string
  /** Chamado após salvar o prazo e marcar o envio ao calendário. */
  onCreated?: () => void
}) {
  const { toast } = useToast()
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

  const handleCreated = async (dateIso: string) => {
    try {
      const deadline = await upsertCourseDeadline({
        course: courseId,
        item_key: itemKey,
        item_title: itemTitle,
        due_date: dateIso,
        sent_to_calendar: true,
      })
      await markDeadlineSent(deadline.id, true)
      onCreated?.()
    } catch (err) {
      toast({
        title: 'Não foi possível salvar o prazo',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'destructive',
      })
    }
  }

  if (status === 'loading') return null

  if (status !== 'connected') {
    return <ConnectorButton toolkit={TOOLKIT} name="Google Calendar" className="shrink-0" />
  }

  return (
    <AddToCalendarButton
      summary={`${courseTitle} — ${itemTitle}`}
      description={`Prazo de estudo da aula “${itemTitle}” do curso ${courseTitle} (MidiaViva.ai).`}
      onCreated={handleCreated}
    />
  )
}
