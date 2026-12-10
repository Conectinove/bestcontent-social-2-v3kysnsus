import { pb } from '@/lib/pocketbase/client'

/**
 * Agendamento de publicações editoriais do Labs (/app/labs).
 *
 * Backend: hook labs_schedule.js — rotas já deployadas com $apis.requireAuth()
 * e checagem de admin server-side:
 *   GET  /backend/v1/labs/schedule         -> { items: LabsScheduleItem[] }
 *   POST /backend/v1/labs/schedule         -> cria/atualiza (upsert por id)
 *   POST /backend/v1/labs/schedule/delete  -> remove (cancela)
 *
 * Coleção labs_publication_schedule (migrations 0197/0198): relação user
 * obrigatória, campos section/item_id/title/url/scheduled_at/status/
 * auto_share/networks/published_at/auto_shared_at. O cron do hook publica
 * vencidos a cada 5 min; falha de auto-share nunca quebra a publicação
 * (o rastro fica em auto_shared_at).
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
}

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
      body: {
        id: input.id || undefined,
        section: String(input.section || '').slice(0, 100),
        itemId: String(input.itemId || '').slice(0, 200),
        title: String(input.title || '').slice(0, 2000),
        url: String(input.url || '').slice(0, 2000),
        scheduledAt: input.scheduledAt,
        autoShare: input.autoShare === true,
        networks: Array.isArray(input.networks) ? input.networks.slice(0, 10) : [],
      },
    },
  )
  return { success: res.success === true, item: res.item }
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
