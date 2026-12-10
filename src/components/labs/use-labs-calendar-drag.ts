import { useCallback, useState } from 'react'
import { updateLabsSchedule, type LabsScheduleItem } from '@/services/labs-schedule'
import { useToast } from '@/hooks/use-toast'

// =========================================================================
// Hook do drag-and-drop de reagendamento na grade mensal (LabsCalendarTab).
// Arrastar um card de agendamento para outro dia chama a rota
// /backend/v1/labs/schedule/update (valida login + admin + dono no servidor)
// com a nova data. Movimento otimista: o card muda de dia na hora e, se o
// servidor recusar, onReload restaura o estado real + toast de erro.
// Eventos de calendário externos (GCal/Outlook) e agendamentos
// publicados/cancelados não são arrastáveis (somente leitura).
// HTML5 drag-and-drop nativo — nenhuma dependência nova.
// =========================================================================

interface DragCallbacks {
  /** Move o card no estado local (otimista) para o novo dia. */
  onOptimisticMove: (id: string, dayKey: string) => void
  /** Recarrega do servidor (uso: rollback em falha + refresh em sucesso). */
  onReload: () => void
}

const pad2 = (n: number) => String(n).padStart(2, '0')

const dayKeyOf = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

/** Date -> valor de datetime-local ("2026-02-20T14:30") sem shift de fuso. */
const localInputValue = (d: Date): string =>
  `${dayKeyOf(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`

export function useLabsCalendarDrag({ onOptimisticMove, onReload }: DragCallbacks) {
  const { toast } = useToast()
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOverDay, setDragOverDay] = useState<string | null>(null)
  const [moving, setMoving] = useState(false)

  /** Regras de arrastabilidade: só agendamento interno ainda agendado. */
  const isDraggable = useCallback(
    (item: LabsScheduleItem | undefined): boolean => !!item && item.status === 'scheduled',
    [],
  )

  const handleDragStart = useCallback(
    (item: LabsScheduleItem) => {
      if (!isDraggable(item)) return
      setDraggingId(item.id)
    },
    [isDraggable],
  )

  const handleDragEnd = useCallback(() => {
    setDraggingId(null)
    setDragOverDay(null)
  }, [])

  const handleDragOver = useCallback((dayKey: string) => {
    setDragOverDay(dayKey)
  }, [])

  const handleDragLeave = useCallback((dayKey: string) => {
    setDragOverDay((cur) => (cur === dayKey ? null : cur))
  }, [])

  const handleDrop = useCallback(
    async (dayKey: string, item: LabsScheduleItem | undefined) => {
      setDragOverDay(null)
      const id = draggingId
      setDraggingId(null)
      if (!id || !item || item.id !== id) return
      if (!isDraggable(item)) return

      const [, y, m, d] = dayKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)?.map(Number) || []
      if (!y || !m || !d) return

      const current = new Date(item.scheduledAt)
      const next = new Date(item.scheduledAt)
      next.setFullYear(y, m - 1, d)
      if (isNaN(next.getTime())) return
      if (dayKeyOf(current) === dayKey) return // soltou no mesmo dia: nada a fazer

      // Otimista: move o card já no estado local.
      onOptimisticMove(item.id, dayKey)
      setMoving(true)
      try {
        await updateLabsSchedule({
          id: item.id,
          section: item.section,
          itemId: item.itemId,
          title: item.title,
          url: item.url,
          scheduledAt: localInputValue(next),
          autoShare: item.autoShare,
          networks: item.networks,
          recurrence: (item.recurrence as 'none' | 'weekly' | 'monthly') || 'none',
          reminderMinutes: item.reminderMinutes,
        })
        toast({
          title: 'Agendamento reagendado',
          description: `${item.title} movido para ${next.toLocaleDateString('pt-BR')} às ${next.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`,
        })
      } catch (err) {
        // Rollback: recarrega o estado real do servidor.
        onReload()
        toast({
          title: 'Falha ao reagendar',
          description:
            err instanceof Error
              ? err.message
              : 'Não foi possível mover o agendamento — a grade foi revertida.',
          variant: 'destructive',
        })
        return
      }
      onReload()
    },
    [draggingId, isDraggable, onOptimisticMove, onReload, toast],
  )

  return {
    draggingId,
    dragOverDay,
    moving,
    isDraggable,
    handleDragStart,
    handleDragEnd,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  }
}
