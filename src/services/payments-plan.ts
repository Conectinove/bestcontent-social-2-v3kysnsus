import { pb } from '@/lib/pocketbase/client'
import type { BillingSubscription, PaymentItem } from '@/services/payments'

/**
 * Serviço de mudança de plano + analytics admin (v0.0.396).
 * Rotas do hook pocketbase/hooks/asaas_billing.js:
 * - POST /backend/v1/asaas/update-subscription-plan (auth)
 * - GET  /backend/v1/asaas/admin-analytics?months=12 (admin)
 */

/** Preços canônicos do checkout (src/pages/Subscription.tsx). */
export const PLAN_PRICES = {
  pro: { monthly: 69.9, yearly: 578.76 },
  max: { monthly: 129.9, yearly: 1075.56 },
} as const

export type PlanKey = keyof typeof PLAN_PRICES
export type PlanCycle = 'monthly' | 'yearly'

export const PLAN_LABELS: Record<PlanKey, string> = { pro: 'Pro', max: 'Max' }
export const CYCLE_LABELS: Record<PlanCycle, string> = { monthly: 'Mensal', yearly: 'Anual' }

/** Hierarquia dos planos pagos — usada para detectar downgrade no front. */
export const PLAN_RANK: Record<PlanKey, number> = { pro: 1, max: 2 }

export function formatBRL(value: number): string {
  return 'R$ ' + value.toFixed(2).replace('.', ',')
}

/**
 * Mudança de plano: o backend atualiza PRIMEIRO a assinatura ATIVA na Asaas
 * (valor/ciclo do plano escolhido) e só depois reflete o plano localmente.
 * Sem ASAAS_API_KEY a rota responde 400 com mensagem clara, nada muda.
 */
export async function updateSubscriptionPlan(
  plan: PlanKey,
  cycle: PlanCycle,
): Promise<BillingSubscription> {
  const res = await pb.send<{ subscription: BillingSubscription }>(
    '/backend/v1/asaas/update-subscription-plan',
    { method: 'POST', body: JSON.stringify({ plan, cycle }) },
  )
  return (res?.subscription as BillingSubscription) || (res as unknown as BillingSubscription)
}

export type AdminPaymentAnalytics = {
  months: number
  monthlyRevenue: { month: string; revenue: number; count: number }[]
  byStatus: Record<string, number>
  current: { revenue: number; paidCount: number; avgTicket: number; failureRate: number }
  previous: { revenue: number; paidCount: number; avgTicket: number; failureRate: number }
  /** Assinaturas: MRR = soma do valor mensal equivalente (anual/12). */
  mrr?: {
    total: number
    activeSubscriptions: number
    byPlan: Record<string, number>
  }
  /** Churn = canceladas / (ativas + canceladas), em % (0–100). */
  churn?: {
    activeSubscriptions: number
    cancelledSubscriptions: number
    churnRate: number
  }
  /**
   * LTV = receita paga total ÷ clientes pagantes distintos. Calculado
   * server-side (rota admin-analytics); "previous" traz a janela anterior
   * de mesmo tamanho quando um período (from/to) é informado.
   */
  ltv?: {
    value: number
    totalRevenue: number
    payingCustomers: number
  }
}

/** Parâmetros de analytics admin: janela em meses OU período explícito (from/to). */
export type AdminAnalyticsParams = {
  months?: number
  /** YYYY-MM-DD (inclusivo) — enviado junto com `to` para a rota admin-analytics. */
  from?: string
  /** YYYY-MM-DD (inclusivo). */
  to?: string
}

/** Analytics de pagamentos (SÓ admin): GET /backend/v1/asaas/admin-analytics. */
export async function getAdminPaymentAnalytics(
  months = 12,
  period: { from?: string; to?: string } = {},
): Promise<AdminPaymentAnalytics> {
  const qs = new URLSearchParams({ months: String(months) })
  if (period.from) qs.set('from', period.from)
  if (period.to) qs.set('to', period.to)
  const res = await pb.send<AdminPaymentAnalytics>(
    `/backend/v1/asaas/admin-analytics?${qs.toString()}`,
    { method: 'GET' },
  )
  return res
}

export type { BillingSubscription, PaymentItem }

/**
 * Admin cancela a assinatura de QUALQUER usuário (role admin validado no
 * servidor): POST /backend/v1/asaas/admin-cancel-subscription. O backend chama
 * a Asaas primeiro e só marca cancelado localmente se ela confirmar; sem
 * ASAAS_API_KEY responde 400 com mensagem clara e nada é alterado.
 */
export async function adminCancelUserSubscription(userId: string): Promise<void> {
  await pb.send('/backend/v1/asaas/admin-cancel-subscription', {
    method: 'POST',
    body: JSON.stringify({ userId }),
  })
}
