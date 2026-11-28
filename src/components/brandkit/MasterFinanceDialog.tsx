import { useCallback, useEffect, useMemo, useState } from 'react'
import { Coins, Loader2, RefreshCw, Users } from 'lucide-react'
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

interface MasterPlan {
  id: string
  name: string
  price: number
  expand?: { module?: { title?: string } }
}

interface UserPlan {
  id: string
  user: string
  plan: string
  expand?: { user?: { name?: string; email?: string }; plan?: { name?: string } }
}

interface PlanRow {
  planId: string
  planName: string
  price: number
  count: number
  revenue: number
  users: { id: string; name: string; email: string }[]
}

interface MasterFinanceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  ownerId: string
}

/**
 * Dashboard financeiro por plano: cruza master_plans (preço) × user_plans
 * (atribuições) → receita estimada por plano, distribuição e lista de
 * atribuídos.
 */
export function MasterFinanceDialog({ open, onOpenChange, ownerId }: MasterFinanceDialogProps) {
  const [loading, setLoading] = useState(false)
  const [plans, setPlans] = useState<MasterPlan[]>([])
  const [userPlans, setUserPlans] = useState<UserPlan[]>([])

  const load = useCallback(async () => {
    if (!ownerId) return
    setLoading(true)
    try {
      const [plansResult, userPlansResult] = await Promise.all([
        pb.collection('master_plans').getFullList({
          filter: `owner = "${ownerId}"`,
          sort: '-price',
          requestKey: null,
        }),
        pb.collection('user_plans').getFullList({
          filter: `owner = "${ownerId}"`,
          sort: '-created',
          expand: 'user',
          requestKey: null,
        }),
      ])
      setPlans(
        plansResult.map((p) => ({
          id: p.id,
          name: p.get('name', ''),
          price: p.get('price', 0),
          expand: p.expand,
        })),
      )
      setUserPlans(
        userPlansResult.map((up) => ({
          id: up.id,
          user: up.get('user', ''),
          plan: up.get('plan', ''),
          expand: up.expand,
        })),
      )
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

  const rows: PlanRow[] = useMemo(() => {
    return plans.map((plan) => {
      const assigned = userPlans.filter((up) => up.plan === plan.id)
      const users = assigned.map((up) => ({
        id: up.id,
        name: up.expand?.user?.name || up.user,
        email: up.expand?.user?.email || '',
      }))
      return {
        planId: plan.id,
        planName: plan.name,
        price: plan.price,
        count: assigned.length,
        revenue: plan.price * assigned.length,
        users,
      }
    })
  }, [plans, userPlans])

  const totalRevenue = rows.reduce((acc, r) => acc + r.revenue, 0)
  const totalAssigned = rows.reduce((acc, r) => acc + r.count, 0)
  const unassigned = userPlans.filter((up) => !plans.some((p) => p.id === up.plan))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85dvh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-primary" /> Financeiro por plano
          </DialogTitle>
          <DialogDescription>
            Receita estimada (preço do plano × nº de usuários atribuídos), distribuição e lista de
            atribuídos.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
            <Loader2 className="w-5 h-5 animate-spin" /> Carregando…
          </div>
        ) : (
          <ScrollArea className="flex-1 min-h-0 -mx-1 px-1">
            <div className="space-y-4 pb-4">
              {/* Totais */}
              <div className="grid grid-cols-3 gap-2">
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                      {currencyBRL(totalRevenue)}
                    </p>
                    <p className="text-[11px] text-muted-foreground font-medium">Receita total</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-xl font-black text-foreground">{totalAssigned}</p>
                    <p className="text-[11px] text-muted-foreground font-medium">Atribuições</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-xl font-black text-foreground">{plans.length}</p>
                    <p className="text-[11px] text-muted-foreground font-medium">Planos</p>
                  </CardContent>
                </Card>
              </div>

              {/* Por plano */}
              {rows.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-8">
                  Nenhum plano cadastrado. Crie planos em “Planos”.
                </p>
              ) : (
                <div className="space-y-2">
                  {rows.map((row) => {
                    const share =
                      totalRevenue > 0 ? Math.round((row.revenue / totalRevenue) * 100) : 0
                    return (
                      <Card key={row.planId}>
                        <CardContent className="p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold truncate">{row.planName}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {currencyBRL(row.price)} / usuário
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                                {currencyBRL(row.revenue)}
                              </p>
                              <p className="text-[10px] text-muted-foreground">
                                {share}% da receita
                              </p>
                            </div>
                          </div>

                          {/* Distribuição */}
                          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${share}%` }}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="flex items-center gap-1 text-muted-foreground">
                              <Users className="w-3 h-3" />
                              {row.count} usuário{row.count === 1 ? '' : 's'} atribuído
                              {row.count === 1 ? '' : 's'}
                            </span>
                            {row.count > 0 && (
                              <Badge variant="secondary" className="text-[10px]">
                                {row.users
                                  .slice(0, 3)
                                  .map((u) => u.name)
                                  .join(', ')}
                                {row.count > 3 ? ` +${row.count - 3}` : ''}
                              </Badge>
                            )}
                          </div>

                          {row.users.length > 0 && (
                            <ul className="space-y-0.5 pt-1 border-t border-border/60">
                              {row.users.map((u) => (
                                <li
                                  key={u.id}
                                  className="flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <span className="truncate">{u.name}</span>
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

              {unassigned.length > 0 && (
                <p className="text-[11px] text-muted-foreground text-center">
                  {unassigned.length} atribuição(ões) apontam para planos não encontrados neste
                  dono.
                </p>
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
