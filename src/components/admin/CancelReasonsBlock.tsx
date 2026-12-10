import { memo } from 'react'
import { UserMinus } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * "Motivos de cancelamento" — contagem por motivo informado no fluxo de
 * cancelamento (users.subscription_cancel_reason), agregado no backend.
 */
export const CancelReasonsBlock = memo(function CancelReasonsBlock({
  reasons,
  cancelledWithoutReason,
  loading,
}: {
  reasons: { reason: string; count: number }[]
  cancelledWithoutReason: number
  loading?: boolean
}) {
  const total = reasons.reduce((acc, r) => acc + r.count, 0)
  const max = Math.max(1, ...reasons.map((r) => r.count))

  return (
    <Card className="rounded-2xl border-border/70">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-bold flex items-center gap-2">
          <UserMinus className="w-4 h-4 text-orange-600" /> Motivos de cancelamento
        </CardTitle>
        <CardDescription className="text-xs">
          Por que as assinaturas foram canceladas (histórico completo).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-8 w-full rounded-lg" />
            ))}
          </div>
        ) : !reasons.length ? (
          <p className="text-xs text-muted-foreground py-6 text-center">
            Nenhum cancelamento com motivo informado ainda.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {reasons.map((r) => (
              <li key={r.reason}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold truncate">{r.reason}</span>
                  <span className="shrink-0 tabular-nums">
                    <span className="font-bold">{r.count}</span>
                    <span className="text-muted-foreground ml-1.5">
                      {total > 0 ? Math.round((r.count / total) * 100) : 0}%
                    </span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-muted mt-1 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-orange-500/80 motion-safe:transition-all"
                    style={{ width: `${Math.max(2, Math.round((r.count / max) * 100))}%` }}
                  />
                </div>
              </li>
            ))}
            {cancelledWithoutReason > 0 && (
              <li className="text-[11px] text-muted-foreground pt-1 border-t">
                + {cancelledWithoutReason} cancelamento(s) sem motivo informado
              </li>
            )}
          </ul>
        )}
      </CardContent>
    </Card>
  )
})
