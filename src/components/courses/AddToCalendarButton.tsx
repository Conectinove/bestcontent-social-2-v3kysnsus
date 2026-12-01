import { useState } from 'react'
import { CalendarPlus, Check, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Calendar } from '@/components/ui/calendar'
import { useToast } from '@/hooks/use-toast'
import { localeDateToIso } from '@/lib/date-utils'
import { createCalendarEvent } from '@/services/google-calendar'

/**
 * "Adicionar ao Google Calendar" para uma aula/prazo do curso: o aluno escolhe
 * a data no calendário (padrão: hoje) e o evento é criado na CONTA DELE
 * (app connectors — o Google Calendar do próprio usuário). Erros de conexão
 * vêm do provedor e são mostrados como toast.
 */
export function AddToCalendarButton({
  summary,
  description,
  defaultDate,
  className,
  onCreated,
}: {
  summary: string
  description?: string
  defaultDate?: Date
  className?: string
  /** Chamado após criar o evento, com a data escolhida (yyyy-mm-dd). */
  onCreated?: (dateIso: string) => void
}) {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState<Date | undefined>(defaultDate ?? new Date())
  const [saving, setSaving] = useState(false)

  const add = async () => {
    if (!date) return
    setSaving(true)
    try {
      await createCalendarEvent({ summary, description, date: localeDateToIso(date) })
      toast({ title: 'Evento criado', description: `“${summary}” foi adicionado à sua agenda.` })
      onCreated?.(localeDateToIso(date))
      setOpen(false)
    } catch (err) {
      toast({
        title: 'Não foi possível criar o evento',
        description:
          err instanceof Error ? err.message : 'Verifique sua conexão e tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={className}
          aria-label={`Adicionar “${summary}” ao Google Calendar`}
        >
          <CalendarPlus className="h-4 w-4" aria-hidden />
          Adicionar ao Google Calendar
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="end">
        <Calendar mode="single" selected={date} onSelect={setDate} autoFocus />
        <div className="border-t p-3">
          <Button
            type="button"
            size="sm"
            className="w-full rounded-xl font-bold"
            onClick={add}
            disabled={saving || !date}
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Criando…
              </>
            ) : (
              <>
                <Check className="h-4 w-4" aria-hidden />
                Criar evento
              </>
            )}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
