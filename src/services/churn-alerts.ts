import pb from '@/lib/pocketbase/client'

/**
 * Alertas de churn (parte 2 do pacote de métricas). Consome a rota admin
 * fail-closed GET /backend/v1/admin/churn-alerts (pocketbase/hooks/churn_alerts.js).
 */

export type ChurnAlertReason = 'pagamento_falhou' | 'pagamento_vencido' | 'vencimento_proximo'

export interface ChurnAlert {
  id: string
  userId: string
  userName: string
  userEmail: string
  reason: string
  reasonDetail: string
  planSlug: string
  amountCents: number
  asaasPaymentId: string
  nextDueDate: string
  created: string
}

export const CHURN_REASON_LABELS: Record<string, string> = {
  pagamento_falhou: 'Pagamento falhou',
  pagamento_vencido: 'Pagamento vencido',
  vencimento_proximo: 'Vencimento próximo',
}

export function formatChurnAmount(cents: number): string {
  return 'R$ ' + (Number(cents || 0) / 100).toFixed(2).replace('.', ',')
}

export function formatChurnDate(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export async function listChurnAlerts(): Promise<{ alerts: ChurnAlert[]; total: number }> {
  try {
    const res = await pb.send<{ alerts: ChurnAlert[]; total: number }>(
      '/backend/v1/admin/churn-alerts',
      { method: 'GET' },
    )
    return { alerts: res?.alerts || [], total: res?.total || 0 }
  } catch {
    return { alerts: [], total: 0 }
  }
}
