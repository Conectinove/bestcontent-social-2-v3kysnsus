import pb from '@/lib/pocketbase/client'

export interface CreditCardData {
  holderName: string
  /** Somente dígitos (13–19). */
  number: string
  /** MM (2 dígitos). */
  expiryMonth: string
  /** AAAA (4 dígitos). */
  expiryYear: string
  /** CVV (3–4 dígitos). */
  ccv: string
  /** CPF do titular (11 dígitos). */
  cpf: string
}

export interface CreditCardHolderInfo {
  /** Nome do titular para a fatura (padrão: titular do cartão). */
  name?: string
  email: string
  /** CEP sem hífen. */
  postalCode: string
  addressNumber: string
  addressComplement?: string
  /** Somente dígitos com DDD. */
  phone: string
}

export interface CreateAsaasPaymentInput {
  type: 'plan' | 'credits'
  itemId: string
  itemTitle: string
  amount: number
  billingType: 'PIX' | 'CREDIT_CARD' | 'BOLETO'
  creditsAmount?: number
  cycle?: 'monthly' | 'annual'
  /** Obrigatório quando billingType = 'CREDIT_CARD'. Nunca é persistido localmente. */
  creditCard?: CreditCardData
  /** Obrigatório quando billingType = 'CREDIT_CARD'. */
  creditCardHolderInfo?: CreditCardHolderInfo
}

export interface AsaasPaymentResult {
  success: boolean
  paymentId?: string
  asaasId?: string
  status: string
  message?: string
  details?: {
    billingType: string
    amount: number
    itemTitle: string
    pix?: {
      copyPaste?: string
      qrCodeUrl?: string
      qrCodeBase64?: string
    } | null
    bankSlipUrl?: string | null
    invoiceUrl?: string | null
  }
}

export interface AsaasConfigStatus {
  configured: boolean
  environment: 'production' | 'sandbox'
  mode: 'production' | 'sandbox' | 'not_configured'
  canSimulate: boolean
  keyPrefix?: string | null
}

export async function getAsaasConfigStatus(): Promise<AsaasConfigStatus> {
  try {
    const res = await pb.send('/backend/v1/asaas/status', {
      method: 'GET',
    })
    return res as AsaasConfigStatus
  } catch {
    return {
      configured: false,
      environment: 'sandbox',
      mode: 'not_configured',
      canSimulate: true,
      keyPrefix: null,
    }
  }
}

export async function createAsaasPayment(
  data: CreateAsaasPaymentInput,
): Promise<AsaasPaymentResult> {
  const res = await pb.send('/backend/v1/asaas/create-payment', {
    method: 'POST',
    body: JSON.stringify(data),
  })
  return res as AsaasPaymentResult
}

export async function simulateConfirmPayment(
  paymentId: string,
): Promise<{ success: boolean; message: string }> {
  const res = await pb.send('/backend/v1/asaas/simulate-confirm', {
    method: 'POST',
    body: JSON.stringify({ paymentId }),
  })
  return res as { success: boolean; message: string }
}

export interface UserPaymentRecord {
  id: string
  type: 'plan' | 'credits'
  itemId: string
  itemTitle?: string
  amount: number
  billingType: string
  status: 'pending' | 'paid' | 'confirmed' | 'overdue' | 'refunded' | 'cancelled' | 'failed'
  asaasPaymentId?: string
  asaasInvoiceUrl?: string
  bankSlipUrl?: string
  creditsAmount?: number
  paidAt?: string
  created?: string
}

export async function getUserPayments(userId?: string): Promise<UserPaymentRecord[]> {
  try {
    // Tenta primeiro endpoint backend dedicado
    const res = await pb.send('/backend/v1/asaas/my-payments', {
      method: 'GET',
    })
    if (res?.payments) {
      return res.payments as UserPaymentRecord[]
    }
  } catch {
    /* intentionally ignored */
  }

  // Fallback SDK collection direto
  try {
    const authId = userId || pb.authStore.record?.id
    if (!authId) return []
    const records = await pb.collection('payments').getFullList({
      filter: `user = "${authId}"`,
      sort: '-created',
    })
    return records.map((r: any) => ({
      id: r.id,
      type: r.type,
      itemId: r.item_id,
      itemTitle: r.item_title,
      amount: r.amount,
      billingType: r.billing_type,
      status: r.status,
      asaasPaymentId: r.asaas_payment_id,
      asaasInvoiceUrl: r.asaas_invoice_url,
      bankSlipUrl: r.bank_slip_url,
      creditsAmount: r.credits_amount,
      paidAt: r.paid_at,
      created: r.created,
    }))
  } catch {
    return []
  }
}
