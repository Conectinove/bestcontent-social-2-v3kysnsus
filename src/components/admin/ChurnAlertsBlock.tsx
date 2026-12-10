import { useEffect, useState } from 'react'
import { AlertTriangle, BellRing, Loader2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  listChurnAlerts,
  CHURN_REASON_LABELS,
  formatChurnAmount,
  formatChurnDate,
  type ChurnAlert,
} from '@/services/churn-alerts'

const reasonVariant: Record<string, 'destructive' | 'secondary' | 'outline'> = {
  pagamento_falhou: 'destructive',
  pagamento_vencido: 'destructive',
  vencimento_proximo: 'secondary',
}

export function ChurnAlertsBlock() {
  const [alerts, setAlerts] = useState<ChurnAlert[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    listChurnAlerts().then((res) => {
      if (alive) {
        setAlerts(res.alerts)
        setLoading(false)
      }
    })
    return () => {
      alive = false
    }
  }, [])

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <BellRing className="h-4 w-4 text-violet-600" />
          Alertas de churn
          {alerts.length > 0 && (
            <Badge variant="secondary" className="ml-1">
              {alerts.length}
            </Badge>
          )}
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          E-mails de retenção enviados automaticamente aos assinantes em risco (cobrança falhada,
          vencida ou a vencer sem pagamento). Um alerta por assinatura/cobrança — nunca repetido.
        </p>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando alertas…
          </div>
        ) : alerts.length === 0 ? (
          <div className="rounded-lg border border-dashed py-8 text-center">
            <p className="text-sm font-medium">Nenhum alerta de churn enviado ainda</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Quando um pagamento falhar ou um vencimento chegar sem pagamento, o assinante recebe
              um e-mail de retenção e ele aparece aqui.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-muted-foreground">
                  <th className="pb-2 pr-3 font-medium">Assinante</th>
                  <th className="pb-2 pr-3 font-medium">Motivo</th>
                  <th className="pb-2 pr-3 font-medium">Plano</th>
                  <th className="pb-2 pr-3 font-medium">Valor</th>
                  <th className="pb-2 pr-3 font-medium">Enviado em</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="py-2 pr-3">
                      <div className="font-medium">{a.userName || 'Cliente'}</div>
                      <div className="text-xs text-muted-foreground">{a.userEmail}</div>
                    </td>
                    <td className="py-2 pr-3">
                      <Badge variant={reasonVariant[a.reason] || 'outline'}>
                        <AlertTriangle className="mr-1 h-3 w-3" />
                        {CHURN_REASON_LABELS[a.reason] || a.reason}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3">{a.planSlug || '—'}</td>
                    <td className="py-2 pr-3">{formatChurnAmount(a.amountCents)}</td>
                    <td className="py-2 pr-3 text-xs text-muted-foreground">
                      {formatChurnDate(a.created)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
