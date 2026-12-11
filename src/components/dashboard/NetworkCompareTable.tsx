/**
 * Comparação lado a lado de métricas entre redes (Visão Geral). Para cada
 * métrica, a rede líder recebe o rótulo "líder" (texto, não só cor).
 */
import type { NetworkBreakdownItem } from '@/services/content-metrics'

interface NetworkCompareTableProps {
  rows: Array<{ label: string; data: NetworkBreakdownItem }>
}

type MetricKey = 'total' | 'published' | 'scheduled' | 'share'

const METRICS: Array<{ key: MetricKey; label: string }> = [
  { key: 'total', label: 'Posts criados' },
  { key: 'published', label: 'Publicados' },
  { key: 'scheduled', label: 'Agendados' },
  { key: 'share', label: '% publicados' },
]

function metricValue(item: NetworkBreakdownItem, key: MetricKey): number {
  if (key === 'share') return item.total > 0 ? Math.round((item.published / item.total) * 100) : 0
  return item[key]
}

export function NetworkCompareTable({ rows }: NetworkCompareTableProps) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border/60">
      <table className="w-full text-xs">
        <caption className="sr-only">Comparação de métricas entre redes selecionadas</caption>
        <thead>
          <tr className="bg-muted/40 text-muted-foreground">
            <th scope="col" className="text-left font-semibold p-2">
              Métrica
            </th>
            {rows.map((r) => (
              <th key={r.data.network} scope="col" className="text-right font-semibold p-2">
                {r.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {METRICS.map((m) => {
            const values = rows.map((r) => metricValue(r.data, m.key))
            const max = Math.max(...values)
            // Empate ou tudo zero não tem líder
            const hasLeader = max > 0 && values.filter((v) => v === max).length === 1
            return (
              <tr key={m.key} className="border-t border-border/60">
                <th scope="row" className="text-left font-medium p-2 text-foreground">
                  {m.label}
                </th>
                {rows.map((r, i) => {
                  const isLeader = hasLeader && values[i] === max
                  return (
                    <td
                      key={r.data.network}
                      className={`text-right p-2 tabular-nums ${
                        isLeader
                          ? 'font-bold text-emerald-600 dark:text-emerald-400'
                          : 'text-foreground'
                      }`}
                    >
                      {values[i]}
                      {m.key === 'share' ? '%' : ''}
                      {isLeader && <span className="ml-1 text-[10px] font-semibold">(líder)</span>}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
