import pb from '@/lib/pocketbase/client'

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
