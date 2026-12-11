/**
 * Gráficos do painel "Meu Conteúdo": evolução temporal (linhas) e comparação
 * por rede (barras). Segue o padrão de FollowerChart (ChartContainer +
 * recharts). Período selecionável (7/30/90 dias ou tudo): os gráficos
 * recalculam conforme a janela (baldes diários para janelas curtas, mensais
 * para "tudo"), controlado pela página ContentMetricsPage.
 */
import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import { BarChart3 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart'
import {
  CONTENT_METRICS_PERIODS,
  type ContentMetricsPeriod,
  type EvolutionPoint,
  type NetworkBreakdownItem,
} from '@/services/content-metrics'

const NETWORK_LABELS: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  x: 'X / Twitter',
}

const evolutionConfig = {
  posts: { label: 'Criados', color: 'hsl(var(--primary))' },
  published: { label: 'Publicados', color: 'hsl(142 71% 45%)' },
}

const networkConfig = {
  total: { label: 'Total', color: 'hsl(var(--primary))' },
  published: { label: 'Publicados', color: 'hsl(142 71% 45%)' },
  scheduled: { label: 'Agendados', color: 'hsl(38 92% 50%)' },
}

interface ContentMetricsChartsProps {
  evolution: EvolutionPoint[]
  byNetwork: NetworkBreakdownItem[]
  loading?: boolean
  period: ContentMetricsPeriod
  onPeriodChange: (p: ContentMetricsPeriod) => void
}

export function ContentMetricsCharts({
  evolution,
  byNetwork,
  loading,
  period,
  onPeriodChange,
}: ContentMetricsChartsProps) {
  const evolutionData = useMemo(
    () =>
      evolution.map((p) => ({
        label: p.label,
        posts: p.posts,
        published: p.published,
      })),
    [evolution],
  )
  const networkData = useMemo(
    () =>
      byNetwork
        .filter((n) => n.total > 0)
        .map((n) => ({
          network: NETWORK_LABELS[n.network] || n.network,
          total: n.total,
          published: n.published,
          scheduled: n.scheduled,
        })),
    [byNetwork],
  )
  const hasEvolution = evolutionData.some((p) => p.posts + p.published > 0)

  const periodSelector = (
    <div className="flex items-center gap-2">
      <label htmlFor="metrics-period" className="text-[11px] font-semibold text-muted-foreground">
        Período
      </label>
      <Select
        value={String(period)}
        onValueChange={(v) => {
          const parsed = v === 'tudo' ? 'tudo' : Number(v)
          if (parsed === 7 || parsed === 30 || parsed === 90 || parsed === 'tudo') {
            onPeriodChange(parsed)
          }
        }}
      >
        <SelectTrigger id="metrics-period" className="h-8 w-[150px] text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CONTENT_METRICS_PERIODS.map((p) => (
            <SelectItem key={String(p.value)} value={String(p.value)}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )

  const periodHint =
    period === 'tudo'
      ? 'Posts criados e publicados por mês (últimos 12 meses).'
      : `Posts criados e publicados por dia (últimos ${period} dias).`

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-foreground">Gráficos de métricas</h3>
        {periodSelector}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" /> Evolução temporal
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="h-64 rounded-xl bg-muted/40 animate-pulse" />
            ) : hasEvolution ? (
              <ChartContainer config={evolutionConfig} className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={evolutionData}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tickMargin={8} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Line
                      type="monotone"
                      dataKey="posts"
                      stroke="var(--color-posts)"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="published"
                      stroke="var(--color-published)"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </ChartContainer>
            ) : (
              <p className="text-sm text-muted-foreground py-16 text-center">
                Sem posts no período selecionado para plotar.
              </p>
            )}
            <p className="text-[11px] text-muted-foreground mt-2">{periodHint}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" /> Comparação por rede
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="h-64 rounded-xl bg-muted/40 animate-pulse" />
            ) : networkData.length > 0 ? (
              <ChartContainer config={networkConfig} className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={networkData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="network" tickLine={false} axisLine={false} tickMargin={8} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tickMargin={8} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Bar dataKey="total" fill="var(--color-total)" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="published" fill="var(--color-published)" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="scheduled" fill="var(--color-scheduled)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartContainer>
            ) : (
              <p className="text-sm text-muted-foreground py-16 text-center">
                Nenhum post por rede no período selecionado.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
