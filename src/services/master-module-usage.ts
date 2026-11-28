// Serviço de rastreamento/integrações do Controle Global (0.0.334).
// Eventos de uso de módulos (master_module_usage), configurações do master
// (master_module_settings) e integração com analytics externa.
import { pb } from '@/lib/pocketbase/client'

export interface MasterModuleUsage {
  id: string
  user: string
  module_key: string
  action: string
  actor_name?: string
  created?: string
  expand?: { user?: { id: string; name?: string; email?: string } }
}

export interface MasterModuleSettings {
  id?: string
  user?: string
  module_access_notify?: boolean
  ga_measurement_id?: string
  created?: string
  updated?: string
}

const SETTINGS_COLLECTION = 'master_module_settings'
const USAGE_COLLECTION = 'master_module_usage'

/** Grava um evento de uso (access/open) de módulo para o usuário logado. */
export async function trackModuleAccess(moduleKey: string, action = 'open'): Promise<void> {
  const userId = pb.authStore.record?.id
  if (!userId || !moduleKey) return
  try {
    await pb.collection(USAGE_COLLECTION).create({
      user: userId,
      module_key: moduleKey,
      action,
      actor_name: pb.authStore.record?.name || '',
    })
  } catch (err) {
    console.warn('[ModuleUsage] Falha ao gravar evento de uso:', err)
  }
}

/** Registra o acesso de vários módulos de uma vez (abertura do painel). */
export async function trackModuleAccessBatch(moduleKeys: string[], action = 'open'): Promise<void> {
  const userId = pb.authStore.record?.id
  if (!userId || moduleKeys.length === 0) return
  try {
    await Promise.all(
      moduleKeys.map((key) =>
        pb.collection(USAGE_COLLECTION).create({
          user: userId,
          module_key: key,
          action,
          actor_name: pb.authStore.record?.name || '',
        }),
      ),
    )
  } catch (err) {
    console.warn('[ModuleUsage] Falha ao gravar eventos de uso:', err)
  }
}

/** Lê (ou auto-semeia) as configurações do master: notify + analytics externa. */
export async function getMasterModuleSettings(): Promise<MasterModuleSettings> {
  const userId = pb.authStore.record?.id
  if (!userId) return { module_access_notify: false, ga_measurement_id: '' }
  try {
    const existing = await pb
      .collection(SETTINGS_COLLECTION)
      .getFullList<MasterModuleSettings>({ filter: `user = "${userId}"`, limit: 1 })
    if (existing.length > 0) return existing[0]
    // Auto-semeia (mesmo padrão do catálogo master_modules por usuário).
    return await pb.collection(SETTINGS_COLLECTION).create({
      user: userId,
      module_access_notify: false,
      ga_measurement_id: '',
    })
  } catch (err) {
    console.warn('[MasterModuleSettings] Erro ao ler/semear:', err)
    return { module_access_notify: false, ga_measurement_id: '' }
  }
}

export async function saveMasterModuleSettings(
  data: Partial<MasterModuleSettings>,
): Promise<MasterModuleSettings> {
  const userId = pb.authStore.record?.id
  const current = await getMasterModuleSettings()
  const payload = {
    user: userId,
    module_access_notify: data.module_access_notify ?? current.module_access_notify ?? false,
    ga_measurement_id: data.ga_measurement_id ?? current.ga_measurement_id ?? '',
  }
  if (current.id) {
    return pb.collection(SETTINGS_COLLECTION).update(current.id, payload)
  }
  return pb.collection(SETTINGS_COLLECTION).create(payload)
}

/**
 * Integração com analytics externa: carrega o gtag.js do Google na página
 * quando existe um Measurement ID configurado (configuração do master).
 */
export function loadExternalAnalytics(measurementId?: string | null): void {
  if (!measurementId) return
  const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }
  if (w.gtag) return // já carregado
  try {
    const script = document.createElement('script')
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`
    document.head.appendChild(script)
    w.dataLayer = w.dataLayer || []
    w.gtag = function gtag(...args: unknown[]) {
      w.dataLayer!.push(args)
    }
    w.gtag('js', new Date())
    w.gtag('config', measurementId)
  } catch (err) {
    console.warn('[ExternalAnalytics] Falha ao carregar gtag:', err)
  }
}

/** Agrupa eventos de uso por módulo, com totais e usuários distintos. */
export function aggregateModuleUsage(events: MasterModuleUsage[]) {
  const byModule = new Map<
    string,
    { module_key: string; total: number; users: Set<string>; last: string }
  >()
  for (const ev of events) {
    const key = ev.module_key || '(sem módulo)'
    const entry = byModule.get(key) || {
      module_key: key,
      total: 0,
      users: new Set<string>(),
      last: '',
    }
    entry.total += 1
    const uid = ev.expand?.user?.id || ev.user
    if (uid) entry.users.add(uid)
    if (ev.created && ev.created > entry.last) entry.last = ev.created
    byModule.set(key, entry)
  }
  return Array.from(byModule.values()).sort((a, b) => b.total - a.total)
}

/** Exporta uma lista de acessos em CSV (precedente: members-csv). */
export function exportUsageCsv(
  rows: Array<{ usuario: string; email?: string; modulo: string; acao: string; data: string }>,
  filename = 'relatorio-uso-modulos.csv',
): void {
  const header = 'Usuario,Email,Modulo,Acao,Data\n'
  const body = rows
    .map((r) =>
      [r.usuario, r.email || '', r.modulo, r.acao, r.data]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(','),
    )
    .join('\n')
  const blob = new Blob(['\ufeff' + header + body], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}
