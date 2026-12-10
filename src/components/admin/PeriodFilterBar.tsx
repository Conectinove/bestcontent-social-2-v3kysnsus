import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CalendarDays, Download, FileText, FileSpreadsheet, Printer } from 'lucide-react'
import type { PeriodPreset } from '@/services/admin-dashboard-metrics'

/**
 * Filtro de período do dashboard admin (presets 7/30/90 dias, mês atual e
 * anterior, datas personalizadas) + ações de exportação CSV/HTML/PDF geradas
 * no frontend a partir das métricas do período ativo.
 */

const PRESETS: { value: string; label: string }[] = [
  { value: '7d', label: 'Últimos 7 dias' },
  { value: '30d', label: 'Últimos 30 dias' },
  { value: '90d', label: 'Últimos 90 dias' },
  { value: 'thisMonth', label: 'Mês atual' },
  { value: 'lastMonth', label: 'Mês anterior' },
]

type Props = {
  preset: PeriodPreset
  customRange: { from: string; to: string } | null
  loading: boolean
  exportDisabled: boolean
  onPreset: (p: PeriodPreset) => void
  onCustom: (range: { from: string; to: string }) => void
  onExport: (kind: 'csv' | 'html' | 'pdf') => void
}

export function PeriodFilterBar({
  preset,
  customRange,
  loading,
  exportDisabled,
  onPreset,
  onCustom,
  onExport,
}: Props) {
  const from = customRange?.from || ''
  const to = customRange?.to || ''

  return (
    <section
      aria-label="Filtro de período e exportações"
      className="rounded-2xl border border-border/70 bg-card/60 p-3 space-y-3"
    >
      <div
        className="flex flex-wrap items-end gap-2"
        role="group"
        aria-label="Filtrar métricas por período"
      >
        <div className="w-[10.5rem]">
          <Label
            htmlFor="admin-metrics-preset"
            className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground"
          >
            Período
          </Label>
          <Select
            value={preset}
            onValueChange={(v) => {
              if (v === 'custom') {
                // Ao escolher "Personalizado", parte das datas já preenchidas.
                onCustom({ from: from || '', to: to || '' })
              } else {
                onPreset(v as PeriodPreset)
              }
            }}
          >
            <SelectTrigger id="admin-metrics-preset" className="mt-1 h-9">
              <span className="flex items-center gap-1.5 min-w-0">
                <CalendarDays className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                <SelectValue placeholder="Período" />
              </span>
            </SelectTrigger>
            <SelectContent>
              {PRESETS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
              <SelectItem value="custom">Personalizado…</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label
            htmlFor="admin-metrics-from"
            className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground"
          >
            De
          </Label>
          <Input
            id="admin-metrics-from"
            type="date"
            value={from}
            onChange={(ev) => onCustom({ from: ev.target.value, to })}
            className="mt-1 h-9 w-[9.5rem]"
          />
        </div>

        <div>
          <Label
            htmlFor="admin-metrics-to"
            className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground"
          >
            Até
          </Label>
          <Input
            id="admin-metrics-to"
            type="date"
            value={to}
            onChange={(ev) => onCustom({ from, to: ev.target.value })}
            className="mt-1 h-9 w-[9.5rem]"
          />
        </div>
      </div>

      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Exportar métricas do período"
      >
        <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mr-1">
          Exportar:
        </span>
        <Button
          size="sm"
          variant="outline"
          className="h-8 rounded-xl text-xs gap-1.5"
          disabled={exportDisabled || loading}
          onClick={() => onExport('csv')}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden /> CSV
          <Download className="w-3 h-3 opacity-60" aria-hidden />
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 rounded-xl text-xs gap-1.5"
          disabled={exportDisabled || loading}
          onClick={() => onExport('html')}
        >
          <FileText className="w-3.5 h-3.5" aria-hidden /> HTML
          <Download className="w-3 h-3 opacity-60" aria-hidden />
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 rounded-xl text-xs gap-1.5"
          disabled={exportDisabled || loading}
          onClick={() => onExport('pdf')}
        >
          <Printer className="w-3.5 h-3.5" aria-hidden /> PDF
        </Button>
      </div>
    </section>
  )
}
