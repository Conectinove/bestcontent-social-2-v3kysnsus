import { useMemo } from 'react'
import {
  Magnet,
  MessageSquare,
  FileText,
  Handshake,
  Trophy,
  XCircle,
  ArrowDown,
  TrendingUp,
  TrendingDown,
  Crown,
  Minus,
  Target,
  Pencil,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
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

const fmtBRLCompact = (val: number) =>
  val >= 10000
    ? `R$ ${(val / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
    : fmtBRL(val)

/** Atribui o negócio a um mês calendário (AAAA-MM) usando created, fallback updated. */
const dealMonth = (d: FunnelDeal) => (d.created || d.updated || '').slice(0, 7)

type Trend = 'up' | 'down' | 'flat'

interface FunnelVisualOverviewProps {
  /** Deals JÁ filtrados (busca/origem/período) — o visual acompanha os filtros. */
  deals: FunnelDeal[]
  /** Meta mensal de receita em R$ (0 = sem meta). */
  monthlyGoal?: number
  /** Abre o dialog de edição da meta mensal. */
  onEditGoal?: () => void
}

/**
 * Visão em funil do pipeline: uma barra por etapa com largura proporcional
 * ao volume de negócios, contagem, valor somado, gráfico de valor, taxa de
 * conversão entre etapas consecutivas, destaque da etapa LÍDER em valor e
 * variação do valor da etapa vs. os 30 dias anteriores. Apenas apresentação
 * — não altera dados nem lógica.
 */
export function FunnelVisualOverview({
  deals,
  monthlyGoal = 0,
  onEditGoal,
}: FunnelVisualOverviewProps) {
  // Progresso da meta mensal: receita ganha (fechado_ganho) no mês corrente.
  const goal = useMemo(() => {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1)
    const wonThisMonth = deals
      .filter((d) => d.stage === 'fechado_ganho')
      .reduce((sum, d) => {
        const t = new Date(d.created || d.updated || '')
        const inMonth = !Number.isNaN(t.getTime()) && t >= monthStart && t < monthEnd
        return sum + (inMonth ? Number(d.value) || 0 : 0)
      }, 0)
    const pct = monthlyGoal > 0 ? Math.min(100, Math.round((wonThisMonth / monthlyGoal) * 100)) : 0
    return { wonThisMonth, pct, hasGoal: monthlyGoal > 0 }
  }, [deals, monthlyGoal])
  const rows = useMemo(() => {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1)
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)

    const counts = FUNNEL_STAGES.map((stage) => {
      const stageDeals = deals.filter((d) => d.stage === stage.id)
      const currentMonthValue = stageDeals.reduce((sum, d) => {
        const t = new Date(d.created || d.updated || '')
        const inMonth = !Number.isNaN(t.getTime()) && t >= monthStart && t < monthEnd ? d.value : 0
        return sum + (Number(inMonth) || 0)
      }, 0)
      const prevMonthValue = stageDeals.reduce((sum, d) => {
        const t = new Date(d.created || d.updated || '')
        const inPrev = !Number.isNaN(t.getTime()) && t >= prevStart && t < monthStart ? d.value : 0
        return sum + (Number(inPrev) || 0)
      }, 0)
      return {
        ...stage,
        count: stageDeals.length,
        value: stageDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0),
        currentMonthValue,
        prevMonthValue,
        hasDatedDeals: stageDeals.some(
          (d) => !Number.isNaN(new Date(d.created || d.updated || '').getTime()),
        ),
      }
    })

    const max = Math.max(1, ...counts.map((c) => c.count))
    const maxValue = Math.max(1, ...counts.map((c) => c.value))

    // Etapa LÍDER em valor (exclui perdas; empate resolve pelo índice, ganho tem prioridade visual)
    const leaderCandidate = counts.find(
      (c) =>
        c.value ===
        Math.max(
          ...counts.filter((s) => s.id !== 'fechado_perdido' && s.value > 0).map((s) => s.value),
          0,
        ),
    )

    return counts.map((c, i) => ({
      ...c,
      // % de conversão da etapa anterior para esta (etapas abertas + ganho)
      conversion:
        i > 0 && counts[i - 1].count > 0 && c.id !== 'fechado_perdido'
          ? Math.round((c.count / counts[i - 1].count) * 100)
          : null,
      widthPct: Math.max(14, Math.round((c.count / max) * 100)),
      valueWidthPct: Math.max(6, Math.round((c.value / maxValue) * 100)),
      isLeader: leaderCandidate != null && c.id === leaderCandidate.id && c.value > 0,
      trend: ((): Trend => {
        if (!c.hasDatedDeals) return 'flat'
        if (c.currentMonthValue > c.prevMonthValue) return 'up'
        if (c.currentMonthValue < c.prevMonthValue) return 'down'
        return 'flat'
      })(),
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

      {/* Meta mensal: progresso do mês atual (atingido vs. meta) */}
      {goal.hasGoal ? (
        <div
          className="mb-2 p-3 rounded-xl bg-purple-500/5 border border-purple-500/20 space-y-1.5"
          data-testid="funnel-monthly-goal-progress"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-black text-foreground flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              Meta do mês: {goal.pct}% atingido
            </span>
            {onEditGoal && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onEditGoal}
                className="h-7 px-2 text-[10px] gap-1 rounded-lg text-muted-foreground hover:text-foreground"
                aria-label="Editar meta mensal"
              >
                <Pencil className="w-3 h-3" /> Editar meta
              </Button>
            )}
          </div>
          <Progress
            value={goal.pct}
            className="h-2.5"
            aria-label={`${goal.pct}% da meta atingido`}
          />
          <p className="text-[10px] text-muted-foreground">
            {fmtBRL(goal.wonThisMonth)} ganhos neste mês de {fmtBRL(monthlyGoal)} de meta
          </p>
        </div>
      ) : null}

      <TooltipProvider delayDuration={150}>
        <div className="space-y-0">
          {rows.map((row) => {
            const Icon = STAGE_ICONS[row.id] ?? Magnet
            const lost = row.id === 'fechado_perdido'
            const trendText =
              row.trend === 'up'
                ? `vs. mês anterior: +${fmtBRLCompact(row.currentMonthValue - row.prevMonthValue)}`
                : row.trend === 'down'
                  ? `vs. mês anterior: -${fmtBRLCompact(row.prevMonthValue - row.currentMonthValue)}`
                  : 'vs. mês anterior: estável'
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
                    } ${row.badgeBg} ${row.border} ${row.isLeader ? 'ring-2 ring-amber-400/60 shadow-sm' : ''}`}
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
                          className={`text-[11px] font-black leading-tight truncate flex items-center gap-1 ${row.textColor}`}
                        >
                          {row.label}
                          {row.isLeader && (
                            <span
                              className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 px-1.5 py-px text-[9px] font-black uppercase tracking-wide text-amber-700 dark:text-amber-300 shrink-0"
                              title="Etapa com maior valor no funil"
                            >
                              <Crown className="w-2.5 h-2.5" /> Líder
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-muted-foreground font-medium leading-tight">
                          {row.count} negócio{row.count === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {/* Gráfico de valor da etapa */}
                      <div className="hidden md:block w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all motion-reduce:transition-none"
                          style={{ width: `${row.valueWidthPct}%`, backgroundColor: row.color }}
                        />
                      </div>
                      {/* Variação vs. mês anterior */}
                      {row.trend !== 'flat' ? (
                        <span
                          className={`hidden sm:inline-flex items-center gap-0.5 text-[10px] font-black ${
                            row.trend === 'up'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {row.trend === 'up' ? (
                            <TrendingUp className="w-3 h-3" />
                          ) : (
                            <TrendingDown className="w-3 h-3" />
                          )}
                          {row.trend === 'up' ? '+' : '−'}
                          {fmtBRLCompact(
                            row.trend === 'up'
                              ? row.currentMonthValue - row.prevMonthValue
                              : row.prevMonthValue - row.currentMonthValue,
                          )}
                        </span>
                      ) : (
                        <Minus className="hidden sm:inline w-3 h-3 text-muted-foreground/50" />
                      )}
                      <span
                        className={`text-[11px] font-black font-mono shrink-0 ${row.textColor}`}
                      >
                        {fmtBRLCompact(row.value)}
                      </span>
                      {/* Tooltip rico ao interagir */}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            className="w-5 h-5 rounded-md border border-border/70 bg-background/60 hover:bg-accent flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            aria-label={`Detalhes da etapa ${row.label}`}
                          >
                            <span className="text-[10px] font-black text-muted-foreground">?</span>
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="left" className="text-xs space-y-1">
                          <p className="font-black text-foreground">{row.label}</p>
                          <p>
                            {row.count} negócio{row.count === 1 ? '' : 's'} · valor somado{' '}
                            {fmtBRL(row.value)}
                          </p>
                          {row.conversion !== null && <p>{row.conversion}% da etapa anterior</p>}
                          {row.hasDatedDeals && (
                            <p>
                              Mês atual {fmtBRL(row.currentMonthValue)} · mês anterior{' '}
                              {fmtBRL(row.prevMonthValue)}
                            </p>
                          )}
                          <p className="text-[10px] text-muted-foreground">{row.description}</p>
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </TooltipProvider>
    </Card>
  )
}
