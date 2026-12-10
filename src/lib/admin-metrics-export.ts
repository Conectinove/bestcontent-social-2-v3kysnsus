import type { AdminDashboardMetrics } from '@/services/admin-dashboard-metrics'

/**
 * Exportações do dashboard admin (/app/admin) — geradas 100% no frontend
 * (o backend só devolve números; nada sai do browser):
 * - CSV: separador ";" + BOM UTF-8 + BRL com vírgula decimal (abre no Excel)
 * - HTML: arquivo autônomo com branding MidiaViva.ai, abre no navegador
 * - PDF: mesma HTML na janela de impressão (Ctrl+P → Salvar como PDF),
 *   mesmo padrão do Exportar PDF do analytics e da fatura.
 */

const MONTH_NAMES = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
]

export function formatBRL(value: number): string {
  return 'R$ ' + (Number(value) || 0).toFixed(2).replace('.', ',')
}

export function formatPct(value: number): string {
  return (Number(value) || 0).toFixed(1).replace('.', ',') + '%'
}

export function monthLabel(iso: string): string {
  const [, m, y] = iso.split('-')
  if (!m || !y) return iso
  return `${MONTH_NAMES[Number(m) - 1] || m}/${y.slice(2)}`
}

function csvEscape(value: unknown): string {
  const s = String(value ?? '')
  return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

function fmtDate(iso: string): string {
  if (!iso) return ''
  return iso.slice(0, 10).split('-').reverse().join('/')
}

function deltaPct(current: number, previous: number): string {
  if (!previous) return current > 0 ? 'novo' : '—'
  const pct = ((current - previous) / previous) * 100
  return (pct >= 0 ? '+' : '') + pct.toFixed(0) + '%'
}

export type ExportKind = 'csv' | 'html' | 'pdf'

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

export function metricsToCsv(m: AdminDashboardMetrics): string {
  const period = `${fmtDate(m.period.from)} a ${fmtDate(m.period.to)}`
  const rows: string[][] = [
    ['Métrica', 'Valor', 'Comparativo vs mês anterior'],
    ['Período', csvEscape(period), ''],
    ['Usuários (total)', String(m.users.total), deltaPct(m.users.thisMonth, m.users.prevMonth)],
    [
      'Novos usuários no período',
      String(m.users.newInPeriod),
      deltaPct(m.users.newInPeriod, m.users.prevPeriod),
    ],
    [
      'Receita do período',
      formatBRL(m.revenue.period),
      deltaPct(m.revenue.period, m.revenue.prevWindow),
    ],
    [
      'Receita deste mês',
      formatBRL(m.revenue.thisMonth),
      deltaPct(m.revenue.thisMonth, m.revenue.prevMonth),
    ],
    ['Receita total paga', formatBRL(m.revenue.total), ''],
    [
      'Ticket médio (período)',
      formatBRL(m.revenue.periodAvgTicket),
      deltaPct(m.revenue.periodAvgTicket, m.revenue.prevWindowAvgTicket),
    ],
    ['MRR (receita recorrente)', formatBRL(m.mrr.total), deltaPct(m.mrr.total, m.mrr.prevProxy)],
    ['Assinaturas ativas', String(m.subscriptions.active), ''],
    ['Churn de assinaturas', formatPct(m.subscriptions.churnRate), ''],
    ['Pagamentos pagos', String(m.payments.paid), ''],
    ['Pagamentos pendentes', String(m.payments.pending), ''],
    ['Pagamentos atrasados', String(m.payments.overdue), ''],
    ['Pagamentos falhos', String(m.payments.failed), ''],
    ['Taxa de falha', formatPct(m.payments.failureRate), ''],
    ['Receita mês anterior', formatBRL(m.revenue.prevMonth), ''],
  ]
  const lines = rows.map((r) => r.map(csvEscape).join(';'))
  // Série mensal logo abaixo
  lines.push('')
  const usersByMonth = new Map<string, number>()
  for (const p of m.monthlyUsers || []) usersByMonth.set(p.month, p.users || 0)
  lines.push(
    ['Mês', 'Receita confirmada', 'Pagamentos', 'Novos usuários', 'Retenção (%)'].join(';'),
  )
  for (const p of m.monthly || []) {
    const retention =
      typeof p.retention === 'number' && Number.isFinite(p.retention) ? formatPct(p.retention) : '—'
    lines.push(
      [
        monthLabel(p.month),
        formatBRL(p.revenue),
        String(p.count),
        String(usersByMonth.get(p.month) || 0),
        retention,
      ].join(';'),
    )
  }
  // Receita por produto/plano
  lines.push('')
  lines.push(['Receita por produto/plano', 'Valor', 'Pagamentos'].join(';'))
  for (const it of m.revenueByProduct || []) {
    lines.push([it.label, formatBRL(it.revenue), String(it.count)].join(';'))
  }
  // Motivos de cancelamento
  lines.push('')
  lines.push(['Motivo de cancelamento', 'Ocorrências'].join(';'))
  for (const r of m.cancelReasons || []) {
    lines.push([r.reason, String(r.count)].join(';'))
  }
  return '\ufeff' + lines.join('\n')
}

export function downloadFile(content: string, mime: string, fileName: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

function escHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function deltaCell(current: number, previous: number): string {
  const d = deltaPct(current, previous)
  if (d === '—' || d === 'novo') return `<td class="muted">${escHtml(d)}</td>`
  const up = d.startsWith('+')
  return `<td class="${up ? 'up' : 'down'}">${up ? '↑' : '↓'} ${escHtml(d.replace(/[+-]/, ''))}</td>`
}

function buildMetricsHtml(m: AdminDashboardMetrics, forPrint: boolean): string {
  const period = `${fmtDate(m.period.from)} a ${fmtDate(m.period.to)}`
  const series = m.monthly || []
  const maxRevenue = Math.max(1, ...series.map((p) => p.revenue || 0))
  const bars = series
    .map((p) => {
      const h = Math.max(2, Math.round(((p.revenue || 0) / maxRevenue) * 100))
      return `<div class="bar-col"><div class="bar" style="height:${h}px"></div><span class="bar-lbl">${
        p.revenue > 0 ? escHtml(formatBRL(p.revenue).replace('R$ ', '')) : ''
      }</span><span class="bar-m">${escHtml(monthLabel(p.month))}</span></div>`
    })
    .join('')

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8" />
<title>Métricas admin — MidiaViva.ai</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #111; margin: 32px; }
  h1 { font-size: 20px; margin: 0; }
  h2 { font-size: 14px; margin: 22px 0 8px; }
  .sub { color: #555; font-size: 12px; margin-bottom: 4px; }
  .brand { font-weight: 800; color: #4f46e5; }
  .cards { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 14px; }
  .card { border: 1px solid #ddd; border-radius: 8px; padding: 10px 14px; min-width: 150px; }
  .card .n { font-size: 19px; font-weight: 700; }
  .card .l { font-size: 10px; color: #666; text-transform: uppercase; letter-spacing: .04em; margin-bottom: 2px; }
  .card .d { font-size: 11px; font-weight: 600; margin-top: 2px; }
  .up { color: #059669; font-weight: 600; }
  .down { color: #dc2626; font-weight: 600; }
  .muted { color: #777; }
  .chart { display: flex; align-items: flex-end; gap: 4px; height: 150px; padding: 6px 0 2px; }
  .bar-col { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; flex: 1; height: 100%; }
  .bar { width: 100%; max-width: 26px; background: #4f46e5; border-radius: 3px 3px 0 0; }
  .bar-lbl { font-size: 8px; color: #555; margin-top: 2px; }
  .bar-m { font-size: 8px; color: #888; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { text-align: left; background: #f3f4f6; padding: 6px 8px; border: 1px solid #e5e7eb; font-size: 10px; text-transform: uppercase; letter-spacing: .03em; }
  td { padding: 5px 8px; border: 1px solid #e5e7eb; }
  @media print { body { margin: 12mm; } .chart { page-break-inside: avoid; } }
</style></head><body>
  <h1>Métricas do portal <span class="brand">MidiaViva.ai</span></h1>
  <p class="sub">Período: ${escHtml(period)} · gerado em ${new Date().toLocaleString('pt-BR')}</p>

  <div class="cards">
    <div class="card"><div class="l">Usuários (total)</div><div class="n">${m.users.total}</div><div class="d muted">${escHtml(deltaPct(m.users.thisMonth, m.users.prevMonth))} no mês</div></div>
    <div class="card"><div class="l">Novos usuários</div><div class="n">${m.users.newInPeriod}</div><div class="d ${m.users.newInPeriod >= m.users.prevPeriod ? 'up' : 'down'}">${escHtml(deltaPct(m.users.newInPeriod, m.users.prevPeriod))} vs anterior</div></div>
    <div class="card"><div class="l">Receita do período</div><div class="n">${escHtml(formatBRL(m.revenue.period))}</div><div class="d ${m.revenue.period >= m.revenue.prevWindow ? 'up' : 'down'}">${escHtml(deltaPct(m.revenue.period, m.revenue.prevWindow))} vs anterior</div></div>
    <div class="card"><div class="l">Receita deste mês</div><div class="n">${escHtml(formatBRL(m.revenue.thisMonth))}</div><div class="d ${m.revenue.thisMonth >= m.revenue.prevMonth ? 'up' : 'down'}">${escHtml(deltaPct(m.revenue.thisMonth, m.revenue.prevMonth))} vs mês ant.</div></div>
    <div class="card"><div class="l">Ticket médio</div><div class="n">${escHtml(formatBRL(m.revenue.periodAvgTicket))}</div><div class="d ${m.revenue.periodAvgTicket >= m.revenue.prevWindowAvgTicket ? 'up' : 'down'}">${escHtml(deltaPct(m.revenue.periodAvgTicket, m.revenue.prevWindowAvgTicket))} vs anterior</div></div>
    <div class="card"><div class="l">MRR</div><div class="n">${escHtml(formatBRL(m.mrr.total))}</div><div class="d ${m.mrr.total >= m.mrr.prevProxy ? 'up' : 'down'}">${escHtml(deltaPct(m.mrr.total, m.mrr.prevProxy))} vs mês ant.</div></div>
    <div class="card"><div class="l">Assinaturas ativas</div><div class="n">${m.subscriptions.active}</div><div class="d muted">churn ${escHtml(formatPct(m.subscriptions.churnRate))}</div></div>
    <div class="card"><div class="l">Taxa de falha</div><div class="n">${escHtml(formatPct(m.payments.failureRate))}</div><div class="d muted">${m.payments.failed + m.payments.overdue} falha(s)/atraso(s)</div></div>
  </div>

  <h2>Receita confirmada por mês (últimos 12 meses)</h2>
  <div class="chart">${bars}</div>

  <h2>Novos usuários por mês (últimos 12 meses)</h2>
  <table><thead><tr><th>Mês</th><th>Novos usuários</th></tr></thead><tbody>
    ${(m.monthlyUsers || [])
      .map((p) => `<tr><td>${escHtml(monthLabel(p.month))}</td><td>${p.users || 0}</td></tr>`)
      .join('')}
  </tbody></table>

  <h2>Receita por produto/plano</h2>
  <table><thead><tr><th>Produto</th><th>Receita</th><th>Pagamentos</th></tr></thead><tbody>
    ${(m.revenueByProduct || [])
      .map(
        (it) =>
          `<tr><td>${escHtml(it.label)}</td><td>${escHtml(formatBRL(it.revenue))}</td><td>${it.count}</td></tr>`,
      )
      .join('')}
  </tbody></table>

  <h2>Motivos de cancelamento</h2>
  <table><thead><tr><th>Motivo</th><th>Ocorrências</th></tr></thead><tbody>
    ${(m.cancelReasons || [])
      .map((r) => `<tr><td>${escHtml(r.reason)}</td><td>${r.count}</td></tr>`)
      .join('')}
  </tbody></table>

  <h2>Detalhe por mês</h2>
  <table><thead><tr><th>Mês</th><th>Receita</th><th>Pagamentos</th><th>Retenção</th></tr></thead><tbody>
    ${series
      .map((p) => {
        const retention =
          typeof p.retention === 'number' && Number.isFinite(p.retention)
            ? escHtml(formatPct(p.retention))
            : '—'
        return `<tr><td>${escHtml(monthLabel(p.month))}</td><td>${escHtml(
          formatBRL(p.revenue),
        )}</td><td>${p.count}</td><td>${retention}</td></tr>`
      })
      .join('')}
  </tbody></table>
  ${forPrint ? '<script>window.onload = function () { setTimeout(function () { window.print() }, 250) }</script>' : '<p class="sub" style="margin-top:18px">Gerado pelo dashboard admin do MidiaViva.ai — nenhum dado pessoal incluído.</p>'}
</body></html>`
}

export function metricsToHtml(m: AdminDashboardMetrics): string {
  return buildMetricsHtml(m, false)
}

/** Abre a janela de impressão (Ctrl+P → "Salvar como PDF"). */
export function printMetricsPdf(m: AdminDashboardMetrics): void {
  const html = buildMetricsHtml(m, true)
  const w = window.open('', '_blank', 'width=900,height=700')
  if (!w) {
    // Bloqueio de pop-up: cai para o download do HTML para não perder o clique.
    downloadFile(
      metricsToHtml(m),
      'text/html;charset=utf-8;',
      `metricas-admin-${new Date().toISOString().slice(0, 10)}.html`,
    )
    return
  }
  w.document.open()
  w.document.write(html)
  w.document.close()
}
