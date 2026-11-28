import { Calendar } from 'lucide-react'
import { cn } from '@/lib/utils'

export type PeriodFilterValue = '7d' | '30d' | '90d' | 'mes_atual' | 'all'

export const PERIOD_FILTER_OPTIONS: { value: PeriodFilterValue; label: string }[] = [
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
  { value: '90d', label: '90 dias' },
  { value: 'mes_atual', label: 'Mês atual' },
  { value: 'all', label: 'Tudo' },
]

/**
 * Retorna a data mínima (início do período) para o valor do filtro,
 * ou null quando o filtro é 'all' / 'mes_atual' (o mês atual é tratado
 * como "criado a partir do dia 1º do mês corrente" — também via minDate).
 */
export function getPeriodFilterMinDate(value: PeriodFilterValue): Date | null {
  const now = new Date()
  switch (value) {
    case '7d': {
      const d = new Date(now)
      d.setDate(d.getDate() - 7)
      d.setHours(0, 0, 0, 0)
      return d
    }
    case '30d': {
      const d = new Date(now)
      d.setDate(d.getDate() - 30)
      d.setHours(0, 0, 0, 0)
      return d
    }
    case '90d': {
      const d = new Date(now)
      d.setDate(d.getDate() - 90)
      d.setHours(0, 0, 0, 0)
      return d
    }
    case 'mes_atual':
      return new Date(now.getFullYear(), now.getMonth(), 1)
    case 'all':
    default:
      return null
  }
}

interface PeriodFilterBarProps {
  value: PeriodFilterValue
  onChange: (value: PeriodFilterValue) => void
  className?: string
}

/** Barra de botões de filtro por período (7/30/90 dias, mês atual, tudo). */
export function PeriodFilterBar({ value, onChange, className }: PeriodFilterBarProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-1 rounded-xl bg-card border border-border/80 p-1 shrink-0 self-start',
        className,
      )}
      role="group"
      aria-label="Filtrar por período"
    >
      <Calendar className="w-3.5 h-3.5 text-muted-foreground mx-1 shrink-0" aria-hidden="true" />
      {PERIOD_FILTER_OPTIONS.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          aria-pressed={value === opt.value}
          className={cn(
            'px-2.5 py-1 text-xs font-bold rounded-lg transition-all whitespace-nowrap min-h-[28px]',
            value === opt.value
              ? 'bg-purple-600 text-white shadow-xs'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}
