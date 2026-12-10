import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Loader2, CalendarClock, CalendarX } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import {
  updateScheduledStudioShare,
  cancelScheduledStudioShare,
  type StudioShareRecurrence,
} from '@/services/studio-collaboration'
import type { StudioCreationRecord } from '@/services/ai-studio'

export type ShareRecurrence = '' | 'weekly' | 'monthly'

interface ScheduleEditModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  creation: StudioCreationRecord | null
  /** Chamado após salvar/cancelar com sucesso, para a galeria recarregar */
  onUpdated?: () => void
}

function toLocalInputValue(iso: string | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function ScheduleEditModal({
  open,
  onOpenChange,
  creation,
  onUpdated,
}: ScheduleEditModalProps) {
  const [datetime, setDatetime] = useState('')
  const [recurrence, setRecurrence] = useState<StudioShareRecurrence>('')
  const [saving, setSaving] = useState(false)
  const [cancelling, setCancelling] = useState(false)

  useEffect(() => {
    if (open && creation) {
      setDatetime(toLocalInputValue(creation.scheduled_share_at))
      setRecurrence((creation.share_recurrence as ShareRecurrence) || '')
    }
  }, [open, creation])

  if (!creation) return null

  const handleSave = async () => {
    if (!datetime) {
      toast({ title: 'Escolha data e hora', variant: 'destructive' })
      return
    }
    const isoDate = new Date(datetime).toISOString()
    setSaving(true)
    try {
      await updateScheduledStudioShare(creation.id, {
        scheduleAt: new Date(isoDate),
        recurrence,
        targets: {
          toFeed: creation.share_targets?.toFeed !== false,
          toLibrary: creation.share_targets?.toLibrary !== false,
        },
      })
      toast({ title: 'Agendamento atualizado' })
      onOpenChange(false)
      onUpdated?.()
    } catch (err: any) {
      toast({
        title: 'Não foi possível salvar',
        description: err?.message || 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleCancelSchedule = async () => {
    setCancelling(true)
    try {
      await cancelScheduledStudioShare(creation.id)
      toast({ title: 'Agendamento cancelado' })
      onOpenChange(false)
      onUpdated?.()
    } catch (err: any) {
      toast({
        title: 'Não foi possível cancelar',
        description: err?.message || 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setCancelling(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-primary" />
            Editar agendamento
          </DialogTitle>
          <DialogDescription className="line-clamp-1">
            {creation.title || 'Criação do Studio'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="schedule-datetime">Data e hora</Label>
            <Input
              id="schedule-datetime"
              type="datetime-local"
              value={datetime}
              onChange={(e) => setDatetime(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="schedule-recurrence">Repetição</Label>
            <Select
              value={recurrence || 'none'}
              onValueChange={(v) => setRecurrence(v === 'none' ? '' : (v as ShareRecurrence))}
            >
              <SelectTrigger id="schedule-recurrence">
                <SelectValue placeholder="Não repetir" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Não repetir</SelectItem>
                <SelectItem value="weekly">Semanalmente</SelectItem>
                <SelectItem value="monthly">Mensalmente</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Semanal repete a cada 7 dias; mensal repete a cada mês, sempre no mesmo horário.
            </p>
          </div>
        </div>

        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button
            type="button"
            variant="destructive"
            onClick={handleCancelSchedule}
            disabled={cancelling || saving}
            className="w-full sm:w-auto"
          >
            {cancelling ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <CalendarX className="mr-2 h-4 w-4" />
            )}
            Cancelar agendamento
          </Button>
          <Button type="button" onClick={handleSave} disabled={saving || cancelling}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
