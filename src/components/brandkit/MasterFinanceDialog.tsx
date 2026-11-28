import { useCallback, useEffect, useMemo, useState } from 'react'
import { BarChart3, Coins, Loader2, RefreshCw, TrendingUp, Users } from 'lucide-react'
import { pb } from '@/lib/pocketbase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { currencyBRL } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'
import { fetchMasterFinance, type MasterFinanceSummary } from '@/services/master-module-usage'

interface AssignedUser {
  id: string
  plan: string
  name: string
  email: string
}

interface MasterFinanceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  ownerId: string
}

const PLAN_CARD_COLORS = [
  'bg-emerald-500',
  'bg-sky-500',
  'bg-violet-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-teal-500',
]

/**
 * Dashboard financeiro por plano (visual em cards + gráfico de barras):
 * usa fetchMasterFinance() (preço do plano × nº de atribuições) para os
 * totais e a receita por plano; a lista de atribuídos vem de user_plans
 * com expand user.
 */
export function MasterFinanceDialog({ open, onOpenChange, ownerId }: MasterFinanceDialogProps) {
  const [loading, setLoading] = useState(false)
  const [finance, setFinance] = useState<MasterFinanceSummary | null>(null)
  const [assignedUsers, setAssignedUsers] = useState<AssignedUser[]>([])

  const load = useCallback(async () => {
    if (!ownerId) return
    setLoading(true)
    try {
      const [summary, assignments] = await Promise.all([
        fetchMasterFinance(),
        pb
          .collection('user_plans')
          .getFullList({
            filter: `owner = "${ownerId}"`,
            sort: '-created',
            expand: 'user',
            requestKey: null,
          })
          .then((items) =>
            items.map((up) => ({
              id: up.id,
              plan: up.get('plan', ''),
              name: up.expand?.user?.name || up.get('user', ''),
              email: up.expand?.user?.email || '',
            })),
          ),
      ])
      setFinance(summary)
      setAssignedUsers(assignments)
    } catch {
      toast({
        title: 'Erro ao carregar dados financeiros',
        description: 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [ownerId])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  const maxRevenue = useMemo(
    () => Math.max(1, ...(finance?.plans.map((p) => p.revenue) ?? [1])),
    [finance],
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85dvh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-primary" /> Financeiro por plano
          </DialogTitle>
          <DialogDescription>
            Receita estimada = preço do plano × nº de usuários atribuídos.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
            <Loader2 className="w-5 h-5 animate-spin" /> Carregando…
          </div>
        ) : (
          <ScrollArea className="flex-1 min-h-0 -mx-1 px-1">
            <div className="space-y-4 pb-4">
              {/* Cards de totais */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <Card className="border-emerald-500/30 bg-emerald-500/5">
                  <CardContent className="p-3 text-center">
                    <p className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                      {currencyBRL(finance?.totalRevenue ?? 0)}
                    </p>
                    <p className="text-[11px] text-muted-foreground font-medium">Receita total</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-lg font-black text-foreground">
                      {finance?.totalAssignments ?? 0}
                    </p>
                    <p className="text-[11px] text-muted-foreground font-medium">Atribuições</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-lg font-black text-foreground">
                      {finance?.activePlans ?? 0}
                    </p>
                    <p className="text-[11px] text-muted-foreground font-medium">Planos ativos</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-lg font-black text-foreground">
                      {currencyBRL(finance?.avgTicket ?? 0)}
                    </p>
                    <p className="text-[11px] text-muted-foreground font-medium">Ticket médio</p>
                  </CardContent>
                </Card>
              </div>

              {/* Gráfico de barras por plano */}
              {(finance?.plans.length ?? 0) > 0 && (
                <Card>
                  <CardContent className="p-3 space-y-2">
                    <p className="text-xs font-semibold flex items-center gap-1.5">
                      <BarChart3 className="w-3.5 h-3.5 text-muted-foreground" /> Receita por plano
                    </p>
                    {finance!.plans.map((p, i) => (
                      <div key={p.id} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium truncate">{p.name}</span>
                          <span className="text-muted-foreground shrink-0">
                            {currencyBRL(p.revenue)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <div
                            className={`h-full rounded-full ${PLAN_CARD_COLORS[i % PLAN_CARD_COLORS.length]}`}
                            style={{ width: `${Math.max(3, (p.revenue / maxRevenue) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {/* Card por plano */}
              {(finance?.plans.length ?? 0) === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-8">
                  Nenhum plano cadastrado. Crie planos em “Planos”.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {finance!.plans.map((p, i) => {
                    const share =
                      (finance!.totalRevenue ?? 0) > 0
                        ? Math.round((p.revenue / finance!.totalRevenue) * 100)
                        : 0
                    const users = assignedUsers.filter((u) => u.plan === p.id)
                    return (
                      <Card key={p.id} className="overflow-hidden">
                        <div
                          className={`h-1 w-full ${PLAN_CARD_COLORS[i % PLAN_CARD_COLORS.length]}`}
                        />
                        <CardContent className="p-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold truncate">{p.name}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {currencyBRL(p.price)} / usuário
                              </p>
                            </div>
                            <Badge
                              variant="secondary"
                              className="shrink-0 text-[10px] gap-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            >
                              <TrendingUp className="w-3 h-3" />
                              {share}%
                            </Badge>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <p className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                              {currencyBRL(p.revenue)}
                            </p>
                            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                              <Users className="w-3 h-3" />
                              {p.assigned} atribuído{p.assigned === 1 ? '' : 's'}
                            </span>
                          </div>

                          {users.length > 0 && (
                            <ul className="space-y-0.5 pt-1.5 border-t border-border/60">
                              {users.map((u) => (
                                <li
                                  key={u.id}
                                  className="flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <span className="truncate font-medium">{u.name}</span>
                                  <span className="text-muted-foreground truncate max-w-[50%]">
                                    {u.email}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              )}

              <div className="flex justify-end">
                <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
                  <RefreshCw className="w-3.5 h-3.5 mr-1" /> Atualizar
                </Button>
              </div>
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  )
}
