import { pb } from '@/lib/client'
import type { ListResult } from 'pocketbase'

/**
 * Serviço de performance/uso dos módulos do Controle Global (Usuário Master).
 *
 * - master_module_usage: eventos de acesso (sem owner — o dono do acesso é
 *   resolvido via master_module_permissions owner,user,module_key).
 * - master_module_settings: settings por usuário, incluindo agendamento de
 *   relatórios automáticos (report_schedule/report_types/report_emails) e
 *   report_last_sent (dedupe do cron).
 * - Financeiro: master_plans.price × atribuições em user_plans.
 */

export interface ModuleUsageEvent {
  id: string
  user: string
  module_key: string
  action: string
  created: string
  expand?: { user?: { name?: string; email?: string } }
}

export interface ModuleUsageRankRow {
  moduleKey: string
  count: number
}

export interface ModuleUsageUserRow {
  userId: string
  name: string
  email: string
  count: number
}

export interface UsageSummary {
  total: number
  distinctUsers: number
  byModule: ModuleUsageRankRow[]
  byUser: ModuleUsageUserRow[]
  events: ModuleUsageEvent[]
}

export interface MasterReportSettings {
  report_schedule: 'off' | 'diaria' | 'semanal' | 'mensal'
  /** Tipos habilitados — 0143. Vazio = ['uso']. */
  report_types: string[]
  report_emails: string[]
  report_last_sent: string
}

const REPORT_TYPES = ['uso', 'alteracoes', 'financeiro', 'funil'] as const
export type MasterReportType = (typeof REPORT_TYPES)[number]

export const REPORT_TYPE_OPTIONS: Array<{
  value: MasterReportType
  label: string
  description: string
}> = [
  {
    value: 'uso',
    label: 'Uso dos módulos',
    description: 'Acessos e usuários ativos por módulo',
  },
  {
    value: 'alteracoes',
    label: 'Alterações da configuração',
    description: 'Logs de mudanças em módulos e permissões',
  },
  {
    value: 'financeiro',
    label: 'Financeiro por plano',
    description: 'Receita estimada (preço × assinantes) por plano',
  },
  {
    value: 'funil',
    label: 'Funil de vendas',
    description: 'Negócios criados pelos clientes, por etapa',
  },
]

export function isMasterReportType(v: unknown): v is MasterReportType {
  return typeof v === 'string' && (REPORT_TYPES as readonly string[]).includes(v)
}

export function normalizeReportTypes(raw: unknown): MasterReportType[] {
  if (!Array.isArray(raw)) return ['uso']
  const out: MasterReportType[] = []
  for (const item of raw) if (isMasterReportType(item) && !out.includes(item)) out.push(item)
  return out.length > 0 ? out : ['uso']
}

/** Clique em "Abrir módulo" no painel master OU acesso à página real do módulo (use-module-access-tracker). */
export async function trackModuleAccess(moduleKey: string, action = 'acesso'): Promise<void> {
  try {
    await pb.collection('master_module_usage').create({
      user: pb.authStore.record?.id,
      module_key: moduleKey,
      action,
    })
  } catch {
    // tracking é best-effort — nunca bloqueia a navegação
  }
}

export interface UsageFilters {
  moduleKey?: string
  userId?: string
  days?: number
  from?: Date
  to?: Date
}

function toIso(d: Date): string {
  return d.toISOString().replace('T', ' ').slice(0, 19) + 'Z'
}

function buildUsageFilter(filters: UsageFilters): string {
  const parts: string[] = []
  if (filters.moduleKey) parts.push(`module_key = '${filters.moduleKey.replace(/'/g, "''")}'`)
  if (filters.userId) parts.push(`user = '${filters.userId}'`)
  if (filters.from) parts.push(`created >= '${toIso(filters.from)}'`)
  if (filters.to) parts.push(`created <= '${toIso(filters.to)}'`)
  if (!filters.from && !filters.to && filters.days) {
    const from = new Date(Date.now() - filters.days * 864e5)
    parts.push(`created >= '${toIso(from)}'`)
  }
  return parts.length > 0 ? parts.join(' && ') : ''
}

async function fetchAllUsageEvents(filters: UsageFilters): Promise<ModuleUsageEvent[]> {
  const filter = buildUsageFilter(filters)
  const all: ModuleUsageEvent[] = []
  let page = 1
  for (;;) {
    const res: ListResult<ModuleUsageEvent> = await pb
      .collection('master_module_usage')
      .getList(page, 200, {
        filter,
        sort: '-created',
        expand: 'user',
      })
    all.push(...res.items)
    if (res.items.length < 200 || page >= 25) break
    page++
  }
  return all
}

/** Donos (masters) sob os quais o usuário atual aparece em master_module_permissions. */
async function fetchOwnerIdsForUser(userId: string): Promise<string[]> {
  const owners: string[] = []
  try {
    const res: ListResult<{ owner: string }> = await pb
      .collection('master_module_permissions')
      .getList(1, 200, { filter: `user = '${userId}'`, fields: 'owner' })
    for (const item of res.items) if (!owners.includes(item.owner)) owners.push(item.owner)
  } catch {
    // sem permissões concedidas — só o próprio usuário como dono
  }
  return owners
}

async function fetchUsageForOwner(
  ownerId: string,
  filters: UsageFilters,
): Promise<ModuleUsageEvent[]> {
  // master_module_usage não tem owner: cruza com as permissões concedidas
  // pelo dono para saber quem é "usuário gerenciado".
  const users = await fetchUsersUnderOwner(ownerId)
  const ids = new Set(users.map((u) => u.id))
  const all = await fetchAllUsageEvents(filters)
  return all.filter((e) => ids.has(e.user))
}

export interface ManagedUser {
  id: string
  name: string
  email: string
}

async function fetchUsersUnderOwner(ownerId: string): Promise<ManagedUser[]> {
  const users: ManagedUser[] = []
  try {
    const me = await pb
      .collection('users')
      .getOne<ManagedUser & { name?: string; email?: string }>(ownerId)
    users.push({ id: me.id, name: me.name || '', email: me.email || '' })
  } catch {
    // dono sem registro visível — segue só com permissões
  }
  try {
    const res: ListResult<{
      user: string
      expand?: { user?: { id?: string; name?: string; email?: string } }
    }> = await pb.collection('master_module_permissions').getList(1, 200, {
      filter: `owner = '${ownerId}'`,
      expand: 'user',
    })
    for (const item of res.items) {
      const u = item.expand?.user
      if (u && !users.some((x) => x.id === u.id)) {
        users.push({ id: u.id, name: u.name || '', email: u.email || '' })
      }
    }
  } catch {
    // sem permissões concedidas
  }
  return users
}

export function aggregateUsage(events: ModuleUsageEvent[]): UsageSummary {
  const byModule = new Map<string, number>()
  const byUser = new Map<string, { name: string; email: string; count: number }>()
  for (const ev of events) {
    byModule.set(ev.module_key, (byModule.get(ev.module_key) || 0) + 1)
    const prev = byUser.get(ev.user) || {
      name: ev.expand?.user?.name || '',
      email: ev.expand?.user?.email || '',
      count: 0,
    }
    prev.count += 1
    byUser.set(ev.user, prev)
  }
  const byUserRows: ModuleUsageUserRow[] = [...byUser.entries()]
    .map(([userId, v]) => ({ userId, name: v.name, email: v.email, count: v.count }))
    .sort((a, b) => b.count - a.count)
  return {
    total: events.length,
    distinctUsers: byUser.size,
    byModule: [...byModule.entries()]
      .map(([moduleKey, count]) => ({ moduleKey, count }))
      .sort((a, b) => b.count - a.count),
    byUser: byUserRows,
    events,
  }
}

export interface UsagePeriod {
  summary: UsageSummary
  days: number
}

/** Página principal: resumo de uso no período (padrão 30d). */
export async function fetchUsageSummary(
  filters: UsageFilters = { days: 30 },
): Promise<UsageSummary> {
  const me = pb.authStore.record?.id
  if (!me) throw new Error('Sessão expirada')
  const events = await fetchUsageForOwner(me, filters)
  return aggregateUsage(events)
}

/** Compara dois períodos (variação % do dashboard). */
export async function fetchUsageComparison(
  current: UsageFilters,
  previous: UsageFilters,
): Promise<{ current: number; previous: number; deltaPct: number | null }> {
  const me = pb.authStore.record?.id
  if (!me) throw new Error('Sessão expirada')
  const [cur, prev] = await Promise.all([
    fetchUsageForOwner(me, current),
    fetchUsageForOwner(me, previous),
  ])
  const deltaPct =
    prev.length === 0
      ? cur.length === 0
        ? 0
        : null
      : ((cur.length - prev.length) / prev.length) * 100
  return { current: cur.length, previous: prev.length, deltaPct }
}

// ---------------------------------------------------------------------------
// Financeiro: master_plans.price × atribuições em user_plans
// ---------------------------------------------------------------------------

export interface MasterPlanFinance {
  id: string
  name: string
  price: number
  assigned: number
  revenue: number
}

export interface MasterFinanceSummary {
  totalRevenue: number
  activePlans: number
  totalAssignments: number
  avgTicket: number
  plans: MasterPlanFinance[]
}

function emptyFinance(): MasterFinanceSummary {
  return {
    totalRevenue: 0,
    activePlans: 0,
    totalAssignments: 0,
    avgTicket: 0,
    plans: [],
  }
}

export async function fetchMasterFinance(): Promise<MasterFinanceSummary> {
  const me = pb.authStore.record?.id
  if (!me) throw new Error('Sessão expirada')

  const plans: Array<{ id: string; name: string; price: number }> = []
  try {
    const res: ListResult<{ id: string; name: string; price: number }> = await pb
      .collection('master_plans')
      .getList(1, 200, { filter: `owner = '${me}'`, sort: '-price' })
    for (const p of res.items) plans.push({ id: p.id, name: p.name, price: p.price || 0 })
  } catch {
    return emptyFinance()
  }

  const assignedByPlan = new Map<string, number>()
  try {
    const res: ListResult<{ plan: string; user: string }> = await pb
      .collection('user_plans')
      .getList(1, 500, { filter: `owner = '${me}'` })
    for (const a of res.items) {
      assignedByPlan.set(a.plan, (assignedByPlan.get(a.plan) || 0) + 1)
    }
  } catch {
    // sem atribuições — receita zero
  }

  let totalRevenue = 0
  let totalAssignments = 0
  const rows: MasterPlanFinance[] = plans.map((p) => {
    const assigned = assignedByPlan.get(p.id) || 0
    const revenue = p.price * assigned
    totalRevenue += revenue
    totalAssignments += assigned
    return { id: p.id, name: p.name, price: p.price, assigned, revenue }
  })

  return {
    totalRevenue,
    activePlans: plans.filter((p) => (assignedByPlan.get(p.id) || 0) > 0).length,
    totalAssignments,
    avgTicket: totalAssignments > 0 ? totalRevenue / totalAssignments : 0,
    plans: rows.sort((a, b) => b.revenue - a.revenue),
  }
}

// ---------------------------------------------------------------------------
// Settings de relatórios automáticos (card de configurações)
// ---------------------------------------------------------------------------

function defaultReportSettings(): MasterReportSettings {
  return {
    report_schedule: 'off',
    report_types: ['uso'],
    report_emails: [],
    report_last_sent: '',
  }
}

export async function fetchMyMasterReportSettings(): Promise<MasterReportSettings> {
  const me = pb.authStore.record?.id
  if (!me) throw new Error('Sessão expirada')
  const res = await pb.collection('master_module_settings').getList(1, 1, {
    filter: `user = '${me}'`,
  })
  const rec = res.items[0]
  if (!rec) return defaultReportSettings()
  return {
    report_schedule: (rec.report_schedule || 'off') as MasterReportSettings['report_schedule'],
    report_types: normalizeReportTypes(rec.report_types),
    report_emails: Array.isArray(rec.report_emails) ? rec.report_emails : [],
    report_last_sent: rec.report_last_sent || '',
  }
}

export async function saveMasterReportSettings(
  patch: Partial<MasterReportSettings>,
): Promise<MasterReportSettings> {
  const me = pb.authStore.record?.id
  if (!me) throw new Error('Sessão expirada')
  const res = await pb.collection('master_module_settings').getList(1, 1, {
    filter: `user = '${me}'`,
  })
  const rec = res.items[0]
  if (!rec) throw new Error('Configuração não encontrada — abra o painel master primeiro')
  const next = {
    report_schedule: patch.report_schedule ?? undefined,
    report_types: patch.report_types ? [...patch.report_types] : undefined,
    report_emails: patch.report_emails ? [...patch.report_emails] : undefined,
  }
  if (next.report_schedule === undefined) delete next.report_schedule
  if (next.report_types === undefined) delete next.report_types
  if (next.report_emails === undefined) delete next.report_emails
  await pb.collection('master_module_settings').update(rec.id, next)
  return fetchMyMasterReportSettings()
}

/** Lista usuários gerenciados pelo dono (para o select de filtros). */
export async function fetchManagedUsers(): Promise<ManagedUser[]> {
  const me = pb.authStore.record?.id
  if (!me) throw new Error('Sessão expirada')
  return fetchUsersUnderOwner(me)
}

// Re-export dos símbolos que vivem em master-module-settings.ts — os
// consumidores importam tudo de '@/services/master-module-usage'.
export {
  aggregateModuleUsage,
  aggregateClientUsage,
  exportClientUsageCsv,
  getMasterModuleSettings,
  loadExternalAnalytics,
  saveMasterModuleSettings,
  parseEmailList,
  REPORT_SCHEDULE_OPTIONS,
  EXTERNAL_ANALYTICS_TOOLS,
} from './master-module-settings'
export type { MasterModuleSettings, MasterModuleUsage } from './master-module-settings'
