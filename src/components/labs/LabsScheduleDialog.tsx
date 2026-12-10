import { useCallback, useEffect, useState } from 'react'
import {
  CalendarClock,
  CalendarPlus,
  Loader2,
  Pencil,
  Share2,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import {
  cancelLabsSchedule,
  createLabsSchedule,
  listLabsSchedule,
  updateLabsSchedule,
  LABS_SHARE_NETWORKS,
  LABS_REMINDER_OPTIONS,
  LABS_REMINDER_MAX_MINUTES,
  validateReminderMinutes,
  type LabsScheduleItem,
} from '@/services/labs-schedule'

// Reexportado do serviço (fonte única); mantido aqui para usos existentes.
export { LABS_SHARE_NETWORKS } from '@/services/labs-schedule'

// =========================================================================
// Modal de agendamento de publicação editorial dos Labs (/app/labs).
// Data/hora futura + compartilhamento automático (auto-share) ao publicar.
// Lista os agendamentos existentes do item com status e permite editar
// (data/hora, redes, recorrência) ou cancelar cada um deles.
// Backend: hook labs_schedule.js (rotas /backend/v1/labs/schedule*).
// =========================================================================

const NETWORK_LABEL: Record<string, string> = Object.fromEntries(
  LABS_SHARE_NETWORKS.map((n) => [n.value, n.label]),
)

const RECURRENCE_OPTIONS = [
  { value: 'none', label: 'Não repetir' },
  { value: 'weekly', label: 'Semanal' },
  { value: 'monthly', label: 'Mensal' },
] as const

const formatDateTime = (value?: string): string => {
  if (!value) return '—'
  const d = new Date(value)
  if (isNaN(d.getTime())) return value
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Valor default do input: daqui a 1 dia, arredondado nos minutos. */
const defaultDateTime = (): string => {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000)
  d.setSeconds(0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** ISO/datetime do backend -> valor de <input type="datetime-local">. */
const toLocalInput = (value?: string): string => {
  if (!value) return defaultDateTime()
  const d = new Date(value)
  if (isNaN(d.getTime())) return defaultDateTime()
  d.setSeconds(0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export interface LabsScheduleDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Item editorial a agendar (section + itemId + título). */
  item: { section: string; itemId: string; title: string; url?: string } | null
  /** Quando muda, recarrega a lista (ex.: após criar/cancelar lá fora). */
  reloadKey?: number
  /** Chamado após criar/editar/cancelar, para a página recarregar badges. */
  onChanged?: () => void
}

export function LabsScheduleDialog({
  open,
  onOpenChange,
  item,
  reloadKey,
  onChanged,
}: LabsScheduleDialogProps) {
  const { toast } = useToast()
  const [items, setItems] = useState<LabsScheduleItem[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [dateTime, setDateTime] = useState(defaultDateTime)
  const [autoShare, setAutoShare] = useState(false)
  const [networks, setNetworks] = useState<string[]>([])
  const [recurrence, setRecurrence] = useState<'none' | 'weekly' | 'monthly'>('none')
  const [reminderMinutes, setReminderMinutes] = useState(0)
  // Minutos personalizados digitados pelo usuário ('' = vazio, null = modo preset).
  const [customReminder, setCustomReminder] = useState<string | null>(null)
  // Agendamento em edição (null = criando um novo).
  const [editing, setEditing] = useState<LabsScheduleItem | null>(null)

  const isReminderPresetValue = (v: number): boolean =>
    LABS_REMINDER_OPTIONS.some((o) => o.value === v)

  const startEdit = (s: LabsScheduleItem) => {
    setEditing(s)
    setDateTime(toLocalInput(s.scheduledAt))
    setAutoShare(s.autoShare)
    setNetworks(s.networks)
    setRecurrence(s.recurrence === 'weekly' || s.recurrence === 'monthly' ? s.recurrence : 'none')
    setReminderMinutes(s.reminderMinutes)
    if (isReminderPresetValue(s.reminderMinutes)) {
      setCustomReminder(null)
    } else {
      setCustomReminder(String(s.reminderMinutes))
    }
  }

  const resetForm = () => {
    setEditing(null)
    setDateTime(defaultDateTime())
    setAutoShare(false)
    setNetworks([])
    setRecurrence('none')
    setReminderMinutes(0)
    setCustomReminder(null)
  }

  /** Seleção pelo select: volta ao modo preset e limpa o campo personalizado. */
  const applyReminderPreset = (value: number) => {
    setReminderMinutes(value)
    setCustomReminder(null)
  }

  /** Digitação no campo personalizado: '' = sem lembrete (0); número = custom. */
  const applyReminderCustom = (raw: string) => {
    const trimmed = raw.trim()
    if (trimmed === '') {
      setCustomReminder('')
      setReminderMinutes(0)
      return
    }
    const n = Number(trimmed)
    if (!isFinite(n)) {
      setCustomReminder(trimmed)
      return
    }
    setCustomReminder(trimmed)
    setReminderMinutes(Math.floor(n))
  }

  const load = useCallback(async () => {
    if (!item) return
    setLoading(true)
    try {
      const all = await listLabsSchedule()
      setItems(all.filter((i) => i.section === item.section && i.itemId === item.itemId))
    } catch (err) {
      toast({
        title: 'Falha ao carregar agendamentos',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [item, toast])

  useEffect(() => {
    if (open) void load()
  }, [open, load, reloadKey])

  const toggleNetwork = (value: string) => {
    setNetworks((prev) =>
      prev.includes(value) ? prev.filter((n) => n !== value) : [...prev, value],
    )
  }

  const handleSchedule = async () => {
    if (!item) return
    if (!dateTime || isNaN(Date.parse(dateTime))) {
      toast({
        title: 'Data inválida',
        description: 'Escolha uma data/hora para a publicação.',
        variant: 'destructive',
      })
      return
    }
    // Lembrete personalizado fora da faixa bloqueia o salvamento.
    if (customReminder !== null && customReminder !== '') {
      const err = validateReminderMinutes(Number(customReminder))
      if (err) {
        toast({
          title: 'Lembrete inválido',
          description: err,
          variant: 'destructive',
        })
        return
      }
    }
    setSaving(true)
    try {
      if (editing) {
        const res = await updateLabsSchedule({
          id: editing.id,
          section: editing.section,
          itemId: editing.itemId,
          title: editing.title,
          url: editing.url,
          scheduledAt: dateTime,
          autoShare,
          networks: autoShare ? networks : [],
          recurrence,
          reminderMinutes,
        })
        if (res.rescheduled) {
          toast({
            title: 'Agendamento atualizado',
            description: `${formatDateTime(dateTime)} — o evento do Google Calendar será recriado na próxima publicação.`,
          })
        } else {
          toast({ title: 'Agendamento atualizado' })
        }
      } else {
        await createLabsSchedule({
          section: item.section,
          itemId: item.itemId,
          title: item.title,
          url: item.url || '',
          scheduledAt: dateTime,
          autoShare,
          networks: autoShare ? networks : [],
          recurrence,
          reminderMinutes,
        })
        toast({
          title: 'Publicação agendada',
          description: `${item.title} — ${formatDateTime(dateTime)}${autoShare ? ` · auto-share: ${networks.map((n) => NETWORK_LABEL[n] || n).join(', ')}` : ''}`,
        })
      }
      resetForm()
      await load()
      onChanged?.()
    } catch (err) {
      toast({
        title: editing ? 'Falha ao salvar edição' : 'Falha ao agendar',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = async (id: string) => {
    setBusyId(id)
    try {
      await cancelLabsSchedule(id)
      toast({ title: 'Agendamento cancelado' })
      if (editing?.id === id) resetForm()
      await load()
      onChanged?.()
    } catch (err) {
      toast({
        title: 'Falha ao cancelar',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-sm flex items-center gap-2">
            <CalendarClock className="w-4 h-4" /> Agendar publicação
          </DialogTitle>
          <DialogDescription className="text-xs line-clamp-2">
            {item?.title || 'Escolha um item editorial da página.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {editing && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/5 px-3 py-2">
              <p className="text-[11px] font-semibold text-foreground min-w-0 truncate">
                Editando agendamento de {formatDateTime(editing.scheduledAt)}
              </p>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 text-[10px] rounded-full"
                onClick={resetForm}
              >
                <X className="w-3 h-3" /> Cancelar edição
              </Button>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="labs-schedule-datetime" className="text-xs font-semibold">
              Data e hora da publicação
            </Label>
            <Input
              id="labs-schedule-datetime"
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="text-xs rounded-xl"
            />
            <p className="text-[10px] text-muted-foreground">
              O cron dos Labs publica automaticamente a cada 5 minutos após a hora marcada.
            </p>
          </div>

          <Card className="p-3 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer" htmlFor="labs-autoshare">
              <Checkbox
                id="labs-autoshare"
                checked={autoShare}
                onCheckedChange={(v) => setAutoShare(v === true)}
              />
              <Share2 className="w-3.5 h-3.5 text-primary" />
              <span className="text-xs font-semibold">Compartilhar automaticamente nas redes</span>
            </label>
            {autoShare && (
              <div className="flex flex-wrap gap-1.5 pt-1 pl-6">
                {LABS_SHARE_NETWORKS.map((n) => {
                  const checked = networks.includes(n.value)
                  return (
                    <button
                      key={n.value}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleNetwork(n.value)}
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                        checked
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border text-muted-foreground hover:border-primary/50'
                      }`}
                    >
                      {n.label}
                    </button>
                  )
                })}
              </div>
            )}
            <div className="space-y-1 pt-1">
              <Label
                htmlFor="labs-reminder"
                className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
              >
                Lembrete
              </Label>
              <div className="flex gap-1.5">
                <select
                  id="labs-reminder"
                  value={customReminder !== null ? 'custom' : String(reminderMinutes)}
                  onChange={(e) => {
                    if (e.target.value === 'custom') {
                      setCustomReminder(customReminder ?? '')
                    } else {
                      applyReminderPreset(Number(e.target.value))
                    }
                  }}
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs"
                >
                  {LABS_REMINDER_OPTIONS.map((o) => (
                    <option key={o.value} value={String(o.value)}>
                      {o.label}
                    </option>
                  ))}
                  <option value="custom">Personalizado…</option>
                </select>
                {customReminder !== null && (
                  <div className="relative w-36 shrink-0">
                    <Timer
                      className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="labs-reminder-custom"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={LABS_REMINDER_MAX_MINUTES}
                      step={1}
                      placeholder="Minutos"
                      value={customReminder}
                      onChange={(e) => applyReminderCustom(e.target.value)}
                      aria-label="Minutos personalizados do lembrete"
                      className="pl-8 h-8 text-xs rounded-xl"
                    />
                  </div>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground">
                {customReminder !== null
                  ? 'Minutos antes da publicação (0 a 20160 = 14 dias). Vazio = sem lembrete.'
                  : 'Avisamos in-app e por e-mail antes da publicação.'}
              </p>
            </div>
            <div className="space-y-1 pt-1">
              <Label
                htmlFor="labs-recurrence"
                className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
              >
                Repetir
              </Label>
              <select
                id="labs-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as 'none' | 'weekly' | 'monthly')}
                className="w-full rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs"
              >
                {RECURRENCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </Card>

          <div className="space-y-2">
            <h5 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Agendamentos deste item
            </h5>
            {loading ? (
              <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin" /> Carregando…
              </p>
            ) : items.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                Nenhum agendamento ainda para este item.
              </p>
            ) : (
              <div className="space-y-1.5">
                {items.map((s) => {
                  const isScheduled = s.status === 'scheduled'
                  const isEditing = editing?.id === s.id
                  return (
                    <div key={s.id} className={cnRound(isEditing)}>
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <Badge
                          variant="outline"
                          className={`text-[9px] font-bold gap-1 ${
                            isScheduled
                              ? 'border-amber-500/40 text-amber-600'
                              : 'border-emerald-500/40 text-emerald-600'
                          }`}
                        >
                          <CalendarClock className="w-3 h-3" />
                          {isScheduled ? 'Agendado' : 'Publicado'}
                        </Badge>
                        <span className="text-[11px] text-foreground truncate">
                          {formatDateTime(s.scheduledAt)}
                        </span>
                        {s.autoShare && s.networks.length > 0 && (
                          <Badge
                            variant="outline"
                            className="text-[9px] font-bold gap-1 border-primary/40 text-primary"
                          >
                            <Share2 className="w-3 h-3" />
                            {s.networks.map((n) => NETWORK_LABEL[n] || n).join(', ')}
                          </Badge>
                        )}
                      </div>
                      {isScheduled && (
                        <div className="flex items-center gap-0.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Editar agendamento de ${formatDateTime(s.scheduledAt)}`}
                            className="h-6 w-6 p-0 text-muted-foreground hover:text-primary"
                            onClick={() => (isEditing ? resetForm() : startEdit(s))}
                          >
                            <Pencil className="w-3 h-3" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Cancelar agendamento de ${formatDateTime(s.scheduledAt)}`}
                            className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                            disabled={busyId === s.id}
                            onClick={() => void handleCancel(s.id)}
                          >
                            {busyId === s.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Trash2 className="w-3 h-3" />
                            )}
                          </Button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="rounded-xl text-xs"
          >
            <X className="w-3.5 h-3.5" /> Fechar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSchedule}
            disabled={saving || !item}
            className="rounded-xl text-xs font-bold"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : editing ? (
              <Pencil className="w-3.5 h-3.5" />
            ) : (
              <CalendarPlus className="w-3.5 h-3.5" />
            )}
            {editing ? 'Salvar edição' : 'Agendar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Destaque sutil na linha em edição. */
const cnRound = (isEditing: boolean): string =>
  `flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 ${
    isEditing ? 'border-primary/60 bg-primary/5' : 'border-border/60'
  }`
