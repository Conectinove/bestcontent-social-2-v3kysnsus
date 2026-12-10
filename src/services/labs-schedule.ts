import { pb } from '@/lib/pocketbase/client'

/**
 * Agendamento de publicações editoriais do Labs (/app/labs).
 *
 * Backend: hook labs_schedule.js — rotas já deployadas com $apis.requireAuth()
 * e checagem de admin server-side:
 *   GET  /backend/v1/labs/schedule          -> { items: LabsScheduleItem[] }
 *   POST /backend/v1/labs/schedule          -> cria/atualiza (upsert por id)
 *   POST /backend/v1/labs/schedule/update   -> edita data/hora/redes/recorrência
 *   POST /backend/v1/labs/schedule/delete   -> remove (cancela)
 *
 * Coleção labs_publication_schedule (migrations 0197/0199): relação user
 * obrigatória, campos section/item_id/title/url/scheduled_at/status/
 * auto_share/networks/recurrence/published_at/auto_shared_at/gcal_event_id/
 * gcal_status. O cron do hook publica vencidos a cada 5 min e cria o evento
 * no Google Calendar do dono (owner mode); falha de auto-share/gcal nunca
 * quebra a publicação.
 */

export interface LabsScheduleItem {
  id: string
  section: string
  itemId: string
  title: string
  url: string
  scheduledAt: string
  status: string
  autoShare: boolean
  networks: string[]
  recurrence: string
  gcalStatus: string
  gcalEventId: string
  publishedAt: string
  autoSharedAt: string
  created: string
  updated: string
}

export interface LabsScheduleInput {
  id?: string
  section: string
  itemId?: string
  title: string
  url?: string
  /** ISO string ou datetime-local ("2026-02-20T14:30"). */
  scheduledAt: string
  autoShare?: boolean
  networks?: string[]
  recurrence?: 'none' | 'weekly' | 'monthly'
}

/** Redes alvo do auto-share (rastro gravado pelo cron; envio real é externo). */
export const LABS_SHARE_NETWORKS = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'x', label: 'X (Twitter)' },
  { value: 'whatsapp', label: 'WhatsApp' },
] as const

const NETWORKS_ALLOWED: string[] = LABS_SHARE_NETWORKS.map((n) => n.value)
const RECURRENCE_ALLOWED = ['none', 'weekly', 'monthly']

const sanitizeInput = (input: LabsScheduleInput) => ({
  id: input.id || undefined,
  section: String(input.section || '').slice(0, 100),
  itemId: String(input.itemId || '').slice(0, 200),
  title: String(input.title || '').slice(0, 2000),
  url: String(input.url || '').slice(0, 2000),
  scheduledAt: input.scheduledAt,
  autoShare: input.autoShare === true,
  networks: Array.isArray(input.networks)
    ? input.networks.filter((n) => NETWORKS_ALLOWED.includes(n)).slice(0, 10)
    : [],
  recurrence: RECURRENCE_ALLOWED.includes(String(input.recurrence || 'none'))
    ? String(input.recurrence)
    : 'none',
})

/** Lista os agendamentos do admin autenticado (máx. 300, ordenados por data). */
export async function listLabsSchedule(): Promise<LabsScheduleItem[]> {
  const res = await pb.send<{ success: boolean; items?: LabsScheduleItem[] }>(
    '/backend/v1/labs/schedule',
    { method: 'GET' },
  )
  const items = Array.isArray(res.items) ? res.items : []
  // Cópia defensiva por lista de campos (nunca espalhar JSON de fora).
  return items.slice(0, 300).map((it) => ({
    id: String(it.id || ''),
    section: String(it.section || ''),
    itemId: String(it.itemId || ''),
    title: String(it.title || ''),
    url: String(it.url || ''),
    scheduledAt: String(it.scheduledAt || ''),
    status: String(it.status || 'scheduled'),
    autoShare: it.autoShare === true,
    networks: Array.isArray(it.networks) ? it.networks.map((n) => String(n)).slice(0, 10) : [],
    recurrence: ['none', 'weekly', 'monthly'].includes(String(it.recurrence))
      ? String(it.recurrence)
      : 'none',
    gcalStatus: String(it.gcalStatus || ''),
    gcalEventId: String(it.gcalEventId || ''),
    publishedAt: String(it.publishedAt || ''),
    autoSharedAt: String(it.autoSharedAt || ''),
    created: String(it.created || ''),
    updated: String(it.updated || ''),
  }))
}

/** Cria (ou atualiza, com id) um agendamento de publicação editorial. */
export async function createLabsSchedule(
  input: LabsScheduleInput,
): Promise<{ success: boolean; item?: LabsScheduleItem }> {
  if (!input.scheduledAt || isNaN(Date.parse(input.scheduledAt))) {
    throw new Error('Informe uma data/hora futura válida.')
  }
  const res = await pb.send<{ success: boolean; item?: LabsScheduleItem }>(
    '/backend/v1/labs/schedule',
    {
      method: 'POST',
      body: sanitizeInput(input),
    },
  )
  return { success: res.success === true, item: res.item }
}

/**
 * Edita um agendamento existente: data/hora, redes de auto-share e
 * recorrência. Título/section/item não mudam (são do item editorial).
 */
export async function updateLabsSchedule(
  input: LabsScheduleInput & { id: string },
): Promise<{ success: boolean; item?: LabsScheduleItem; rescheduled?: boolean }> {
  if (!input.id) throw new Error('Agendamento sem id para editar.')
  if (!input.scheduledAt || isNaN(Date.parse(input.scheduledAt))) {
    throw new Error('Informe uma data/hora válida.')
  }
  const res = await pb.send<{
    success: boolean
    item?: LabsScheduleItem
    rescheduled?: boolean
  }>('/backend/v1/labs/schedule/update', {
    method: 'POST',
    body: sanitizeInput(input),
  })
  return { success: res.success === true, item: res.item, rescheduled: res.rescheduled === true }
}

/** Cancela (remove) um agendamento do Labs. */
export async function cancelLabsSchedule(id: string): Promise<boolean> {
  if (!id) return false
  const res = await pb.send<{ success: boolean }>('/backend/v1/labs/schedule/delete', {
    method: 'POST',
    body: { id },
  })
  return res.success === true
}
