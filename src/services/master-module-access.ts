import { pb } from '@/lib/pocketbase/client'
import type { MasterModule } from '@/services/master-modules'

/**
 * Permissões por usuário, logs e planos de assinatura dos módulos do
 * Usuário Master (Controle Global, /app/settings).
 *
 * - master_module_permissions: acesso por usuário (allow/deny) por chave de
 *   módulo, escopado pelo dono (usuário master que controla) — migration 0137.
 * - master_module_logs: histórico automático gravado pelo hook
 *   master_module_logs.js (criar/editar/ativar/desativar/importar/excluir).
 * - master_plans + user_plans: planos de assinatura (lista de módulos) e o
 *   vínculo usuário↔plano; a operação "aplicar plano" copia o conjunto de
 *   módulos do plano para o catálogo do usuário-alvo via rota
 *   POST /backend/v1/master/plan/apply.
 */

const PERMS = 'master_module_permissions'
const LOGS = 'master_module_logs'
const PLANS = 'master_plans'
const USER_PLANS = 'user_plans'

// ---------------------------------------------------------------------------
// Permissões por usuário
// ---------------------------------------------------------------------------

export type ModuleAccess = 'allow' | 'deny'

export interface MasterModulePermission {
  id: string
  owner: string
  user: string
  module_key: string
  access: ModuleAccess
  created?: string
  updated?: string
}

/** Lista todas as permissões de módulo definidas pelo dono (usuário logado). */
export async function listModulePermissions(): Promise<MasterModulePermission[]> {
  const userId = pb.authStore.record?.id
  if (!userId) return []
  const records = await pb.collection(PERMS).getFullList({
    filter: `owner = "${userId}"`,
    sort: 'module_key,user',
  })
  return records.map((rec: any) => ({
    id: rec.id,
    owner: rec.owner,
    user: rec.user,
    module_key: rec.module_key || '',
    access: (rec.access === 'deny' ? 'deny' : 'allow') as ModuleAccess,
    created: rec.created,
    updated: rec.updated,
  }))
}

/**
 * Define (upsert) a permissão de um usuário sobre um módulo.
 * Uma permissão "allow" explícita remove um "deny" anterior e vice-versa.
 * Persistido no banco (nada de localStorage).
 */
export async function setModulePermission(
  targetUserId: string,
  moduleKey: string,
  access: ModuleAccess,
): Promise<MasterModulePermission> {
  const userId = pb.authStore.record?.id
  if (!userId) throw new Error('Sessão expirada. Faça login novamente.')
  if (targetUserId === userId) {
    throw new Error('O Usuário Master já tem acesso total — escolha outro usuário.')
  }

  const safeKey = moduleKey.replace(/"/g, '\\"')
  let existing: any = null
  try {
    existing = await pb
      .collection(PERMS)
      .getFirstListItem(
        `owner = "${userId}" && user = "${targetUserId}" && module_key = "${safeKey}"`,
      )
  } catch {
    existing = null
  }

  if (existing) {
    const updated = await pb.collection(PERMS).update(existing.id, { access })
    return { ...toPermission(updated) }
  }
  const created = await pb.collection(PERMS).create({
    owner: userId,
    user: targetUserId,
    module_key: moduleKey,
    access,
  })
  return toPermission(created)
}

/** Remove a permissão individual (o módulo volta a seguir o estado global). */
export async function clearModulePermission(id: string): Promise<void> {
  await pb.collection(PERMS).delete(id)
}

function toPermission(rec: any): MasterModulePermission {
  return {
    id: rec.id,
    owner: rec.owner,
    user: rec.user,
    module_key: rec.module_key || '',
    access: (rec.access === 'deny' ? 'deny' : 'allow') as ModuleAccess,
    created: rec.created,
    updated: rec.updated,
  }
}

// ---------------------------------------------------------------------------
// Logs de alterações (hook master_module_logs.js grava automaticamente)
// ---------------------------------------------------------------------------

export type ModuleLogAction =
  | 'criar'
  | 'editar'
  | 'ativar'
  | 'desativar'
  | 'importar'
  | 'excluir'
  | 'permissao'

export interface MasterModuleLog {
  id: string
  module: string
  module_title: string
  module_key: string
  action: ModuleLogAction
  details: string
  by: string
  by_name: string
  created: string
}

const ACTION_LABELS: Record<ModuleLogAction, string> = {
  criar: 'Criação',
  editar: 'Edição',
  ativar: 'Ativação',
  desativar: 'Desativação',
  importar: 'Importação',
  excluir: 'Exclusão',
  permissao: 'Permissão',
}

export function formatLogAction(action: string): string {
  return ACTION_LABELS[action as ModuleLogAction] || action
}

/** Histórico geral (ou só de um módulo, via moduleKey). */
export async function listModuleLogs(moduleKey?: string): Promise<MasterModuleLog[]> {
  const userId = pb.authStore.record?.id
  if (!userId) return []
  let filter = `owner = "${userId}"`
  if (moduleKey) filter += ` && module_key = "${moduleKey.replace(/"/g, '\\"')}"`
  try {
    const records = await pb.collection(LOGS).getFullList({
      filter,
      sort: '-created',
    })
    return records.map((rec: any) => ({
      id: rec.id,
      module: rec.module || '',
      module_title: rec.module_title || '',
      module_key: rec.module_key || '',
      action: (rec.action || 'editar') as ModuleLogAction,
      details: rec.details || '',
      by: rec.by || '',
      by_name: rec.by_name || '',
      created: rec.created,
    }))
  } catch (err) {
    console.warn('[master-module-logs] Falha ao carregar histórico:', err)
    return []
  }
}

// ---------------------------------------------------------------------------
// Planos de assinatura (coleção master_plans + vínculos em user_plans)
// ---------------------------------------------------------------------------

export interface MasterPlan {
  id: string
  owner: string
  name: string
  description: string
  /** Chaves dos módulos incluídos no plano. */
  modules: string[]
  is_active: boolean
  /** Preço mensal do plano (dashboard financeiro). 0 = gratuito/não definido. */
  price: number
  created?: string
  updated?: string
}

export interface UserPlanLink {
  id: string
  owner: string
  user: string
  plan: string
  note: string
  created?: string
  updated?: string
}

function mapPlan(rec: any): MasterPlan {
  let modules: string[] = []
  if (Array.isArray(rec.modules)) {
    modules = rec.modules.map((k: any) => String(k)).filter(Boolean)
  } else if (typeof rec.modules === 'string' && rec.modules.trim()) {
    try {
      const parsed = JSON.parse(rec.modules)
      if (Array.isArray(parsed)) modules = parsed.map((k: any) => String(k)).filter(Boolean)
    } catch {
      modules = []
    }
  }
  return {
    id: rec.id,
    owner: rec.owner,
    name: rec.name || '',
    description: rec.description || '',
    modules,
    is_active: Boolean(rec.is_active),
    price: typeof rec.price === 'number' ? rec.price : Number(rec.price) || 0,
    created: rec.created,
    updated: rec.updated,
  }
}

export async function listMasterPlans(): Promise<MasterPlan[]> {
  const userId = pb.authStore.record?.id
  if (!userId) return []
  const records = await pb.collection(PLANS).getFullList({
    filter: `owner = "${userId}"`,
    sort: '-created',
  })
  return records.map(mapPlan)
}

export async function createMasterPlan(input: {
  name: string
  description?: string
  modules: string[]
  is_active?: boolean
  price?: number
}): Promise<MasterPlan> {
  const userId = pb.authStore.record?.id
  if (!userId) throw new Error('Sessão expirada. Faça login novamente.')
  if (!input.name.trim()) throw new Error('O nome do plano é obrigatório.')
  const created = await pb.collection(PLANS).create({
    owner: userId,
    name: input.name.trim(),
    description: input.description || '',
    modules: input.modules,
    is_active: input.is_active !== false,
    price: typeof input.price === 'number' && !isNaN(input.price) ? input.price : 0,
  })
  return mapPlan(created)
}

export async function updateMasterPlan(
  id: string,
  input: {
    name?: string
    description?: string
    modules?: string[]
    is_active?: boolean
    price?: number
  },
): Promise<MasterPlan> {
  const payload: Record<string, any> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.description !== undefined) payload.description = input.description
  if (input.modules !== undefined) payload.modules = input.modules
  if (input.is_active !== undefined) payload.is_active = input.is_active
  if (input.price !== undefined)
    payload.price = typeof input.price === 'number' && !isNaN(input.price) ? input.price : 0
  const updated = await pb.collection(PLANS).update(id, payload)
  return mapPlan(updated)
}

export async function deleteMasterPlan(id: string): Promise<void> {
  await pb.collection(PLANS).delete(id)
}

/** Vínculos usuário↔plano definidos pelo dono. */
export async function listUserPlanLinks(): Promise<UserPlanLink[]> {
  const userId = pb.authStore.record?.id
  if (!userId) return []
  const records = await pb.collection(USER_PLANS).getFullList({
    filter: `owner = "${userId}"`,
    sort: '-created',
  })
  return records.map((rec: any) => ({
    id: rec.id,
    owner: rec.owner,
    user: rec.user,
    plan: rec.plan,
    note: rec.note || '',
    created: rec.created,
    updated: rec.updated,
  }))
}

export interface ApplyPlanResult {
  success: boolean
  created: number
  removed: number
  errors: string[]
  linkedPlan: string
}

/**
 * Aplica um plano a um usuário: sincroniza o catálogo `master_modules` do
 * usuário-alvo com o conjunto de módulos do plano (cria os que faltam, remove
 * os excedentes) e grava o vínculo em user_plans. Executa server-side na rota
 * POST /backend/v1/master/plan/apply (hook master_module_logs.js).
 */
export async function applyPlanToUser(
  planId: string,
  targetUserId: string,
): Promise<ApplyPlanResult> {
  const res = await pb.send('/backend/v1/master/plan/apply', {
    method: 'POST',
    body: { planId, userId: targetUserId },
  })
  return res as ApplyPlanResult
}

// ---------------------------------------------------------------------------
// Dashboard financeiro por plano (v0.0.339)
// ---------------------------------------------------------------------------

export interface PlanFinanceRow {
  planId: string
  name: string
  price: number
  users: number
  monthlyRevenue: number
  isActive: boolean
}

export interface MasterFinanceSummary {
  rows: PlanFinanceRow[]
  totalUsers: number
  totalMonthlyRevenue: number
}

/**
 * Agregação REAL a partir do banco: master_plans (preço) × user_plans
 * (vínculos do dono). Nenhum dado mockado.
 */
export async function fetchMasterFinanceSummary(): Promise<MasterFinanceSummary> {
  const [plans, links] = await Promise.all([listMasterPlans(), listUserPlanLinks()])

  const byPlan = new Map<string, PlanFinanceRow>()
  for (const plan of plans) {
    byPlan.set(plan.id, {
      planId: plan.id,
      name: plan.name,
      price: plan.price,
      users: 0,
      monthlyRevenue: 0,
      isActive: plan.is_active,
    })
  }
  let linked = 0
  for (const link of links) {
    const row = byPlan.get(link.plan)
    if (!row) continue
    row.users += 1
    row.monthlyRevenue = round2(row.users * row.price)
    linked += 1
  }
  // Planos sem vínculo nenhum também aparecem (usuários 0).
  for (const plan of plans) {
    const row = byPlan.get(plan.id)!
    row.monthlyRevenue = round2(row.users * row.price)
  }

  const rows = [...byPlan.values()].sort((a, b) => b.monthlyRevenue - a.monthlyRevenue)
  const totalMonthlyRevenue = round2(rows.reduce((acc, r) => acc + r.monthlyRevenue, 0))
  return { rows, totalUsers: linked, totalMonthlyRevenue }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

// ---------------------------------------------------------------------------
// Módulos visíveis ao cliente (usuário comum, não-master)
// ---------------------------------------------------------------------------

export interface VisibleModule extends MasterModule {
  /** Como o acesso foi decidido: estado global, permissão individual ou plano. */
  source: 'global' | 'permission' | 'plan'
}

/**
 * Módulos visíveis ao usuário comum: precisa estar ativo no catálogo DELE
 * (master_modules do próprio usuário, sincronizado pelo plano) e não ter um
 * "deny" individual do dono da org. O Usuário Master vê tudo (uso direto de
 * listMasterModules no painel).
 */
export async function listVisibleModules(): Promise<VisibleModule[]> {
  const userId = pb.authStore.record?.id
  if (!userId) return []

  // 1. Catálogo do próprio usuário (seed automático no primeiro load).
  let mine: MasterModule[] = []
  try {
    const records = await pb.collection('master_modules').getFullList({
      filter: `user = "${userId}"`,
      sort: 'sort_order,created',
    })
    mine = records.map((rec: any) => ({
      id: rec.id,
      user: rec.user,
      key: rec.key || '',
      title: rec.title || '',
      description: rec.description || '',
      badge: rec.badge || '',
      link: rec.link || '',
      category: (rec.category || 'sistema') as MasterModule['category'],
      enabled: Boolean(rec.enabled),
      sort_order: typeof rec.sort_order === 'number' ? rec.sort_order : 999,
      created: rec.created,
      updated: rec.updated,
    }))
  } catch (err) {
    console.warn('[master-modules] Falha ao carregar o catálogo do usuário:', err)
    return []
  }

  // 2. Denys individuais sobre este usuário (definidos pelo dono da org).
  const denied = new Set<string>()
  try {
    const perms = await pb.collection(PERMS).getFullList({
      filter: `user = "${userId}" && access = "deny"`,
    })
    for (const p of perms) denied.add(p.module_key)
  } catch {
    // Sem permissão de leitura ou vazio — segue sem denys.
  }

  // 3. Filtro final: ativo globalmente e não negado individualmente.
  return mine
    .filter((m) => m.enabled && !denied.has(m.key))
    .map((m) => ({ ...m, source: denied.has(m.key) ? 'permission' : 'global' }))
}
