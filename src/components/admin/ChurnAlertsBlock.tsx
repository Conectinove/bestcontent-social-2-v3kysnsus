import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  listChurnAlerts,
  CHURN_REASON_LABELS,
  CHURN_WA_STATUS_META,
  CHURN_EMAIL_STATUS_META,
  formatChurnAmount,
  formatChurnDate,
  type ChurnAlert,
} from '@/services/churn-alerts'

/**
 * Bloco "Alertas de churn" do painel admin (v0.0.420, rota fail-closed).
 * v0.0.426: cada alerta também exibe o status do envio de WhatsApp e de
 * e-mail (migration 0191: churn_alerts.wa_status / email_status).
 */
export default function ChurnAlertsBlock() {
  const [alerts, setAlerts] = useState<ChurnAlert[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      const res = await listChurnAlerts()
      if (cancelled) return
      if (!res.alerts.length && res.total === 0) {
        // rota responde 200 com error em falha interna — tratar como vazio
      }
      setAlerts(res.alerts)
      setLoading(false)
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {error && <p className="text-sm text-destructive">{error}</p>}
      {alerts.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhum alerta de churn enviado nos últimos dias.
        </p>
      ) : (
        <ul className="space-y-2">
          {alerts.map((a) => {
            const waMeta = CHURN_WA_STATUS_META[a.waStatus]
            const emailMeta = CHURN_EMAIL_STATUS_META[a.emailStatus]
            return (
              <li key={a.id} className="rounded-lg border bg-card p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{a.userName || a.userEmail || 'Assinante'}</span>
                  <Badge variant="secondary">{CHURN_REASON_LABELS[a.reason] || a.reason}</Badge>
                  {a.amountCents > 0 && (
                    <span className="text-muted-foreground">
                      {formatChurnAmount(a.amountCents)}
                    </span>
                  )}
                  <span className="ml-auto text-xs text-muted-foreground">
                    {formatChurnDate(a.created)}
                  </span>
                </div>
                {a.reasonDetail && (
                  <p className="mt-1 text-xs text-muted-foreground">{a.reasonDetail}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {waMeta ? (
                    <Badge variant={waMeta.variant} title={waMeta.title} className="text-xs">
                      {waMeta.label}
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="text-xs text-muted-foreground"
                      title="Alerta anterior à migração 0191 — sem registro de status."
                    >
                      WhatsApp sem registro
                    </Badge>
                  )}
                  {emailMeta ? (
                    <Badge variant={emailMeta.variant} className="text-xs">
                      {emailMeta.label}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs text-muted-foreground">
                      E-mail sem registro
                    </Badge>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
