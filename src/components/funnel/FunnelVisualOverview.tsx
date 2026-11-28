import { useMemo } from 'react'
import {
  Magnet,
  MessageSquare,
  FileText,
  Handshake,
  Trophy,
  XCircle,
  ArrowDown,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { FUNNEL_STAGES, type FunnelDeal } from '@/services/funnel'

const STAGE_ICONS: Record<string, typeof Magnet> = {
  lead_captado: Magnet,
  contato_feito: MessageSquare,
  proposta_enviada: FileText,
  negociacao: Handshake,
  fechado_ganho: Trophy,
  fechado_perdido: XCircle,
}

const fmtBRL = (val: number) => `R$ ${val.toLocaleString('pt-BR')}`

interface FunnelVisualOverviewProps {
  /** Deals JÁ filtrados (busca/origem) — o visual acompanha os filtros. */
  deals: FunnelDeal[]
}

/**
 * Visão em funil do pipeline: uma barra por etapa com largura proporcional
 * ao volume de negócios, contagem, valor somado e taxa de conversão entre
 * etapas consecutivas. Apenas apresentação — não altera dados nem lógica.
 */
export function FunnelVisualOverview({ deals }: FunnelVisualOverviewProps) {
  const rows = useMemo(() => {
    const counts = FUNNEL_STAGES.map((stage) => {
      const stageDeals = deals.filter((d) => d.stage === stage.id)
      return {
        ...stage,
        count: stageDeals.length,
        value: stageDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0),
      }
    })
    const max = Math.max(1, ...counts.map((c) => c.count))
    return counts.map((c, i) => ({
      ...c,
      // % de conversão da etapa anterior para esta (etapas abertas + ganho)
      conversion:
        i > 0 && counts[i - 1].count > 0 && c.id !== 'fechado_perdido'
          ? Math.round((c.count / counts[i - 1].count) * 100)
          : null,
      widthPct: Math.max(14, Math.round((c.count / max) * 100)),
    }))
  }, [deals])

  if (deals.length === 0) return null

  return (
    <Card className="p-4 sm:p-5 rounded-2xl border-border/80 bg-card space-y-1">
      <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-border/60">
        <h3 className="text-sm font-black text-foreground flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-purple-600 to-pink-600 text-white flex items-center justify-center shrink-0">
            <Handshake className="w-4 h-4" />
          </span>
          Visão do Funil
        </h3>
        <p className="text-[10px] text-muted-foreground font-medium hidden sm:block">
          Largura = volume de negócios na etapa
        </p>
      </div>

      <div className="space-y-0">
        {rows.map((row) => {
          const Icon = STAGE_ICONS[row.id] ?? Magnet
          const lost = row.id === 'fechado_perdido'
          return (
            <div key={row.id}>
              {row.conversion !== null && (
                <div className="flex items-center gap-1.5 py-0.5 pl-1" aria-hidden="true">
                  <ArrowDown className="w-3 h-3 text-muted-foreground/70" />
                  <span
                    className={`text-[10px] font-black ${
                      row.conversion >= 50
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : row.conversion >= 25
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {row.conversion}% da etapa anterior
                  </span>
                </div>
              )}
              <div
                className="flex items-center gap-2 transition-[width] motion-reduce:transition-none"
                style={{ width: `${row.widthPct}%`, minWidth: '230px' }}
              >
                <div
                  className={`flex-1 flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
                    lost ? 'opacity-75' : ''
                  } ${row.badgeBg} ${row.border}`}
                  title={`${row.label}: ${row.count} negócio(s) · ${fmtBRL(row.value)}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-white"
                      style={{ backgroundColor: row.color }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-[11px] font-black leading-tight truncate ${row.textColor}`}
                      >
                        {row.label}
                      </p>
                      <p className="text-[10px] text-muted-foreground font-medium leading-tight">
                        {row.count} negócio{row.count === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-black font-mono shrink-0 ${row.textColor}`}
                    title={fmtBRL(row.value)}
                  >
                    {row.value >= 10000
                      ? `R$ ${(row.value / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
                      : fmtBRL(row.value)}
                  </span>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
