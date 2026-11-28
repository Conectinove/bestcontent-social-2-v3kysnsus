// Serviço de rastreamento/integrações do Controle Global (0.0.336).
// Eventos de uso de módulos (master_module_usage), configurações do master
// (master_module_settings: toggles de notificação + analytics externas) e
// relatórios agregados (por módulo e por cliente/usuário, com CSV com BOM).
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
  module_change_notify?: boolean
  plan_change_notify?: boolean
  ga_measurement_id?: string
  meta_pixel_id?: string
  gtm_container_id?: string
  hotjar_site_id?: string
  /** Relatórios automáticos: 'off' | 'diaria' | 'semanal' | 'mensal' (0142). */
  report_schedule?: string
  /** Destinatários do relatório automático (json array). */
  report_emails?: string[]
  /** Emails que também recebem alertas de alteração de módulo/permissão (0142). */
  change_alert_emails?: string[]
  /** Último envio do relatório automático (preenchido pelo cron server-side). */
  report_last_sent?: string
  created?: string
  updated?: string
}

/** Frequências aceitas para o relatório automático de uso. */
export const REPORT_SCHEDULE_OPTIONS = [
  { value: 'off', label: 'Desligado' },
  { value: 'diaria', label: 'Diária' },
  { value: 'semanal', label: 'Semanal' },
  { value: 'mensal', label: 'Mensal' },
] as const

/** Normaliza json/objeto/whatever para uma lista de emails válidos. */
export function parseEmailList(raw: unknown): string[] {
  let list: unknown[] = []
  if (Array.isArray(raw)) list = raw
  else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) list = parsed
      else list = raw.split(/[;,\s]+/)
    } catch {
      list = raw.split(/[;,\s]+/)
    }
  }
  return list
    .map((v) => String(v ?? '').trim())
    .filter((v) => v && v.includes('@') && v.includes('.'))
}

/** Ferramentas de analytics externas por ID (sem OAuth, padrão aceito). */
export const EXTERNAL_ANALYTICS_TOOLS = [
  {
    key: 'ga_measurement_id',
    label: 'Google Analytics 4',
    placeholder: 'G-XXXXXXXXXX',
    hint: 'Measurement ID do GA4 (gtag.js).',
  },
  {
    key: 'meta_pixel_id',
    label: 'Meta Pixel (Facebook/Instagram)',
    placeholder: '1234567890123456',
    hint: 'ID do Pixel da Meta (fbevents.js).',
  },
  {
    key: 'gtm_container_id',
    label: 'Google Tag Manager',
    placeholder: 'GTM-XXXXXXX',
    hint: 'ID do contêiner do GTM (gtm.js).',
  },
  {
    key: 'hotjar_site_id',
    label: 'Hotjar',
    placeholder: '1234567',
    hint: 'Site ID do Hotjar (hj tracking).',
  },
] as const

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
  if (!userId) return { module_access_notify: false }
  try {
    const existing = await pb
      .collection(SETTINGS_COLLECTION)
      .getFullList<MasterModuleSettings>({ filter: `user = "${userId}"`, limit: 1 })
    if (existing.length > 0) {
      const s = existing[0]
      return {
        ...s,
        report_emails: parseEmailList(s.report_emails),
        change_alert_emails: parseEmailList(s.change_alert_emails),
      }
    }
    // Auto-semeia (mesmo padrão do catálogo master_modules por usuário).
    return await pb.collection(SETTINGS_COLLECTION).create({
      user: userId,
      module_access_notify: false,
      module_change_notify: true,
      plan_change_notify: true,
      ga_measurement_id: '',
      meta_pixel_id: '',
      gtm_container_id: '',
      hotjar_site_id: '',
      report_schedule: 'off',
      report_emails: [],
      change_alert_emails: [],
    })
  } catch (err) {
    console.warn('[MasterModuleSettings] Erro ao ler/semear:', err)
    return { module_access_notify: false }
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
    module_change_notify: data.module_change_notify ?? current.module_change_notify ?? true,
    plan_change_notify: data.plan_change_notify ?? current.plan_change_notify ?? true,
    ga_measurement_id: data.ga_measurement_id ?? current.ga_measurement_id ?? '',
    meta_pixel_id: data.meta_pixel_id ?? current.meta_pixel_id ?? '',
    gtm_container_id: data.gtm_container_id ?? current.gtm_container_id ?? '',
    hotjar_site_id: data.hotjar_site_id ?? current.hotjar_site_id ?? '',
    report_schedule: data.report_schedule ?? current.report_schedule ?? 'off',
    // json array no banco: sempre serializa lista normalizada.
    report_emails: parseEmailList(data.report_emails ?? current.report_emails ?? []),
    change_alert_emails: parseEmailList(
      data.change_alert_emails ?? current.change_alert_emails ?? [],
    ),
  }
  if (current.id) {
    return pb.collection(SETTINGS_COLLECTION).update(current.id, payload)
  }
  return pb.collection(SETTINGS_COLLECTION).create(payload)
}

/**
 * Integrações com analytics externas por ID (sem OAuth). Carrega o snippet
 * de cada ferramenta configurada (configuração do master em
 * master_module_settings): GA4 (gtag.js), Meta Pixel (fbevents.js), GTM
 * (gtm.js) e Hotjar (hj tracking).
 */
export function loadExternalAnalytics(settings?: Partial<MasterModuleSettings> | null): void {
  if (!settings) return
  try {
    const ga = (settings.ga_measurement_id || '').trim()
    if (ga) {
      const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }
      if (!w.gtag) {
        const script = document.createElement('script')
        script.async = true
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga)}`
        document.head.appendChild(script)
        w.dataLayer = w.dataLayer || []
        w.gtag = function gtag(...args: unknown[]) {
          w.dataLayer!.push(args)
        }
        w.gtag('js', new Date())
      }
      w.gtag!('config', ga)
    }

    const pixel = (settings.meta_pixel_id || '').trim()
    if (pixel) {
      const w = window as unknown as {
        fbq?: ((...args: unknown[]) => void) & { queue?: unknown[] }
      }
      if (!w.fbq) {
        const script = document.createElement('script')
        script.async = true
        script.src = 'https://connect.facebook.net/en_US/fbevents.js'
        document.head.appendChild(script)
        const queue: unknown[][] = []
        const fbq = function fbq(...args: unknown[]) {
          queue.push(args)
        } as ((...args: unknown[]) => void) & { queue?: unknown[][] }
        fbq.queue = queue
        w.fbq = fbq as typeof w.fbq
        w.fbq!('init', pixel)
        w.fbq!('track', 'PageView')
      }
    }

    const gtm = (settings.gtm_container_id || '').trim()
    if (gtm) {
      const w = window as unknown as { dataLayer?: unknown[] }
      if (!(w.dataLayer && w.dataLayer.some((e) => e === 'gtm.start'))) {
        w.dataLayer = w.dataLayer || []
        w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
        const script = document.createElement('script')
        script.async = true
        script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`
        document.head.appendChild(script)
      }
    }

    const hotjar = (settings.hotjar_site_id || '').trim()
    if (hotjar) {
      const w = window as unknown as {
        hj?: ((...args: unknown[]) => void) & { q?: unknown[][] }
        _hjSettings?: { hjid: string; hjsv: number }
      }
      if (!w.hj) {
        type HotjarFn = ((...args: unknown[]) => void) & { q?: unknown[][] }
        const hj: HotjarFn = (...args: unknown[]) => {
          hj.q = hj.q || []
          hj.q.push(args)
        }
        w.hj = hj
        w._hjSettings = { hjid: hotjar, hjsv: 6 }
        const script = document.createElement('script')
        script.async = true
        script.src = 'https://static.hotjar.com/c/hotjar-' + hotjar + '.js?sv=6'
        document.head.appendChild(script)
      }
    }
  } catch (err) {
    console.warn('[ExternalAnalytics] Falha ao carregar snippets:', err)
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

/** Agrupa eventos de uso por CLIENTE/USUÁRIO: quais módulos e quantos acessos. */
export function aggregateClientUsage(events: MasterModuleUsage[]) {
  const byUser = new Map<
    string,
    {
      user: string
      name: string
      email: string
      total: number
      modules: Map<string, number>
      last: string
    }
  >()
  for (const ev of events) {
    const uid = ev.expand?.user?.id || ev.user || '(sem usuário)'
    const entry = byUser.get(uid) || {
      user: uid,
      name: ev.expand?.user?.name || ev.actor_name || '',
      email: ev.expand?.user?.email || '',
      total: 0,
      modules: new Map<string, number>(),
      last: '',
    }
    if (!entry.name && (ev.expand?.user?.name || ev.actor_name)) {
      entry.name = ev.expand?.user?.name || ev.actor_name || ''
    }
    if (!entry.email && ev.expand?.user?.email) entry.email = ev.expand.user.email
    entry.total += 1
    const key = ev.module_key || '(sem módulo)'
    entry.modules.set(key, (entry.modules.get(key) || 0) + 1)
    if (ev.created && ev.created > entry.last) entry.last = ev.created
    byUser.set(uid, entry)
  }
  return Array.from(byUser.values()).sort((a, b) => b.total - a.total)
}

/** Exporta uma lista de acessos em CSV com BOM (precedente: members-csv). */
function downloadCsv(header: string, rows: string[][], filename: string): void {
  const body = rows
    .map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n')
  const blob = new Blob(['\ufeff' + header + body], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}

/** CSV do relatório por cliente/usuário (um módulo por linha, com total). */
export function exportClientUsageCsv(
  rows: Array<{ usuario: string; email?: string; modulo: string; acessos: number; ultimo: string }>,
  filename = 'relatorio-uso-por-cliente.csv',
): void {
  downloadCsv(
    'Usuario,Email,Modulo,Acessos,Ultimo acesso\n',
    rows.map((r) => [r.usuario, r.email || '', r.modulo, String(r.acessos), r.ultimo]),
    filename,
  )
}
