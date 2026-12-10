import { useEffect, useMemo, useState } from 'react'
import { Check, Crown, Loader2, Minus, Scale } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { AsaasCheckoutModal } from '@/components/subscription/AsaasCheckoutModal'
import { getPlanCatalogWithFallback, type PlanCatalogEntry } from '@/services/admin-plans'
import { cn } from '@/lib/utils'

function formatBRL(cents: number): string {
  return (Number(cents || 0) / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}

/** Plano destacado como recomendado (badge + borda) — decisão do pacote 2. */
const RECOMMENDED_SLUG = 'max'

interface CheckoutItem {
  type: 'plan'
  id: string
  title: string
  price: string
  numericAmount: number
  cycle?: 'monthly' | 'annual'
}

export default function PlanComparisonPage() {
  const [plans, setPlans] = useState<PlanCatalogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly')
  const [checkoutItem, setCheckoutItem] = useState<CheckoutItem | null>(null)
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    let alive = true
    getPlanCatalogWithFallback().then((catalog) => {
      if (!alive) return
      const active = catalog.filter((p) => p.name && p.monthly > 0)
      setPlans(active.sort((a, b) => a.monthly - b.monthly))
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [])

  const maxFeatureCount = useMemo(
    () => plans.reduce((max, p) => Math.max(max, p.features.length), 0),
    [plans],
  )

  const handleChoosePlan = (plan: PlanCatalogEntry) => {
    const numeric = billingCycle === 'annual' ? plan.yearly / 100 : plan.monthly / 100
    setCheckoutItem({
      type: 'plan',
      id: plan.slug,
      title: `Plano ${plan.name}`,
      price:
        billingCycle === 'annual'
          ? `${formatBRL(plan.yearly)}/ano (anual)`
          : `${formatBRL(plan.monthly)}/mês`,
      numericAmount: numeric,
      cycle: billingCycle,
    })
    setIsCheckoutOpen(true)
  }

  return (
    <div className="animate-fade-in mx-auto max-w-5xl space-y-6 pb-12">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Scale className="h-6 w-6 text-violet-600" />
          Comparação de planos
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Compare os planos lado a lado e escolha o ideal para o seu conteúdo nas redes sociais.
        </p>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      ) : plans.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Scale className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
            <p className="font-medium">Nenhum plano disponível para comparação</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Assim que os planos forem cadastrados pela equipe, eles aparecem aqui.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Ciclo mensal/anual */}
          <div className="flex items-center justify-center gap-2">
            <Button
              variant={billingCycle === 'monthly' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setBillingCycle('monthly')}
            >
              Mensal
            </Button>
            <Button
              variant={billingCycle === 'annual' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setBillingCycle('annual')}
            >
              Anual
            </Button>
          </div>

          {/* Cards lado a lado */}
          <div
            className={cn(
              'grid gap-4',
              plans.length >= 3 ? 'sm:grid-cols-3' : plans.length === 2 ? 'sm:grid-cols-2' : '',
            )}
          >
            {plans.map((plan) => {
              const isRecommended = plan.slug === RECOMMENDED_SLUG
              return (
                <Card
                  key={plan.slug}
                  className={cn(
                    'relative flex flex-col',
                    isRecommended && 'border-violet-500 shadow-md shadow-violet-100',
                  )}
                >
                  {isRecommended && (
                    <Badge className="absolute -top-2 left-1/2 -translate-x-1/2 bg-violet-600">
                      <Crown className="mr-1 h-3 w-3" /> Recomendado
                    </Badge>
                  )}
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">{plan.name}</CardTitle>
                    <div>
                      <span className="text-2xl font-bold">
                        {formatBRL(billingCycle === 'annual' ? plan.yearly : plan.monthly)}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {billingCycle === 'annual' ? '/ano' : '/mês'}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col">
                    {plan.features.length > 0 ? (
                      <ul className="mb-4 flex-1 space-y-1.5 text-sm">
                        {plan.features.map((f, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mb-4 flex-1 text-sm text-muted-foreground">
                        Recursos sob consulta.
                      </p>
                    )}
                    <Button
                      className={cn('w-full', isRecommended && 'bg-violet-600 hover:bg-violet-700')}
                      onClick={() => handleChoosePlan(plan)}
                    >
                      Escolher este plano
                    </Button>
                  </CardContent>
                </Card>
              )
            })}
          </div>

          {/* Tabela lado a lado (todas as features) */}
          {maxFeatureCount > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Comparação detalhada</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="pb-2 text-left text-xs uppercase text-muted-foreground">
                        Recurso
                      </th>
                      {plans.map((p) => (
                        <th key={p.slug} className="pb-2 text-center">
                          {p.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: maxFeatureCount }).map((_, rowIdx) => (
                      <tr key={rowIdx} className="border-t">
                        <td className="py-2 pr-3 text-xs text-muted-foreground">
                          Recurso {rowIdx + 1}
                        </td>
                        {plans.map((p) => (
                          <td key={p.slug} className="py-2 px-3 text-center">
                            {p.features[rowIdx] ? (
                              <span className="inline-flex items-center gap-1.5">
                                <Check className="h-3.5 w-3.5 text-violet-600" />
                                {p.features[rowIdx]}
                              </span>
                            ) : (
                              <Minus className="mx-auto h-4 w-4 text-muted-foreground" />
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </>
      )}

      <AsaasCheckoutModal
        open={isCheckoutOpen}
        onOpenChange={(op) => {
          setIsCheckoutOpen(op)
          if (!op) setCheckoutItem(null)
        }}
        item={checkoutItem}
        onPaymentSuccess={() => {
          toast({
            title: 'Plano atualizado com sucesso!',
            description: 'Sua conta agora tem acesso a todos os recursos contratados.',
          })
        }}
      />
    </div>
  )
}
