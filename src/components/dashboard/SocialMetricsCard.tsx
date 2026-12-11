/**
 * Bloco "Métricas das redes sociais" da Visão Geral (MidiaViva.ai).
 * Reaproveita o serviço content-metrics (coleção `posts`, sempre filtrado pelo
 * usuário logado) e os padrões de exportação da casa (Labs): CSV separador ";"
 * pt-BR com BOM (pronto pro Excel) e PDF via janela de impressão, sem
 * dependência nova. O detalhe completo fica em /app/metricas-conteudo.
 */
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3,
  Instagram,
  Facebook,
  Music2,
  FileDown,
  FileText,
  Loader2,
  ArrowRight,
  GitCompare,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/context/AuthContext'
import {
  getContentMetrics,
  type ContentMetrics as ContentMetricsData,
} from '@/services/content-metrics'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { NetworkCompareTable } from '@/components/dashboard/NetworkCompareTable'

const NETWORK_META: Record<string, { label: string; icon: typeof Instagram; tint: string }> = {
  instagram: { label: 'Instagram', icon: Instagram, tint: 'text-pink-500' },
  facebook: { label: 'Facebook', icon: Facebook, tint: 'text-blue-500' },
  tiktok: { label: 'TikTok (manual)', icon: Music2, tint: 'text-foreground' },
  linkedin: { label: 'LinkedIn', icon: BarChart3, tint: 'text-sky-600' },
  x: { label: 'X / Twitter', icon: BarChart3, tint: 'text-foreground' },
}

function networkMeta(key: string) {
  return (
    NETWORK_META[key] || {
      label: key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Outras',
      icon: BarChart3,
      tint: 'text-muted-foreground',
    }
  )
}

export function SocialMetricsCard() {
  const { user } = useAuth()
  const [metrics, setMetrics] = useState<ContentMetricsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [comparing, setComparing] = useState(false)
  const [compareNets, setCompareNets] = useState<string[]>([])

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      const data = await getContentMetrics(200)
      setMetrics(data)
    } finally {
      setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    load()
  }, [load])

  const byNetwork = (metrics?.byNetwork || []).filter((n) => n.total > 0)
  const totals = metrics?.totals || { total: 0, published: 0, scheduled: 0, draft: 0 }

  // ===== Exportação CSV (padrão do Studio/Labs: separador ; pt-BR, BOM) =====
  const exportCsv = useCallback(() => {
    const esc = (v: string | number): string => {
      const s = String(v ?? '')
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const lines: string[] = []
    lines.push('Métricas das redes sociais (MidiaViva.ai)')
    lines.push(`Gerado em;${new Date().toLocaleString('pt-BR')}`)
    lines.push('')
    lines.push('Rede;Posts criados;Publicados;Agendados')
    for (const n of byNetwork) {
      const meta = networkMeta(n.network)
      lines.push([esc(meta.label), n.total, n.published, n.scheduled].join(';'))
    }
    lines.push([esc('Total'), totals.total, totals.published, totals.scheduled].join(';'))
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `metricas-redes-visao-geral-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast({ title: 'CSV exportado', description: 'Arquivo pronto para o Excel (separador ;).' })
  }, [byNetwork, totals])

  // ===== Exportação PDF via janela de impressão (padrão dos Labs) ===========
  const exportPdf = useCallback(() => {
    const win = window.open('', '_blank', 'width=800,height=600')
    if (!win) {
      toast({
        title: 'Não foi possível abrir a janela de impressão',
        description: 'Libere pop-ups para gerar o PDF.',
        variant: 'destructive',
      })
      return
    }
    const escHtml = (v: string): string =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const rows = byNetwork
      .map((n) => {
        const meta = networkMeta(n.network)
        return `<tr><td>${escHtml(meta.label)}</td><td>${n.total}</td><td>${n.published}</td><td>${n.scheduled}</td></tr>`
      })
      .join('')
    const totalRow = `<tr><td><strong>Total</strong></td><td>${totals.total}</td><td>${totals.published}</td><td>${totals.scheduled}</td></tr>`
    win.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<title>Métricas das redes sociais — MidiaViva.ai</title><style>
body{font-family:Georgia,serif;padding:32px;color:#111}
h1{font-size:20px;margin:0 0 2px}h2{font-size:14px;margin:20px 0 6px}
p.meta{font-size:11px;color:#555;margin:0 0 14px}
table{width:100%;border-collapse:collapse;font-size:12px}
th,td{border:1px solid #ccc;padding:5px 8px;text-align:left}
th{background:#f2f2f2;text-transform:uppercase;font-size:10px;letter-spacing:.05em}
td:first-child{font-weight:bold}
@media print{body{padding:0}}
</style></head><body>
<h1>Métricas das redes sociais — MidiaViva.ai</h1>
<p class="meta">Gerado em ${new Date().toLocaleString('pt-BR')} · Visão Geral · dados do seu conteúdo</p>
<h2>Resumo geral</h2>
<table><tbody>
<tr><td>Posts criados</td><td>${totals.total}</td></tr>
<tr><td>Publicados</td><td>${totals.published}</td></tr>
<tr><td>Agendados</td><td>${totals.scheduled}</td></tr>
<tr><td>Em rascunho/revisão</td><td>${totals.draft}</td></tr>
</tbody></table>
<h2>Por rede</h2>
<table><thead><tr><th>Rede</th><th>Posts criados</th><th>Publicados</th><th>Agendados</th></tr></thead>
<tbody>${rows}${totalRow}</tbody></table>
<script>window.onload=function(){setTimeout(function(){window.print()},150)}</script>
</body></html>`)
    win.document.close()
  }, [byNetwork, totals])

  return (
    <Card className="hi-card rounded-2xl overflow-hidden">
      <CardHeader className="pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60">
        <CardTitle className="text-base flex items-center gap-2 text-foreground">
          <BarChart3 className="w-4 h-4 text-primary" /> Métricas das redes sociais
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            MidiaViva.ai
          </span>
        </CardTitle>
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportCsv}
            disabled={loading}
            aria-label="Exportar métricas das redes sociais em CSV"
            className="rounded-xl text-xs font-bold gap-1.5"
          >
            <FileDown className="w-3.5 h-3.5" /> CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportPdf}
            disabled={loading}
            aria-label="Exportar métricas das redes sociais em PDF"
            className="rounded-xl text-xs font-bold gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" /> PDF
          </Button>
          <Link
            to="/app/metricas-conteudo"
            className="text-xs font-semibold text-primary hover:text-primary/80 inline-flex items-center gap-1 whitespace-nowrap"
          >
            Ver detalhe <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="pt-3 space-y-2">
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-2/3 rounded-xl" />
          </div>
        ) : byNetwork.length === 0 ? (
          <p className="text-sm text-muted-foreground py-2">
            Nenhum post ainda — crie um conteúdo para ver as métricas por rede aqui.
          </p>
        ) : (
          byNetwork.map((n) => {
            const meta = networkMeta(n.network)
            const Icon = meta.icon
            return (
              <div
                key={n.network}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border/60 bg-muted/30"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={cn('w-4 h-4 shrink-0', meta.tint)} />
                  <span className="text-sm font-medium truncate">{meta.label}</span>
                </div>
                <div className="flex items-center gap-3 sm:gap-4 text-xs text-muted-foreground shrink-0">
                  <span>
                    <strong className="text-foreground">{n.total}</strong> posts
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    {n.published} publicados
                  </span>
                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                    {n.scheduled} agendados
                  </span>
                </div>
              </div>
            )
          })
        )}

        {!loading && byNetwork.length >= 2 && (
          <div className="space-y-2 pt-2 border-t border-border/60">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-pressed={comparing}
                onClick={() => setComparing((v) => !v)}
                className="rounded-xl text-xs font-bold gap-1.5"
              >
                <GitCompare className="w-3.5 h-3.5" />
                {comparing ? 'Fechar comparação' : 'Comparar redes'}
              </Button>
            </div>
            {comparing && (
              <div className="space-y-2">
                <p id="compare-networks-hint" className="text-[11px] text-muted-foreground">
                  Selecione 2 ou mais redes para comparar lado a lado.
                </p>
                <div
                  role="group"
                  aria-describedby="compare-networks-hint"
                  aria-label="Redes para comparar"
                  className="flex flex-wrap gap-1.5"
                >
                  {byNetwork.map((n) => {
                    const selected = compareNets.includes(n.network)
                    return (
                      <button
                        key={n.network}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setCompareNets((prev) =>
                            prev.includes(n.network)
                              ? prev.filter((k) => k !== n.network)
                              : [...prev, n.network],
                          )
                        }
                        className={cn(
                          'rounded-full border px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          selected
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'border-border/70 text-foreground',
                        )}
                      >
                        {networkMeta(n.network).label}
                      </button>
                    )
                  })}
                </div>
                {compareNets.length >= 2 ? (
                  <NetworkCompareTable
                    rows={byNetwork
                      .filter((n) => compareNets.includes(n.network))
                      .map((n) => ({ label: networkMeta(n.network).label, data: n }))}
                  />
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Escolha pelo menos duas redes para ver a comparação.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {!loading && byNetwork.length > 0 && (
          <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
            <span>
              Total: <strong className="text-foreground">{totals.total}</strong> posts ·{' '}
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                {totals.published} publicados
              </span>{' '}
              ·{' '}
              <span className="text-amber-600 dark:text-amber-400 font-medium">
                {totals.scheduled} agendados
              </span>
            </span>
            <Loader2
              className={cn(
                'w-3 h-3 text-muted-foreground/50',
                loading ? 'animate-spin' : 'hidden',
              )}
            />
          </div>
        )}
      </CardContent>
    </Card>
  )
}
