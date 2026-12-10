import { pb } from '@/lib/pocketbase/client'

/**
 * Agendamento de publicações editoriais do Labs (/app/labs).
 *
 * Backend: hook labs_schedule.js — rotas já deployadas com $apis.requireAuth()
 * e checagem de admin server-side:
 *   GET  /backend/v1/labs/schedule          -> { items: LabsScheduleItem[] }
 *   POST /backend/v1/labs/schedule          -> cria/atualiza (upsert por id)
 *   POST /backend/v1/labs/schedule/update   -> edita data/hora/redes/recorrência/lembrete
 *   POST /backend/v1/labs/schedule/delete   -> remove (cancela)
 *   GET  /backend/v1/labs/gcal/sync         -> sync de volta do Google Calendar (labs_gcal_sync.js)
 *   GET  /backend/v1/labs/outlook/sync      -> sync de volta do Outlook Calendar (labs_outlook_sync.js)
 *
 * Coleção labs_publication_schedule (migrations 0197/0199/0200): relação user
 * obrigatória, campos section/item_id/title/url/scheduled_at/status/
 * auto_share/networks/recurrence/published_at/auto_shared_at/gcal_event_id/
 * gcal_status/reminder_minutes/reminder_sent_at/outlook_event_id/outlook_status.
 * O cron do hook publica vencidos a cada 5 min, cria o evento no Google
 * Calendar e no Outlook Calendar do dono (owner mode) e dispara lembretes;
 * falha de auto-share/gcal/outlook nunca quebra a publicação.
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
  outlookStatus: string
  outlookEventId: string
  reminderMinutes: number
  reminderSentAt: string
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
  /** Minutos antes da publicação: 0 = sem lembrete, 15, 60 ou 1440. */
  reminderMinutes?: number
}

/** Evento sincronizado DE VOLTA do Google Calendar do dono (labs_gcal_events). */
export interface LabsGcalEvent {
  id: string
  gcalEventId: string
  summary: string
  startAt: string
  endAt: string
  htmlLink: string
}

/** Evento sincronizado DE VOLTA do Outlook Calendar do dono (labs_outlook_events). */
export interface LabsOutlookEvent {
  id: string
  outlookEventId: string
  subject: string
  startAt: string
  endAt: string
  webLink: string
}

/** Redes alvo do auto-share (rastro gravado pelo cron; envio real é externo). */
export const LABS_SHARE_NETWORKS = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'x', label: 'X (Twitter)' },
  { value: 'whatsapp', label: 'WhatsApp' },
] as const

/** Opções do select de lembrete do LabsScheduleDialog. */
export const LABS_REMINDER_OPTIONS = [
  { value: 0, label: 'Nenhum' },
  { value: 15, label: '15 min antes' },
  { value: 60, label: '1 h antes' },
  { value: 1440, label: '1 dia antes' },
] as const

/** Máximo de minutos de lembrete aceito (14 dias). */
export const LABS_REMINDER_MAX_MINUTES = 20160

const NETWORKS_ALLOWED: string[] = LABS_SHARE_NETWORKS.map((n) => n.value)
const RECURRENCE_ALLOWED = ['none', 'weekly', 'monthly']

/**
 * Valida minutos de lembrete personalizados: inteiro entre 0 e 20160 (14 dias).
 * Devolve mensagem de erro em pt-BR ou null quando válido.
 */
export function validateReminderMinutes(value: number): string | null {
  if (typeof value !== 'number' || !isFinite(value)) {
    return 'Digite um número de minutos válido.'
  }
  if (value < 0 || value > LABS_REMINDER_MAX_MINUTES) {
    return 'O lembrete deve ficar entre 0 e 20160 minutos (14 dias).'
  }
  if (!Number.isInteger(value)) {
    return 'Use minutos inteiros (sem vírgula).'
  }
  return null
}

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
  reminderMinutes:
    typeof input.reminderMinutes === 'number' &&
    isFinite(input.reminderMinutes) &&
    input.reminderMinutes >= 0 &&
    input.reminderMinutes <= LABS_REMINDER_MAX_MINUTES
      ? Math.floor(input.reminderMinutes)
      : 0,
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
    outlookStatus: String(it.outlookStatus || ''),
    outlookEventId: String(it.outlookEventId || ''),
    reminderMinutes: typeof it.reminderMinutes === 'number' ? it.reminderMinutes : 0,
    reminderSentAt: String(it.reminderSentAt || ''),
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
 * Edita um agendamento existente: data/hora, redes de auto-share, recorrência
 * e lembrete. Título/section/item não mudam (são do item editorial).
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

/**
 * Sincroniza os eventos DE VOLTA do Google Calendar do dono (owner mode via
 * hook labs_gcal_sync.js, upsert em labs_gcal_events por gcal_event_id).
 * Nunca lança: devolve success=false + erro para a aba mostrar o estado.
 */
export async function syncLabsGcal(): Promise<{
  success: boolean
  synced: number
  items: LabsGcalEvent[]
  error?: string
}> {
  try {
    const res = await pb.send<{
      success: boolean
      synced?: number
      items?: LabsGcalEvent[]
      error?: string
    }>('/backend/v1/labs/gcal/sync', { method: 'GET' })
    return {
      success: res.success === true,
      synced: typeof res.synced === 'number' ? res.synced : 0,
      items: Array.isArray(res.items) ? res.items : [],
      error: typeof res.error === 'string' ? res.error : undefined,
    }
  } catch (err) {
    return {
      success: false,
      synced: 0,
      items: [],
      error: err instanceof Error ? err.message : 'Falha ao sincronizar o Google Calendar.',
    }
  }
}

/**
 * Sincroniza os eventos DE VOLTA do Outlook Calendar do dono (owner mode via
 * hook labs_outlook_sync.js, upsert em labs_outlook_events por
 * outlook_event_id). Nunca lança: devolve success=false + erro para a aba.
 */
export async function syncLabsOutlook(): Promise<{
  success: boolean
  synced: number
  items: LabsOutlookEvent[]
  error?: string
}> {
  try {
    const res = await pb.send<{
      success: boolean
      synced?: number
      items?: LabsOutlookEvent[]
      error?: string
    }>('/backend/v1/labs/outlook/sync', { method: 'GET' })
    return {
      success: res.success === true,
      synced: typeof res.synced === 'number' ? res.synced : 0,
      items: Array.isArray(res.items) ? res.items : [],
      error: typeof res.error === 'string' ? res.error : undefined,
    }
  } catch (err) {
    return {
      success: false,
      synced: 0,
      items: [],
      error: err instanceof Error ? err.message : 'Falha ao sincronizar o Outlook Calendar.',
    }
  }
}
