import { pb } from '@/lib/client'

/**
 * Exports de settings/analytics externa/agregações usados pelo painel do
 * Usuário Master (MasterSettingsPanel, MasterModuleUsageDashboard,
 * MasterModuleNotifySettings). Re-exportados por master-module-usage.ts.
 */

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export interface MasterModuleUsage {
  id: string
  user: string
  module_key: string
  action: string
  created: string
  actor_name?: string
  user_email?: string
  expand?: { user?: { id: string; name?: string; email?: string } }
}

export interface MasterModuleSettings {
  id?: string
  module_access_notify?: boolean
  module_change_notify?: boolean
  plan_change_notify?: boolean
  report_schedule: string
  report_types: string[]
  report_emails: string[]
  change_alert_emails: string[]
  report_last_sent: string
  ga_measurement_id?: string
  meta_pixel_id?: string
  gtm_container_id?: string
  hotjar_site_id?: string
}

export const REPORT_SCHEDULE_OPTIONS: Array<{
  value: 'off' | 'diaria' | 'semanal' | 'mensal'
  label: string
}> = [
  { value: 'off', label: 'Desligado' },
  { value: 'diaria', label: 'Diária' },
  { value: 'semanal', label: 'Semanal' },
  { value: 'mensal', label: 'Mensal' },
]

export const EXTERNAL_ANALYTICS_TOOLS: Array<{
  key: 'ga_measurement_id' | 'meta_pixel_id' | 'gtm_container_id' | 'hotjar_site_id'
  label: string
  placeholder: string
  hint: string
}> = [
  {
    key: 'ga_measurement_id',
    label: 'Google Analytics 4 (Measurement ID)',
    placeholder: 'G-XXXXXXXXXX',
    hint: 'Injetado no app público para medir visitas (gtag.js).',
  },
  {
    key: 'meta_pixel_id',
    label: 'Meta Pixel (ID do pixel)',
    placeholder: '000000000000000',
    hint: 'Rastreia conversões em páginas do portal (fbq).',
  },
  {
    key: 'gtm_container_id',
    label: 'Google Tag Manager (Container ID)',
    placeholder: 'GTM-XXXXXXX',
    hint: 'Gerencia tags sem alterar o código do app.',
  },
  {
    key: 'hotjar_site_id',
    label: 'Hotjar (Site ID)',
    placeholder: '0000000',
    hint: 'Mapas de calor e gravações de sessão.',
  },
]

/** "a@b.com, c@d.com; e@f.com" → ['a@b.com','c@d.com','e@f.com']. */
export function parseEmailList(raw: string): string[] {
  if (!raw) return []
  const out: string[] = []
  for (const part of raw.split(/[,;\s]+/)) {
    const v = part.trim()
    if (v && v.includes('@') && v.includes('.') && !out.includes(v)) out.push(v)
  }
  return out
}

// ---------------------------------------------------------------------------
// Settings (master_module_settings) — get-or-create por usuário
// ---------------------------------------------------------------------------

const SETTINGS_FIELDS = [
  'module_access_notify',
  'module_change_notify',
  'plan_change_notify',
  'report_schedule',
  'report_types',
  'report_emails',
  'change_alert_emails',
  'report_last_sent',
  'ga_measurement_id',
  'meta_pixel_id',
  'gtm_container_id',
  'hotjar_site_id',
] as const

type SettingsPatch = Partial<Omit<MasterModuleSettings, 'id' | 'report_last_sent'>>

function normalizeSettings(rec: { id: string; [k: string]: unknown }): MasterModuleSettings {
  const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : [])
  return {
    id: rec.id,
    module_access_notify: rec.module_access_notify === true,
    module_change_notify: rec.module_change_notify !== false,
    plan_change_notify: rec.plan_change_notify !== false,
    report_schedule: (rec.report_schedule as string) || 'off',
    report_types: arr(rec.report_types),
    report_emails: arr(rec.report_emails),
    change_alert_emails: arr(rec.change_alert_emails),
    report_last_sent: (rec.report_last_sent as string) || '',
    ga_measurement_id: (rec.ga_measurement_id as string) || '',
    meta_pixel_id: (rec.meta_pixel_id as string) || '',
    gtm_container_id: (rec.gtm_container_id as string) || '',
    hotjar_site_id: (rec.hotjar_site_id as string) || '',
  }
}

/** Settings do usuário atual — cria o registro na primeira chamada. */
export async function getMasterModuleSettings(): Promise<MasterModuleSettings> {
  const me = pb.authStore.record?.id
  if (!me) throw new Error('Sessão expirada')
  const res = await pb.collection('master_module_settings').getList(1, 1, {
    filter: `user = '${me}'`,
  })
  if (res.items[0]) return normalizeSettings(res.items[0] as unknown as { id: string })
  const created = await pb.collection('master_module_settings').create({
    user: me,
    module_access_notify: false,
    module_change_notify: true,
    plan_change_notify: true,
    report_schedule: 'off',
    report_types: ['uso'],
    report_emails: [],
    change_alert_emails: [],
  })
  return normalizeSettings(created as unknown as { id: string })
}

/** Salva (parcial) as settings do usuário atual — faz upsert do registro. */
export async function saveMasterModuleSettings(
  patch: SettingsPatch,
): Promise<MasterModuleSettings> {
  const me = pb.authStore.record?.id
  if (!me) throw new Error('Sessão expirada')
  const res = await pb.collection('master_module_settings').getList(1, 1, {
    filter: `user = '${me}'`,
  })
  const data: Record<string, unknown> = {}
  for (const key of SETTINGS_FIELDS) {
    if (patch[key] !== undefined) data[key] = patch[key]
  }
  let saved: { id: string }
  if (res.items[0]) {
    saved = (await pb
      .collection('master_module_settings')
      .update(res.items[0].id, data)) as unknown as { id: string }
  } else {
    saved = (await pb.collection('master_module_settings').create({
      user: me,
      ...data,
    })) as unknown as { id: string }
  }
  return getMasterModuleSettings().catch(() => normalizeSettings(saved))
}

// ---------------------------------------------------------------------------
// Analytics externas por ID (sem OAuth): injeta os snippets no <head>
// ---------------------------------------------------------------------------

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
    fbq?: (...args: unknown[]) => void
    hj?: (...args: unknown[]) => void
  }
}

function injectScript(id: string, src: string, inline?: string): void {
  if (document.getElementById(id)) return
  const el = document.createElement('script')
  el.id = id
  el.async = true
  if (src) el.src = src
  if (inline) el.textContent = inline
  document.head.appendChild(el)
}

/**
 * Aplica os IDs de analytics salvos nas settings — injeta gtag.js (GA4),
 * Meta Pixel, GTM e Hotjar no <head>. Sem ID configurado, nada é injetado.
 */
export function loadExternalAnalytics(settings: MasterModuleSettings | null): void {
  if (!settings || typeof document === 'undefined') return

  const gaId = (settings.ga_measurement_id || '').trim()
  if (gaId && /^G-[A-Z0-9]+$/i.test(gaId)) {
    injectScript(
      'mv-ga4-src',
      `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`,
    )
    if (!document.getElementById('mv-ga4-init')) {
      window.dataLayer = window.dataLayer || []
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args)
      }
      window.gtag('js', new Date())
      window.gtag('config', gaId)
      const init = document.createElement('script')
      init.id = 'mv-ga4-init'
      init.textContent = ''
      document.head.appendChild(init)
    }
  }

  const gtmId = (settings.gtm_container_id || '').trim()
  if (gtmId && /^GTM-[A-Z0-9]+$/i.test(gtmId)) {
    window.dataLayer = window.dataLayer || []
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
    injectScript(
      'mv-gtm',
      `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`,
    )
  }

  const metaId = (settings.meta_pixel_id || '').trim()
  if (metaId && /^\d{6,20}$/.test(metaId)) {
    if (!document.getElementById('mv-meta-pixel')) {
      window.fbq =
        window.fbq ||
        function (...args: unknown[]) {
          // fila padrão do pixel — os comandos são processados pelo script remoto
          ;(window as unknown as { fbqQueue?: unknown[][] }).fbqQueue =
            (window as unknown as { fbqQueue?: unknown[][] }).fbqQueue || []
          ;(window as unknown as { fbqQueue: unknown[][] }).fbqQueue.push(args)
        }
      injectScript('mv-meta-pixel', `https://connect.facebook.net/en_US/fbevents.js`)
    }
  }

  const hjId = (settings.hotjar_site_id || '').trim()
  if (hjId && /^\d{4,12}$/.test(hjId)) {
    injectScript('mv-hotjar', `https://static.hotjar.com/c/hotjar-${encodeURIComponent(hjId)}.js`)
  }
}

// ---------------------------------------------------------------------------
// Agregações do dashboard de performance
// ---------------------------------------------------------------------------

export interface ModuleUsageAggregateRow {
  module_key: string
  total: number
  users: Set<string>
  /** Data ISO do último acesso no período. */
  last: string
}

/**
 * Ranking por módulo a partir dos eventos filtrados: total, usuários
 * distintos e último acesso. Ordena por total desc.
 */
export function aggregateModuleUsage(
  events: Array<Pick<MasterModuleUsage, 'module_key' | 'user' | 'created'>>,
): ModuleUsageAggregateRow[] {
  const byModule = new Map<string, ModuleUsageAggregateRow>()
  for (const ev of events) {
    const key = ev.module_key || '(sem módulo)'
    let row = byModule.get(key)
    if (!row) {
      row = { module_key: key, total: 0, users: new Set<string>(), last: '' }
      byModule.set(key, row)
    }
    row.total += 1
    row.users.add(ev.user)
    if (ev.created && ev.created > row.last) row.last = ev.created
  }
  return [...byModule.values()].sort((a, b) => b.total - a.total)
}

export interface ClientUsageRow {
  user: string
  name: string
  email: string
  total: number
  last: string
  /** Mapa módulo → nº de acessos. */
  modules: Map<string, number>
}

/** Agregado por cliente/usuário (aba "Por cliente"). Ordena por total desc. */
export function aggregateClientUsage(
  events: Array<
    Pick<MasterModuleUsage, 'module_key' | 'user' | 'created'> &
      Partial<Pick<MasterModuleUsage, 'actor_name' | 'user_email' | 'expand'>>
  >,
): ClientUsageRow[] {
  const byUser = new Map<string, ClientUsageRow>()
  for (const ev of events) {
    const uid = ev.expand?.user?.id || ev.user || '—'
    let row = byUser.get(uid)
    if (!row) {
      row = {
        user: uid,
        name: ev.expand?.user?.name || ev.actor_name || '',
        email: ev.expand?.user?.email || ev.user_email || '',
        total: 0,
        last: '',
        modules: new Map(),
      }
      byUser.set(uid, row)
    }
    row.total += 1
    const key = ev.module_key || '(sem módulo)'
    row.modules.set(key, (row.modules.get(key) || 0) + 1)
    if (ev.created && ev.created > row.last) row.last = ev.created
  }
  return [...byUser.values()].sort((a, b) => b.total - a.total)
}

/** Escapa valor para CSV (aspas duplas). */
function csvCell(value: string | number): string {
  const s = String(value ?? '')
  return /["\n,;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * Exporta linhas (chave → valor) como CSV com BOM (Excel pt-BR) e baixa
 * via blob. Best-effort: loga no console em caso de falha.
 */
export function exportClientUsageCsv(
  rows: Array<Record<string, string | number>>,
  filename: string,
): void {
  try {
    if (rows.length === 0) return
    const headers = Object.keys(rows[0])
    const lines = [headers.join(',')]
    for (const row of rows) lines.push(headers.map((h) => csvCell(row[h])).join(','))
    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename || 'export.csv'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  } catch (err) {
    console.warn('[exportClientUsageCsv] falha ao exportar:', err)
  }
}
