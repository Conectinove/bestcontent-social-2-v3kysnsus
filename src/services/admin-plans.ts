import pb from '@/lib/pocketbase/client'

/**
 * Catálogo de planos + CRUD admin (coleção asaas_plans, migration 0181).
 * Rotas do hook pocketbase/hooks/asaas_billing.js:
 * - GET  /backend/v1/asaas/plans (auth — catálogo ativo)
 * - GET/POST /backend/v1/asaas/admin/plans  |  PUT/DELETE .../plans/{id} (admin)
 */

export const PLAN_PRICES_FALLBACK = {
  pro: { monthly: 6990, yearly: 57876 },
  max: { monthly: 12990, yearly: 107556 },
} as const

export type FallbackPlanKey = keyof typeof PLAN_PRICES_FALLBACK

export interface AdminPlan {
  id: string
  slug: string
  name: string
  /** Preços em CENTAVOS. */
  monthly_price: number
  yearly_price: number
  features: string[]
  is_active: boolean
  sort_order: number
  created?: string
  updated?: string
}

export interface AdminPlanInput {
  slug: string
  name: string
  monthly_price: number
  yearly_price: number
  features: string[]
  is_active: boolean
  sort_order: number
}

/** Corpo cru devolvido pelo hook asaas_billing.js (dialecto camelCase). */
interface RawAdminPlan {
  id: string
  slug: string
  name: string
  monthlyPriceCents?: number
  annualPriceCents?: number
  monthly_price?: number
  yearly_price?: number
  features: unknown
  isActive?: boolean
  is_active?: boolean
  sortOrder?: number
  sort_order?: number
}

function normalizePlan(r: RawAdminPlan): AdminPlan {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    monthly_price: Number(r.monthlyPriceCents ?? r.monthly_price) || 0,
    yearly_price: Number(r.annualPriceCents ?? r.yearly_price) || 0,
    features: Array.isArray(r.features) ? r.features.map(String) : [],
    is_active: (r.isActive ?? r.is_active) !== false,
    sort_order: Number(r.sortOrder ?? r.sort_order) || 0,
  }
}

/** Catálogo ativo para o checkout/seletor. Vazio → [] (caller aplica fallback). */
export async function listActivePlans(): Promise<AdminPlan[]> {
  try {
    const res = await pb.send<{ plans: RawAdminPlan[] }>('/backend/v1/asaas/plans', {
      method: 'GET',
    })
    return (res?.plans || []).map(normalizePlan)
  } catch {
    return []
  }
}

export interface PlanCatalogEntry {
  key: string
  slug: string
  name: string
  monthly: number // centavos
  yearly: number // centavos
  features: string[]
}

/**
 * Catálogo de planos com FALLBACK para o preço canônico quando a coleção
 * asaas_plans está vazia: Pro R$ 69,90/mês · R$ 578,76/ano; Max R$ 129,90/mês ·
 * R$ 1.075,56/ano.
 */
export async function getPlanCatalogWithFallback(): Promise<PlanCatalogEntry[]> {
  const plans = await listActivePlans()
  if (plans.length > 0) {
    return plans.map((p) => ({
      key: p.slug,
      slug: p.slug,
      name: p.name,
      monthly: p.monthly_price,
      yearly: p.yearly_price,
      features: p.features,
    }))
  }
  return (Object.keys(PLAN_PRICES_FALLBACK) as FallbackPlanKey[]).map((key) => ({
    key,
    slug: key,
    name: key === 'pro' ? 'Pro' : 'Max',
    monthly: PLAN_PRICES_FALLBACK[key].monthly,
    yearly: PLAN_PRICES_FALLBACK[key].yearly,
    features: [],
  }))
}

/** AdminPlanInput (snake_case da UI) → dialecto do hook (camelCase). */
function toHookBody(input: AdminPlanInput) {
  return {
    slug: input.slug,
    name: input.name,
    monthlyPriceCents: Math.max(0, Math.round(Number(input.monthly_price) || 0)),
    annualPriceCents: Math.max(0, Math.round(Number(input.yearly_price) || 0)),
    credits: 0,
    features: input.features,
    isActive: input.is_active,
    sortOrder: Number(input.sort_order) || 0,
  }
}

export async function listAllPlansAdmin(): Promise<AdminPlan[]> {
  const res = await pb.send<{ plans: RawAdminPlan[] }>('/backend/v1/asaas/admin/plans', {
    method: 'GET',
  })
  return (res?.plans || []).map(normalizePlan)
}

export async function createPlanAdmin(input: AdminPlanInput): Promise<AdminPlan> {
  const res = await pb.send<{ plan?: RawAdminPlan }>('/backend/v1/asaas/admin/plans', {
    method: 'POST',
    body: JSON.stringify(toHookBody(input)),
  })
  if (!res?.plan) throw new Error('Resposta inesperada ao criar o plano.')
  return normalizePlan(res.plan)
}

export async function updatePlanAdmin(id: string, input: AdminPlanInput): Promise<AdminPlan> {
  const res = await pb.send<{ plan?: RawAdminPlan }>(`/backend/v1/asaas/admin/plans/${id}`, {
    method: 'PUT',
    body: JSON.stringify(toHookBody(input)),
  })
  if (!res?.plan) throw new Error('Resposta inesperada ao salvar o plano.')
  return normalizePlan(res.plan)
}

export async function deletePlanAdmin(id: string): Promise<void> {
  await pb.send(`/backend/v1/asaas/admin/plans/${id}`, { method: 'DELETE' })
}
