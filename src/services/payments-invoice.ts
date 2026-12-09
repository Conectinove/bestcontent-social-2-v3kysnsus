import pb from '@/lib/pocketbase/client'
import { refundPaymentAdmin } from '@/services/payments'
import { PAYMENT_STATUS_LABELS, type PaymentItem, type PaymentStatus } from '@/services/payments'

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
