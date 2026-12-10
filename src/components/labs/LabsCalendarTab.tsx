import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  RotateCcw,
  Share2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { listLabsSchedule, type LabsScheduleItem } from '@/services/labs-schedule'
import { cn } from '@/lib/utils'

// =========================================================================
// Calendário mensal de publicações do Labs (/app/labs).
// Grade mensal com os itens agendados/publicados nos seus dias; clique no
// dia abre os itens; navegação mês anterior/próximo; badge de auto-share.
// Backend: hook labs_schedule.js (rotas /backend/v1/labs/schedule*).
// =========================================================================

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const

const MONTHS_PT = [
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
] as const

/** Redes (mesmas do dialog de agendamento). */
const NETWORK_LABEL: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  x: 'X',
  whatsapp: 'WhatsApp',
}

const statusBadgeClass = (status: string): string => {
  if (status === 'published') return 'border-emerald-500/40 text-emerald-600'
  return 'border-amber-500/40 text-amber-600'
}

const formatTime = (iso?: string): string => {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

/** Chave de dia local (AAAA-MM-DD) — o agendamento é sempre no fuso local. */
const dayKey = (iso: string): string => {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function LabsCalendarTab() {
  const { toast } = useToast()
  const [items, setItems] = useState<LabsScheduleItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [cursor, setCursor] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const [selectedDay, setSelectedDay] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setItems(await listLabsSchedule())
      setLoadError(false)
    } catch (err) {
      toast({
        title: 'Falha ao carregar o calendário',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  // Grade do mês: 6 semanas x 7 dias, começa no domingo da 1ª semana.
  const grid = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1)
    const startOffset = first.getDay()
    const days: { key: string; day: number; inMonth: boolean }[] = []
    const total = 42
    for (let i = 0; i < total; i++) {
      const d = new Date(cursor.year, cursor.month, i - startOffset + 1)
      days.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
        day: d.getDate(),
        inMonth: d.getMonth() === cursor.month,
      })
    }
    return days
  }, [cursor])

  const byDay = useMemo(() => {
    const map: Record<string, LabsScheduleItem[]> = Object.create(null)
    for (let i = 0; i < items.length; i++) {
      const k = dayKey(items[i].scheduledAt)
      if (!k) continue
      if (!map[k]) map[k] = []
      map[k].push(items[i])
    }
    return map
  }, [items])

  const todayKey = dayKey(new Date().toISOString())

  const moveMonth = (delta: number) => {
    setSelectedDay(null)
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })
  }

  const selectedItems = selectedDay ? byDay[selectedDay] || [] : []

  if (loading) {
    return (
      <Card className="p-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando calendário…
      </Card>
    )
  }

  if (loadError) {
    return (
      <Card className="p-6 flex flex-col items-center justify-center gap-2 text-center border-destructive/30 bg-destructive/5">
        <AlertCircle className="w-5 h-5 text-destructive" />
        <p className="text-xs font-semibold">Falha ao carregar o calendário</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void load()}
          className="rounded-xl text-xs font-bold gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Tentar novamente
        </Button>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Calendário de publicações
        </h4>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label="Mês anterior"
            className="h-7 w-7 p-0"
            onClick={() => moveMonth(-1)}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <span className="text-xs font-bold min-w-[130px] text-center">
            {MONTHS_PT[cursor.month]} {cursor.year}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label="Próximo mês"
            className="h-7 w-7 p-0"
            onClick={() => moveMonth(1)}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 text-[11px] gap-1"
            onClick={load}
          >
            <RefreshCw className="w-3 h-3" /> Atualizar
          </Button>
        </div>
      </div>

      <Card className="p-3">
        <div className="grid grid-cols-7 gap-1 mb-1">
          {WEEKDAYS.map((w) => (
            <div
              key={w}
              className="text-center text-[9px] font-bold uppercase tracking-wider text-muted-foreground py-1"
            >
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {grid.map((cell) => {
            const dayItems = byDay[cell.key] || []
            const isToday = cell.key === todayKey
            const isSelected = selectedDay === cell.key
            return (
              <button
                key={cell.key}
                type="button"
                aria-label={`Dia ${cell.day}${dayItems.length > 0 ? `, ${dayItems.length} publicação(ões)` : ''}`}
                onClick={() => setSelectedDay(isSelected ? null : cell.key)}
                className={cn(
                  'min-h-[52px] rounded-lg border p-1 text-left align-top transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary',
                  cell.inMonth
                    ? 'border-border/60 bg-background'
                    : 'border-transparent bg-muted/30 text-muted-foreground/50',
                  isToday && 'ring-1 ring-primary/60',
                  isSelected && 'border-primary bg-primary/5',
                  dayItems.length > 0 && !isSelected && 'hover:border-primary/50',
                )}
              >
                <span className="text-[10px] font-bold">{cell.day}</span>
                {dayItems.length > 0 && (
                  <span className="mt-0.5 flex flex-col gap-0.5">
                    {dayItems.slice(0, 2).map((it) => (
                      <span
                        key={it.id}
                        className={cn(
                          'block truncate rounded px-1 py-0.5 text-[8px] font-semibold leading-tight',
                          it.status === 'published'
                            ? 'bg-emerald-500/15 text-emerald-600'
                            : 'bg-amber-500/15 text-amber-600',
                        )}
                      >
                        {formatTime(it.scheduledAt)} {it.title}
                      </span>
                    ))}
                    {dayItems.length > 2 && (
                      <span className="text-[8px] text-muted-foreground px-1">
                        +{dayItems.length - 2}
                      </span>
                    )}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </Card>

      {selectedDay && (
        <Card className="p-3 space-y-2">
          <h5 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Publicações de {selectedDay.split('-').reverse().join('/')}
          </h5>
          {selectedItems.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">Nenhuma publicação neste dia.</p>
          ) : (
            <div className="space-y-1.5">
              {selectedItems.map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/60 px-2.5 py-1.5 flex-wrap"
                >
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    <Badge
                      variant="outline"
                      className={cn('text-[9px] font-bold gap-1', statusBadgeClass(it.status))}
                    >
                      <CalendarClock className="w-3 h-3" />
                      {it.status === 'published' ? 'Publicado' : 'Agendado'}
                    </Badge>
                    <span className="text-[11px] font-semibold text-foreground truncate max-w-[220px]">
                      {it.title}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {formatTime(it.scheduledAt)}
                    </span>
                  </div>
                  {it.autoShare && (
                    <Badge
                      variant="outline"
                      className="text-[9px] font-bold gap-1 border-primary/40 text-primary"
                    >
                      <Share2 className="w-3 h-3" />
                      {it.networks.length > 0
                        ? it.networks.map((n) => NETWORK_LABEL[n] || n).join(', ')
                        : 'auto-share'}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
