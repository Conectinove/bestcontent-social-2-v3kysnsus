import { pb } from '@/lib/pocketbase/client'

/**
 * Serviço de leitura de cobrança (assinatura e histórico de pagamentos).
 * Fonte: hooks/asaas_billing.js (backend PocketBase, Skip Cloud) — rotas
 * /backend/v1/asaas/subscription, /payments e /admin-summary. A coleção
 * `payments` tem API rules que expõem apenas os registros do próprio usuário;
 * a rota admin devolve dados consolidados só para role=admin.
 */

export type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'confirmed'
  | 'overdue'
  | 'refunded'
  | 'cancelled'
  | 'failed'

export type PaymentType = 'plan' | 'credits'

export interface PaymentItem {
  id: string
  type: PaymentType
  itemId: string
  itemTitle: string
  amount: number
  billingType: string
  status: PaymentStatus
  creditsAmount: number
  asaasPaymentId: string
  asaasInvoiceUrl: string
  bankSlipUrl: string
  paidAt: string
  created: string
  user?: {
    id: string
    name: string
    email: string
    plan: string
  } | null
}

export interface BillingSubscription {
  plan: string
  planCycle: string
  planTitle: string
  status: 'active' | 'inactive' | 'free'
  isActive: boolean
  /** true quando a renovação automática foi desativada (cancelamento na Asaas). */
  cancelled?: boolean
  renewsAt: string
  lastPaidAt: string
  lastAmount: number
  billingType: string
  asaasInvoiceUrl: string
  extraCredits: number
  planCredits: number
}

export interface AdminBillingSummary {
  totals: {
    revenue: number
    paidCount: number
    pendingCount: number
    overdueCount: number
    failedCount: number
    refundedCount: number
    byStatus: Record<string, number>
    byPlan: Record<string, number>
  }
  payingUsers: number
  payments: PaymentItem[]
  page: number
  perPage: number
}

/** Status da assinatura do usuário logado (plano, renovação, último pagamento). */
export async function getSubscription(): Promise<BillingSubscription> {
  const res = await pb.send('/backend/v1/asaas/subscription', { method: 'GET' })
  return res as unknown as BillingSubscription
}

/**
 * Histórico de pagamentos do usuário logado. Admins podem passar userId para
 * ver de outro usuário (o backend valida role=admin).
 */
export async function listMyPayments(
  page = 1,
  perPage = 50,
  status?: string,
  userId?: string,
): Promise<PaymentItem[]> {
  const qs = new URLSearchParams({ page: String(page), perPage: String(perPage) })
  if (status && status !== 'all') qs.set('status', status)
  if (userId) qs.set('userId', userId)
  const res = await pb.send<{ payments: PaymentItem[] }>(
    `/backend/v1/asaas/payments?${qs.toString()}`,
    { method: 'GET' },
  )
  return (res?.payments as PaymentItem[]) || []
}

/** Reembolso admin: POST /asaas/refund (role admin validado server-side no hook). */
export async function refundPaymentAdmin(paymentId: string): Promise<void> {
  await pb.send(`/backend/v1/asaas/refund`, {
    method: 'POST',
    body: JSON.stringify({ paymentId }),
  })
}

/**
 * Cancela a assinatura do usuário logado: POST /asaas/cancel-subscription.
 * O backend chama a API da Asaas e só marca cancelado se ela confirmar;
 * em caso de erro (ex. ASAAS_API_KEY ausente) a exceção carrega a mensagem.
 * `reason` é opcional — gravado em users.subscription_cancel_reason e
 * agregado no dashboard admin ("Motivos de cancelamento").
 */
export async function cancelMySubscription(reason?: string): Promise<BillingSubscription> {
  const res = await pb.send<{ subscription: BillingSubscription }>(
    `/backend/v1/asaas/cancel-subscription`,
    { method: 'POST', body: JSON.stringify({ reason: (reason || '').trim() }) },
  )
  return (res?.subscription as BillingSubscription) || (res as unknown as BillingSubscription)
}

/** Dashboard consolidado (somente admin): totais + últimos pagamentos. */
export async function listAdminPayments(
  page = 1,
  perPage = 50,
  status?: string,
): Promise<AdminBillingSummary> {
  const qs = new URLSearchParams({ page: String(page), perPage: String(perPage) })
  if (status && status !== 'all') qs.set('status', status)
  const res = await pb.send<AdminBillingSummary>(
    `/backend/v1/asaas/admin-summary?${qs.toString()}`,
    {
      method: 'GET',
    },
  )
  return res
}

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pendente',
  paid: 'Pago',
  confirmed: 'Confirmado',
  overdue: 'Atrasado',
  refunded: 'Reembolsado',
  cancelled: 'Cancelado',
  failed: 'Falhou',
}

export function paymentStatusVariant(
  status: PaymentStatus,
): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'paid':
    case 'confirmed':
      return 'default'
    case 'pending':
      return 'secondary'
    case 'overdue':
    case 'failed':
      return 'destructive'
    case 'refunded':
    case 'cancelled':
      return 'outline'
    default:
      return 'outline'
  }
}

/** Busca de usuários por nome/e-mail (SOMENTE admin — rota /asaas/admin-users). */
export async function searchAdminUsers(
  term: string,
): Promise<{ id: string; name: string; email: string; plan: string; role: string }[]> {
  const q = term.trim()
  if (q.length < 2) return []
  const res = await pb.send<{
    users: { id: string; name: string; email: string; plan: string; role: string }[]
  }>(`/backend/v1/asaas/admin-users?q=${encodeURIComponent(q)}`, { method: 'GET' })
  return res?.users || []
}

export interface PaymentCsvRow {
  data: string
  valor: number
  status: string
  plano: string
  id: string
}

/** Converte os pagamentos listados (já filtrados) em CSV com ; e BRL pt-BR. */
export function paymentsToCsv(payments: PaymentItem[]): string {
  const header = ['data', 'valor', 'status', 'plano', 'id']
  const escape = (v: string): string => {
    const s = String(v ?? '')
    return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const lines = payments.map((p) => {
    const data = p.paidAt || p.created
    const valor = (Number(p.amount) || 0).toFixed(2).replace('.', ',')
    const status = PAYMENT_STATUS_LABELS[p.status] || p.status
    const plano = p.itemTitle || (p.type === 'credits' ? 'Créditos' : p.itemId || 'Plano')
    return [escape(data), escape(valor), escape(status), escape(plano), escape(p.id)].join(';')
  })
  return '\ufeff' + [header.join(';'), ...lines].join('\n')
}

/** Gera o blob CSV e dispara o download no navegador. */
export function downloadPaymentsCsv(payments: PaymentItem[], fileName = 'pagamentos.csv'): void {
  const blob = new Blob([paymentsToCsv(payments)], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
