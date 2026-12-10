import pb from '@/lib/pocketbase/client'

/**
 * Alertas de churn (parte 2 do pacote de métricas). Consome a rota admin
 * fail-closed GET /backend/v1/admin/churn-alerts (pocketbase/hooks/churn_alerts.js).
 */

export type ChurnAlertReason = 'pagamento_falhou' | 'pagamento_vencido' | 'vencimento_proximo'

export type ChurnWaStatus =
  | 'sent'
  | 'failed'
  | 'skipped_no_phone'
  | 'skipped_no_phone_number_id'
  | 'skipped_opt_out'
  | ''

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
  /** Status do envio de WhatsApp do alerta (migration 0191; '' = antigo). */
  waStatus: ChurnWaStatus
  /** Status do envio de e-mail do alerta (migration 0191; '' = antigo). */
  emailStatus: '' | 'sent' | 'failed'
  created: string
}

export const CHURN_REASON_LABELS: Record<string, string> = {
  pagamento_falhou: 'Pagamento falhou',
  pagamento_vencido: 'Pagamento vencido',
  vencimento_proximo: 'Vencimento próximo',
}

/** Rótulo + variante de badge do status do WhatsApp de cada alerta. */
export const CHURN_WA_STATUS_META: Record<
  string,
  { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; title?: string }
> = {
  sent: { label: 'WhatsApp enviado', variant: 'default' },
  failed: { label: 'WhatsApp falhou', variant: 'destructive' },
  skipped_no_phone: {
    label: 'WhatsApp pulado · sem telefone',
    variant: 'outline',
    title: 'O assinante não tem users.phone preenchido.',
  },
  skipped_no_phone_number_id: {
    label: 'WhatsApp pulado · sem phone_number_id',
    variant: 'outline',
    title:
      'O segredo WHATSAPP_PHONE_NUMBER_ID não está configurado no servidor — configure o número em Conectores.',
  },
  skipped_opt_out: {
    label: 'WhatsApp pulado · opt-out',
    variant: 'outline',
    title: 'O assinante desativou notificações por WhatsApp (preferência notify_whatsapp).',
  },
}

/** Rótulo + variante de badge do status do e-mail de cada alerta. */
export const CHURN_EMAIL_STATUS_META: Record<
  string,
  { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; title?: string }
> = {
  sent: { label: 'E-mail enviado', variant: 'default' },
  failed: { label: 'E-mail falhou', variant: 'destructive' },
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

/**
 * Reenvia o WhatsApp de um alerta de churn (dono/admin, rota fail-closed).
 * Retorna o novo status do alerta ('sent' | 'failed' | 'skipped_*') e, em
 * falha, o motivo retornado pelo servidor.
 */
export async function resendChurnAlertWhatsApp(
  alertId: string,
): Promise<{ ok: boolean; status: ChurnWaStatus; error: string | null }> {
  try {
    const res = await pb.send<{
      ok: boolean
      status: ChurnWaStatus
      error: string | null
    }>(`/backend/v1/admin/churn-alerts/${alertId}/resend-whatsapp`, { method: 'POST' })
    return {
      ok: !!res?.ok,
      status: (res?.status as ChurnWaStatus) || 'failed',
      error: res?.error || null,
    }
  } catch (err) {
    return {
      ok: false,
      status: 'failed',
      error: err instanceof Error ? err.message : 'Falha de rede no reenvio.',
    }
  }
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
