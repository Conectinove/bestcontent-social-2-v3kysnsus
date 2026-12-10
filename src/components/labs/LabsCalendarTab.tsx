import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Loader2, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { listLabsSchedule, type LabsScheduleItem } from '@/services/labs-schedule'
import { LabsScheduleDialog } from './LabsScheduleDialog'

// =========================================================================
// Aba Calendário dos Labs (/app/labs, só admin).
// Grade mensal 6x7 com os agendamentos da coleção labs_publication_schedule
// coloridos por status. Filtro por status (Todos/Agendado/Publicado/Cancelado)
// com contagens recorta grade e lista do dia. Botão Editar reabre o modal de
// agendamento preenchido (updateLabsSchedule -> /labs/schedule/update).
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

export function LabsCalendarTab() {
  const { toast } = useToast()
  const [items, setItems] = useState<LabsScheduleItem[]>([])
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

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  const byDay = useMemo(() => {
    // Map de dia -> itens (chaves string; nunca {} indexado por variável).
    const map = new Map<string, LabsScheduleItem[]>()
    for (const it of filtered) {
      const key = dayKey(it.scheduledAt)
      if (!key) continue
      const arr = map.get(key)
      if (arr) arr.push(it)
      else map.set(key, [it])
    }
    return map
  }, [filtered])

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

      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-bold flex items-center gap-1.5">
          <CalendarDays className="w-4 h-4 text-primary" /> {monthLabel}
        </h4>
        <div className="flex items-center gap-1">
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
                <button
                  key={key + idx}
                  type="button"
                  onClick={() => setSelectedDay(isSelected ? null : key)}
                  className={`min-h-[64px] rounded-lg border p-1 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                    isSelected
                      ? 'border-primary bg-primary/5'
                      : inMonth
                        ? 'border-border hover:border-primary/40'
                        : 'border-border/40 opacity-40'
                  }`}
                >
                  <span
                    className={`text-[10px] font-bold ${isToday ? 'text-primary' : 'text-muted-foreground'}`}
                  >
                    {day.getDate()}
                  </span>
                  <div className="flex flex-wrap gap-0.5 mt-0.5">
                    {dayItems.slice(0, 3).map((it) => (
                      <span
                        key={it.id}
                        title={`${timeLabel(it.scheduledAt)} · ${it.title}`}
                        className={`h-1.5 w-1.5 rounded-full ${
                          it.status === 'published'
                            ? 'bg-emerald-500'
                            : it.status === 'canceled'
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
                </button>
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
                  {daySelected.map((it) => (
                    <li
                      key={it.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold truncate">{it.title}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {timeLabel(it.scheduledAt)} · {STATUS_LABEL[it.status] || it.status}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Badge
                          variant="outline"
                          className={`text-[9px] font-bold ${statusClasses[it.status] || ''}`}
                        >
                          {STATUS_LABEL[it.status] || it.status}
                        </Badge>
                        {it.status === 'scheduled' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-6 w-6 p-0 text-muted-foreground hover:text-primary"
                            aria-label={`Editar agendamento de ${it.title}`}
                            onClick={() => openEdit(it)}
                          >
                            <Pencil className="w-3 h-3" />
                          </Button>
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
