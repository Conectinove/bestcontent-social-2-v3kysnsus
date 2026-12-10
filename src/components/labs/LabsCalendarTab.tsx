import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Loader2, Pencil, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import {
  listLabsSchedule,
  syncLabsGcal,
  type LabsGcalEvent,
  type LabsOutlookEvent,
  type LabsScheduleItem,
} from '@/services/labs-schedule'
import { LabsScheduleDialog } from './LabsScheduleDialog'
import { useLabsCalendarDrag } from './use-labs-calendar-drag'
import { useLabsOutlookSync } from './use-labs-outlook-sync'

// =========================================================================
// Aba Calendário dos Labs (/app/labs, só admin).
// Grade mensal 6x7 com os agendamentos da coleção labs_publication_schedule
// coloridos por status — MAIS os eventos sincronizados DE VOLTA do Google
// Calendar do dono (labs_gcal_events, sync owner-mode via /labs/gcal/sync),
// sempre em azul para diferenciar. Filtro por status (Todos/Agendado/
// Publicado/Cancelado) com contagens recorta grade e lista do dia. Botão
// Editar reabre o modal de agendamento preenchido (updateLabsSchedule).
// =========================================================================

type StatusFilter = 'all' | 'scheduled' | 'published' | 'canceled'

const STATUS_CHIPS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'scheduled', label: 'Agendado' },
  { value: 'published', label: 'Publicado' },
  { value: 'canceled', label: 'Cancelado' },
]

const STATUS_LABEL: Record<string, string> = {
  scheduled: 'Agendado',
  published: 'Publicado',
  canceled: 'Cancelado',
}

const statusClasses: Record<string, string> = {
  scheduled: 'bg-amber-500/15 text-amber-600 border-amber-500/40',
  published: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/40',
  canceled: 'bg-rose-500/10 text-rose-600 border-rose-500/40',
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

/** Chave local YYYY-MM-DD (sem TZ shift). */
const dayKey = (value: string): string => {
  const d = new Date(value)
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const timeLabel = (value: string): string => {
  const d = new Date(value)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

/** Move scheduledAt para o dia dayKey mantendo o horário (movimento otimista). */
const optimisticScheduledAt = (scheduledAt: string, dayKeyValue: string): string => {
  const d = new Date(scheduledAt)
  const [, y, m, dd] = dayKeyValue.match(/^(\d{4})-(\d{2})-(\d{2})$/)?.map(Number) || []
  if (isNaN(d.getTime()) || !y || !m || !dd) return scheduledAt
  d.setFullYear(y, m - 1, dd)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Entrada unificada da lista do dia (agendamento do Labs, evento GCal ou Outlook). */
interface DayEntry {
  kind: 'labs' | 'gcal' | 'outlook'
  key: string
  time: string
  title: string
  labs?: LabsScheduleItem
  gcal?: LabsGcalEvent
  outlook?: LabsOutlookEvent
}

export function LabsCalendarTab() {
  const { toast } = useToast()
  const [items, setItems] = useState<LabsScheduleItem[]>([])
  const [gcalEvents, setGcalEvents] = useState<LabsGcalEvent[]>([])
  const [gcalLoading, setGcalLoading] = useState(false)
  const [gcalError, setGcalError] = useState<string | null>(null)
  const { outlookEvents, outlookLoading, outlookError, loadOutlook } = useLabsOutlookSync()
  const {
    draggingId,
    dragOverDay,
    isDraggable,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDragEnd,
  } = useLabsCalendarDrag({
    // Otimista: muda o card de dia no estado local antes da chamada ao servidor.
    onOptimisticMove: (id, nextDayKey) =>
      setItems((prev) =>
        prev.map((it) =>
          it.id === id
            ? { ...it, scheduledAt: optimisticScheduledAt(it.scheduledAt, nextDayKey) }
            : it,
        ),
      ),
    onReload: () => void load(),
  })
  const [loading, setLoading] = useState(false)
  const [cursor, setCursor] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [editItem, setEditItem] = useState<{
    section: string
    itemId: string
    title: string
    url?: string
  } | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      setItems(await listLabsSchedule())
    } catch (err) {
      toast({
        title: 'Falha ao carregar calendário',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  // Sync do GCal: nunca lança (serviço devolve success/erro) — estado azul
  // separado, para o calendário abrir mesmo se a conta do dono falhar.
  const loadGcal = useCallback(async () => {
    setGcalLoading(true)
    try {
      const res = await syncLabsGcal()
      if (res.success) {
        setGcalEvents(res.items)
        setGcalError(null)
      } else {
        setGcalError(res.error || 'Falha ao sincronizar o Google Calendar.')
      }
    } finally {
      setGcalLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    void loadGcal()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadGcal])

  const counts = useMemo(() => {
    const c = { all: items.length, scheduled: 0, published: 0, canceled: 0 }
    for (const it of items) {
      const s = STATUS_LABEL[it.status] ? it.status : 'scheduled'
      if (s === 'scheduled') c.scheduled += 1
      else if (s === 'published') c.published += 1
      else if (s === 'canceled') c.canceled += 1
    }
    return c
  }, [items])

  const filtered = useMemo(
    () => (statusFilter === 'all' ? items : items.filter((i) => i.status === statusFilter)),
    [items, statusFilter],
  )

  // Eventos do GCal/Outlook respeitam o filtro (todos os estados = visíveis).
  const gcalVisible = useMemo(
    () => (statusFilter === 'all' ? gcalEvents : []),
    [gcalEvents, statusFilter],
  )
  const outlookVisible = useMemo(
    () => (statusFilter === 'all' ? outlookEvents : []),
    [outlookEvents, statusFilter],
  )

  const byDay = useMemo(() => {
    // Map de dia -> entradas (chaves string; nunca {} indexado por variável).
    const map = new Map<string, DayEntry[]>()
    const push = (key: string, entry: DayEntry) => {
      const arr = map.get(key)
      if (arr) arr.push(entry)
      else map.set(key, [entry])
    }
    for (const it of filtered) {
      const key = dayKey(it.scheduledAt)
      if (!key) continue
      push(key, {
        kind: 'labs',
        key: `labs-${it.id}`,
        time: it.scheduledAt,
        title: it.title,
        labs: it,
      })
    }
    for (const ev of gcalVisible) {
      const key = dayKey(ev.startAt)
      if (!key) continue
      push(key, {
        kind: 'gcal',
        key: `gcal-${ev.id}`,
        time: ev.startAt,
        title: ev.summary,
        gcal: ev,
      })
    }
    for (const ev of outlookVisible) {
      const key = dayKey(ev.startAt)
      if (!key) continue
      push(key, {
        kind: 'outlook',
        key: `outlook-${ev.id}`,
        time: ev.startAt,
        title: ev.subject,
        outlook: ev,
      })
    }
    return map
  }, [filtered, gcalVisible, outlookVisible])

  const grid = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1)
    const start = new Date(cursor.year, cursor.month, 1 - first.getDay())
    // 6 semanas fixas x 7 dias.
    const weeks: Date[][] = []
    for (let w = 0; w < 6; w++) {
      const row: Date[] = []
      for (let d = 0; d < 7; d++) {
        row.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d))
      }
      weeks.push(row)
    }
    return weeks
  }, [cursor])

  const todayKey = dayKey(new Date().toISOString())

  const daySelected = selectedDay ? byDay.get(selectedDay) || [] : []

  const openEdit = (it: LabsScheduleItem) => {
    setEditItem({ section: it.section, itemId: it.itemId, title: it.title, url: it.url })
    setDialogOpen(true)
  }

  const monthLabel = `${MONTHS[cursor.month]} ${cursor.year}`

  return (
    <div className="space-y-4">
      {/* Filtro por status, padrão dos chips do painel de recusas da comunidade */}
      <div
        className="flex items-center gap-1.5 flex-wrap"
        role="group"
        aria-label="Filtrar por status"
      >
        {STATUS_CHIPS.map((chip) => {
          const active = statusFilter === chip.value
          const count = counts[chip.value as keyof typeof counts] ?? 0
          return (
            <button
              key={chip.value}
              type="button"
              aria-pressed={active}
              onClick={() => setStatusFilter(chip.value)}
              className={`rounded-full border px-3 py-1 text-[11px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border text-muted-foreground hover:border-primary/50'
              }`}
            >
              {chip.label} <span className="opacity-70">({count})</span>
            </button>
          )
        })}
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="text-sm font-bold flex items-center gap-1.5">
          <CalendarDays className="w-4 h-4 text-primary" /> {monthLabel}
        </h4>
        <div className="flex items-center gap-1">
          {/* Contagem dos eventos do GCal sincronizados */}
          <Badge
            variant="outline"
            className="text-[10px] font-bold gap-1 border-blue-500/40 text-blue-600"
            title={
              gcalError
                ? `Sync falhou: ${gcalError}`
                : 'Eventos vindos do Google Calendar do dono (últimos 30 dias + próximos 30)'
            }
          >
            <CalendarDays className="w-3 h-3" />
            {gcalEvents.length}{' '}
            {gcalEvents.length === 1
              ? 'evento do GCal sincronizado'
              : 'eventos do GCal sincronizados'}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 text-[10px] rounded-full"
            disabled={gcalLoading}
            aria-label="Sincronizar eventos do Google Calendar"
            onClick={() => void loadGcal()}
          >
            {gcalLoading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <RefreshCw className="w-3 h-3" />
            )}
            Sincronizar GCal
          </Button>
          <Badge
            variant="outline"
            className="text-[10px] font-bold gap-1 border-violet-500/40 text-violet-600"
            title={
              outlookError
                ? `Sync falhou: ${outlookError}`
                : 'Eventos vindos do Outlook Calendar do dono (últimos 30 dias + próximos 30)'
            }
          >
            <CalendarDays className="w-3 h-3" />
            {outlookEvents.length}{' '}
            {outlookEvents.length === 1
              ? 'evento do Outlook sincronizado'
              : 'eventos do Outlook sincronizados'}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 text-[10px] rounded-full"
            disabled={outlookLoading}
            aria-label="Sincronizar eventos do Outlook Calendar"
            onClick={() => void loadOutlook()}
          >
            {outlookLoading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <RefreshCw className="w-3 h-3" />
            )}
            Sincronizar Outlook
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 w-7 p-0"
            aria-label="Mês anterior"
            onClick={() =>
              setCursor(({ year, month }) =>
                month === 0 ? { year: year - 1, month: 11 } : { year, month: month - 1 },
              )
            }
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 w-7 p-0"
            aria-label="Mês seguinte"
            onClick={() =>
              setCursor(({ year, month }) =>
                month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 },
              )
            }
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {gcalError && (
        <p className="text-[11px] text-amber-600" role="status">
          Google Calendar: {gcalError} — o calendário dos Labs continua funcionando só com os
          agendamentos internos.
        </p>
      )}

      {outlookError && (
        <p className="text-[11px] text-amber-600" role="status">
          Outlook Calendar: {outlookError} — o calendário dos Labs continua funcionando só com os
          agendamentos internos.
        </p>
      )}

      {loading ? (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Carregando agendamentos…
        </p>
      ) : (
        <>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((w) => (
              <span key={w} className="text-[10px] font-bold uppercase text-muted-foreground">
                {w}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {grid.flat().map((day, idx) => {
              const key = dayKey(day.toISOString())
              const inMonth = day.getMonth() === cursor.month
              const dayItems = byDay.get(key) || []
              const isToday = key === todayKey
              const isSelected = selectedDay === key
              return (
                <div
                  key={key + idx}
                  role="button"
                  tabIndex={0}
                  aria-label={`Dia ${day.getDate()}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedDay(isSelected ? null : key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setSelectedDay(isSelected ? null : key)
                    }
                  }}
                  onDragOver={(e) => {
                    if (!draggingId) return
                    e.preventDefault()
                    handleDragOver(key)
                  }}
                  onDragLeave={() => handleDragLeave(key)}
                  onDrop={(e) => {
                    e.preventDefault()
                    const dragged = items.find((it) => it.id === draggingId)
                    void handleDrop(key, dragged)
                  }}
                  className={`min-h-[64px] rounded-lg border p-1 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                    isSelected
                      ? 'border-primary bg-primary/5'
                      : inMonth
                        ? 'border-border hover:border-primary/40'
                        : 'border-border/40 opacity-40'
                  } ${dragOverDay === key ? 'ring-2 ring-primary/60 bg-primary/10' : ''}`}
                >
                  <span
                    className={`text-[10px] font-bold ${isToday ? 'text-primary' : 'text-muted-foreground'}`}
                  >
                    {day.getDate()}
                  </span>
                  <div className="flex flex-wrap gap-0.5 mt-0.5">
                    {/* Pontos: azul = GCal; violeta = Outlook; demais = status do Labs */}
                    {dayItems.slice(0, 3).map((entry) => (
                      <span
                        key={entry.key}
                        title={`${timeLabel(entry.time)} · ${entry.title}`}
                        className={`h-1.5 w-1.5 rounded-full ${
                          entry.kind === 'gcal'
                            ? 'bg-blue-500'
                            : entry.kind === 'outlook'
                              ? 'bg-violet-500'
                              : entry.labs && entry.labs.status === 'published'
                                ? 'bg-emerald-500'
                                : entry.labs && entry.labs.status === 'canceled'
                                  ? 'bg-rose-400'
                                  : 'bg-amber-500'
                        }`}
                      />
                    ))}
                    {dayItems.length > 3 && (
                      <span className="text-[8px] font-bold text-muted-foreground">
                        +{dayItems.length - 3}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {selectedDay && (
            <div className="rounded-xl border border-border p-3 space-y-2">
              <h5 className="text-xs font-bold">
                {selectedDay.split('-').reverse().join('/')} · {daySelected.length}{' '}
                {daySelected.length === 1 ? 'item' : 'itens'}
              </h5>
              {daySelected.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  Nenhum item com esse filtro neste dia.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {daySelected.map((entry) => (
                    <li
                      key={entry.key}
                      draggable={entry.kind === 'labs' && isDraggable(entry.labs)}
                      onDragStart={() => handleDragStart(entry.labs!)}
                      onDragEnd={() => handleDragEnd()}
                      title={
                        entry.kind === 'labs' && entry.labs!.outlookStatus
                          ? entry.labs!.outlookStatus === 'synced'
                            ? 'Outlook: sincronizado'
                            : entry.labs!.outlookStatus === 'failed'
                              ? 'Outlook: falhou'
                              : `Outlook: ${entry.labs!.outlookStatus}`
                          : undefined
                      }
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                        entry.kind === 'gcal'
                          ? 'border-blue-500/40 bg-blue-500/5'
                          : entry.kind === 'outlook'
                            ? 'border-violet-500/40 bg-violet-500/5'
                            : 'border-border/60'
                      } ${draggingId === entry.labs?.id ? 'opacity-50' : ''} ${
                        entry.kind === 'labs' && isDraggable(entry.labs)
                          ? 'cursor-grab active:cursor-grabbing'
                          : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold truncate">{entry.title}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {timeLabel(entry.time)} ·{' '}
                          {entry.kind === 'gcal'
                            ? 'Google Calendar'
                            : entry.kind === 'outlook'
                              ? 'Outlook Calendar'
                              : STATUS_LABEL[entry.labs!.status] || entry.labs!.status}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {entry.kind === 'gcal' ? (
                          <Badge
                            variant="outline"
                            className="text-[9px] font-bold border-blue-500/40 text-blue-600"
                          >
                            GCal
                          </Badge>
                        ) : entry.kind === 'outlook' ? (
                          <Badge
                            variant="outline"
                            className="text-[9px] font-bold border-violet-500/40 text-violet-600"
                          >
                            Outlook
                          </Badge>
                        ) : (
                          <>
                            <Badge
                              variant="outline"
                              className={`text-[9px] font-bold ${statusClasses[entry.labs!.status] || ''}`}
                            >
                              {STATUS_LABEL[entry.labs!.status] || entry.labs!.status}
                            </Badge>
                            {entry.labs!.status === 'published' && entry.labs!.outlookStatus && (
                              <Badge
                                variant="outline"
                                title={
                                  entry.labs!.outlookStatus === 'synced'
                                    ? 'Evento criado no Outlook Calendar do dono'
                                    : 'Falha ao criar o evento no Outlook Calendar do dono'
                                }
                                className={
                                  entry.labs!.outlookStatus === 'synced'
                                    ? 'text-[9px] font-bold border-emerald-500/40 text-emerald-600'
                                    : entry.labs!.outlookStatus === 'failed'
                                      ? 'text-[9px] font-bold border-amber-500/40 text-amber-600'
                                      : 'text-[9px] font-bold border-border'
                                }
                              >
                                {entry.labs!.outlookStatus === 'synced'
                                  ? 'Outlook ✓'
                                  : entry.labs!.outlookStatus === 'failed'
                                    ? 'Outlook falhou'
                                    : `Outlook: ${entry.labs!.outlookStatus}`}
                              </Badge>
                            )}
                            {entry.labs!.status === 'scheduled' && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0 text-muted-foreground hover:text-primary"
                                aria-label={`Editar agendamento de ${entry.title}`}
                                onClick={() => openEdit(entry.labs!)}
                              >
                                <Pencil className="w-3 h-3" />
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      <LabsScheduleDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        item={editItem}
        onChanged={() => void load()}
      />
    </div>
  )
}
