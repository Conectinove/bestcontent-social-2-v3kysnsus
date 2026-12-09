import pb from '@/lib/pocketbase/client'
import { listMyPayments, type PaymentItem } from './payments'

/**
 * Endpoints complementares do sistema de pagamentos (asaas_billing.js):
 * - cancelar assinatura (POST /backend/v1/asaas/cancel-subscription)
 * - histórico de um usuário específico (GET /backend/v1/asaas/payments?userId=
 *   — o backend só aceita userId quando o chamador é admin)
 */

export interface CancelSubscriptionResult {
  success: boolean
  asaasCancelled: boolean
  message?: string
}

/** Cancela a assinatura do usuário logado (server-side valida dono + gateway). */
export async function cancelMySubscription(): Promise<CancelSubscriptionResult> {
  const res = await pb.send<CancelSubscriptionResult>('/backend/v1/asaas/cancel-subscription', {
    method: 'POST',
  })
  return res || { success: true, asaasCancelled: false }
}

export interface AdminUserSearchResult {
  id: string
  name: string
  email: string
  plan: string
  role: string
}

/**
 * Histórico de pagamentos de um usuário específico (SOMENTE admin — o backend
 * valida a role e ignora userId de chamadores comuns).
 */
export async function listPaymentsOfUser(userId: string): Promise<PaymentItem[]> {
  return listMyPayments(1, 50, 'all', userId)
}

export type { PaymentItem }
