import pb from '@/lib/pocketbase/client'
import { refundPaymentAdmin } from '@/services/payments'
import {
  PAYMENT_STATUS_LABELS,
  type AdminBillingSummary,
  type PaymentItem,
  type PaymentStatus,
} from '@/services/payments'
import type { AdminPaymentAnalytics } from '@/services/payments-plan'

/**
 * Fatura de pagamento (padrão da casa para documentos: janela de impressão
 * com HTML formatado para salvar como PDF, igual ao certificado/relatórios).
 * Se a Asaas devolveu invoiceUrl no payload (campo asaas_invoice_url do
 * registro payments), prefere abrir o link direto em nova aba.
 */

function escHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function formatBRL(value: number): string {
  return (Number(value) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatDate(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatDateTime(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/** Fluxo do botão "Fatura": link da Asaas quando existir, senão PDF de impressão. */
export function openPaymentInvoice(payment: PaymentItem): void {
  const url = (payment.asaasInvoiceUrl || '').trim()
  if (url) {
    window.open(url, '_blank', 'noopener,noreferrer')
    return
  }
  printPaymentInvoice(payment)
}

/** Gera a fatura em HTML e abre a janela de impressão (salvar como PDF). */
export function printPaymentInvoice(payment: PaymentItem): void {
  const status = payment.status as PaymentStatus
  const statusLabel = PAYMENT_STATUS_LABELS[status] || payment.status
  const planLabel =
    payment.itemTitle ||
    (payment.type === 'credits'
      ? `${payment.creditsAmount || 0} créditos`
      : payment.itemId || 'Plano')

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8" />
<title>Fatura ${escHtml(payment.id)} — MidiaViva.ai</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #111; margin: 40px; max-width: 720px; }
  .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
  .logo { width: 38px; height: 38px; border-radius: 10px; background: #4f46e5; color: #fff; font-weight: 800; font-size: 18px; display: flex; align-items: center; justify-content: center; }
  .brand-name { font-size: 19px; font-weight: 800; letter-spacing: -0.02em; }
  .brand-url { color: #666; font-size: 11px; }
  h1 { font-size: 17px; margin: 26px 0 2px; }
  .sub { color: #555; font-size: 12px; margin-bottom: 20px; }
  .total { border: 1px solid #e5e7eb; border-radius: 10px; padding: 14px 18px; margin: 18px 0; display: flex; justify-content: space-between; align-items: center; background: #f9fafb; }
  .total .n { font-size: 24px; font-weight: 800; }
  .total .l { font-size: 10px; color: #666; text-transform: uppercase; letter-spacing: .05em; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 6px; }
  th { text-align: left; background: #f3f4f6; padding: 6px 9px; border: 1px solid #e5e7eb; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; }
  td { padding: 6px 9px; border: 1px solid #e5e7eb; }
  .footer { margin-top: 30px; color: #888; font-size: 10px; border-top: 1px solid #eee; padding-top: 10px; }
  @media print { body { margin: 12mm; } }
</style></head><body>
  <div class="brand">
    <div class="logo">M</div>
    <div>
      <div class="brand-name">MidiaViva.ai</div>
      <div class="brand-url">midiaviva.goskip.app · fatura de assinatura/créditos</div>
    </div>
  </div>

  <h1>Fatura ${escHtml(payment.asaasPaymentId ? 'Asaas ' + payment.asaasPaymentId : payment.id)}</h1>
  <div class="sub">Emitida em ${formatDateTime(new Date().toISOString())}</div>

  <div class="total">
    <div>
      <div class="l">Valor total</div>
      <div class="n">${formatBRL(payment.amount)}</div>
    </div>
    <div style="text-align:right">
      <div class="l">Status</div>
      <div style="font-weight:800;font-size:13px;">${escHtml(statusLabel)}</div>
    </div>
  </div>

  <table>
    <tr><th style="width:32%">Campo</th><th>Valor</th></tr>
    <tr><td><b>Item</b></td><td>${escHtml(planLabel)}</td></tr>
    <tr><td><b>Tipo</b></td><td>${payment.type === 'credits' ? 'Compra de créditos' : 'Assinatura de plano'}</td></tr>
    <tr><td><b>Forma de pagamento</b></td><td>${escHtml(payment.billingType || '—')}</td></tr>
    <tr><td><b>Data do pagamento</b></td><td>${formatDate(payment.paidAt)}</td></tr>
    <tr><td><b>Data da cobrança</b></td><td>${formatDate(payment.created)}</td></tr>
    <tr><td><b>Cliente</b></td><td>${escHtml(payment.user?.name || '—')}${payment.user?.email ? ' · ' + escHtml(payment.user.email) : ''}</td></tr>
    <tr><td><b>Identificador interno</b></td><td>${escHtml(payment.id)}</td></tr>
    ${payment.creditsAmount ? `<tr><td><b>Créditos</b></td><td>${payment.creditsAmount}</td></tr>` : ''}
  </table>

  <div class="footer">
    MidiaViva.ai — documento gerado automaticamente pelo portal. Pagamentos processados via Asaas.
    Em caso de dúvidas, entre em contato com o suporte.
  </div>

  <script>window.onload = function () { setTimeout(function () { window.print() }, 250) }</script>
</body></html>`

  const w = window.open('', '_blank', 'width=880,height=720')
  if (!w) {
    alert('Não foi possível abrir a janela de impressão. Libere pop-ups e tente novamente.')
    return
  }
  w.document.open()
  w.document.write(html)
  w.document.close()
}

/** Reembolso (somente admin — o backend valida role server-side). */
export async function refundPaymentAsAdmin(paymentId: string): Promise<void> {
  await refundPaymentAdmin(paymentId)
}

const MONTH_SHORT = [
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

function monthPtBr(iso: string): string {
  const [y, m] = String(iso || '').split('-')
  const idx = Number(m) - 1
  if (!y || !m || isNaN(idx) || !MONTH_SHORT[idx]) return iso || '—'
  return `${MONTH_SHORT[idx]}/${y.slice(2)}`
}

/**
 * Relatório de analytics de pagamentos (SOMENTE admin) em HTML de impressão —
 * mesmo padrão da fatura: janela nova com branding MidiaViva.ai e
 * window.print() para salvar como PDF.
 */
export function printAdminAnalyticsPdf(
  analytics: AdminPaymentAnalytics,
  summary: AdminBillingSummary | null,
  filterLabel = 'Todos',
  periodLabel?: string,
): void {
  const byStatus = analytics.byStatus || {}
  const confirmed = (byStatus.confirmed || 0) + (byStatus.paid || 0)
  const failed = (byStatus.failed || 0) + (byStatus.overdue || 0)
  const approvalRate =
    confirmed + failed > 0
      ? ((confirmed / (confirmed + failed)) * 100).toFixed(1).replace('.', ',') + '%'
      : '—'
  const monthTotal = (analytics.monthlyRevenue || []).reduce((acc, m) => acc + m.revenue, 0)
  const maxRevenue = Math.max(1, ...(analytics.monthlyRevenue || []).map((m) => m.revenue))
  const mrr = analytics.mrr
  const churn = analytics.churn

  const bars = (analytics.monthlyRevenue || [])
    .map((m) => {
      const h = Math.max(2, Math.round((m.revenue / maxRevenue) * 100))
      return `<div class="bar"><span class="bar-val">${m.revenue > 0 ? formatBRL(m.revenue).replace('R$ ', '') : ''}</span><div class="bar-fill${m.revenue > 0 ? '' : ' empty'}" style="height:${h}px"></div><span class="bar-month">${escHtml(monthPtBr(m.month))}</span></div>`
    })
    .join('')

  const statusRows = Object.entries(byStatus)
    .filter(([, count]) => count > 0)
    .map(
      ([st, count]) =>
        `<tr><td><b>${escHtml(PAYMENT_STATUS_LABELS[st as PaymentStatus] || st)}</b></td><td>${count}</td></tr>`,
    )
    .join('')

  const recent = (summary?.payments || [])
    .slice(0, 15)
    .map(
      (p) =>
        `<tr><td>${formatDate(p.paidAt || p.created)}</td><td>${escHtml(
          p.itemTitle || (p.type === 'credits' ? 'Créditos' : p.itemId || 'Plano'),
        )}</td><td>${escHtml(p.user?.name || '—')}</td><td>${formatBRL(p.amount)}</td><td>${escHtml(
          PAYMENT_STATUS_LABELS[p.status] || p.status,
        )}</td></tr>`,
    )
    .join('')

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8" />
<title>Analytics de pagamentos — MidiaViva.ai</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #111; margin: 40px; max-width: 780px; }
  .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
  .logo { width: 38px; height: 38px; border-radius: 10px; background: #4f46e5; color: #fff; font-weight: 800; font-size: 18px; display: flex; align-items: center; justify-content: center; }
  .brand-name { font-size: 19px; font-weight: 800; letter-spacing: -0.02em; }
  .brand-url { color: #666; font-size: 11px; }
  h1 { font-size: 17px; margin: 26px 0 2px; }
  .sub { color: #555; font-size: 12px; margin-bottom: 20px; }
  .grid { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0; }
  .kpi { border: 1px solid #e5e7eb; border-radius: 10px; padding: 10px 14px; flex: 1 1 160px; background: #f9fafb; }
  .kpi .l { font-size: 9px; color: #666; text-transform: uppercase; letter-spacing: .05em; }
  .kpi .n { font-size: 19px; font-weight: 800; margin-top: 2px; }
  .kpi .h { font-size: 10px; color: #777; margin-top: 2px; }
  .sec { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: .04em; color: #444; margin: 22px 0 8px; }
  .bars { display: flex; align-items: flex-end; gap: 6px; height: 110px; margin: 8px 0 4px; }
  .bar { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; gap: 3px; }
  .bar-fill { width: 100%; background: #4f46e5; border-radius: 4px 4px 0 0; }
  .bar-fill.empty { background: #e5e7eb; }
  .bar-val { font-size: 8px; color: #555; font-weight: 700; white-space: nowrap; }
  .bar-month { font-size: 9px; color: #666; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 6px; }
  th { text-align: left; background: #f3f4f6; padding: 6px 9px; border: 1px solid #e5e7eb; font-size: 9px; text-transform: uppercase; letter-spacing: .04em; }
  td { padding: 6px 9px; border: 1px solid #e5e7eb; }
  .footer { margin-top: 30px; color: #888; font-size: 10px; border-top: 1px solid #eee; padding-top: 10px; }
  @media print { body { margin: 12mm; } }
</style></head><body>
  <div class="brand">
    <div class="logo">M</div>
    <div>
      <div class="brand-name">MidiaViva.ai</div>
      <div class="brand-url">midiaviva.goskip.app · relatório de analytics de pagamentos (admin)</div>
    </div>
  </div>

  <h1>Analytics de pagamentos</h1>
  <div class="sub">${periodLabel ? `Período: ${escHtml(periodLabel)} · ` : ''}Últimos ${escHtml(String(analytics.months || 12))} meses · filtro de status: ${escHtml(filterLabel)} · gerado em ${formatDateTime(new Date().toISOString())}</div>

  <div class="grid">
    <div class="kpi"><div class="l">Receita do período</div><div class="n">${formatBRL(monthTotal)}</div><div class="h">${formatBRL(analytics.current?.revenue || 0)} neste mês</div></div>
    <div class="kpi"><div class="l">Taxa de aprovação</div><div class="n">${approvalRate}</div><div class="h">${confirmed} confirmado(s) · ${failed} falho(s)</div></div>
    <div class="kpi"><div class="l">Ticket médio</div><div class="n">${formatBRL(analytics.current?.avgTicket || 0)}</div><div class="h">anterior: ${formatBRL(analytics.previous?.avgTicket || 0)}</div></div>
    <div class="kpi"><div class="l">MRR</div><div class="n">${formatBRL(mrr?.total || 0)}</div><div class="h">${mrr?.activeSubscriptions || 0} assinatura(s) ativa(s)</div></div>
    <div class="kpi"><div class="l">Churn</div><div class="n">${churn ? churn.churnRate.toFixed(1).replace('.', ',') + '%' : '—'}</div><div class="h">${churn?.cancelledSubscriptions || 0} cancelada(s) · ${churn?.activeSubscriptions || 0} ativa(s)</div></div>
    <div class="kpi"><div class="l">LTV</div><div class="n">${analytics.ltv ? formatBRL(analytics.ltv.value) : '—'}</div><div class="h">${formatBRL(analytics.ltv?.totalRevenue || 0)} recebido(s) · ${analytics.ltv?.payingCustomers || 0} cliente(s) pagante(s)</div></div>
  </div>

  <div class="sec">Evolução mês a mês (receita confirmada)</div>
  ${(analytics.monthlyRevenue || []).length === 0 ? '<p style="font-size:11px;color:#777;">Sem pagamentos nos últimos meses.</p>' : `<div class="bars">${bars}</div>`}

  ${statusRows ? `<div class="sec">Pagamentos por status</div><table><tr><th>Status</th><th>Qtde</th></tr>${statusRows}</table>` : ''}

  ${
    recent
      ? `<div class="sec">Últimos pagamentos</div><table><tr><th>Data</th><th>Item</th><th>Cliente</th><th>Valor</th><th>Status</th></tr>${recent}</table>`
      : ''
  }

  <div class="footer">
    MidiaViva.ai — documento gerado automaticamente pelo painel admin. Pagamentos processados via Asaas.
  </div>

  <script>window.onload = function () { setTimeout(function () { window.print() }, 250) }</script>
</body></html>`

  const w = window.open('', '_blank', 'width=900,height=760')
  if (!w) {
    alert('Não foi possível abrir a janela de impressão. Libere pop-ups e tente novamente.')
    return
  }
  w.document.open()
  w.document.write(html)
  w.document.close()
}
