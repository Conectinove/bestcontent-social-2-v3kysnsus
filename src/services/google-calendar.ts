import { execute } from '@/lib/skipConnectors'

/**
 * Google Calendar do PRÓPRIO usuário logado (app connectors, toolkit
 * "googlecalendar"). Nada de conta do dono do app: o consentimento e o token
 * são do usuário; cada ação roda com a conta dele via ConnectorButton/execute.
 */

/** Resultado de GOOGLECALENDAR_CREATE_EVENT — só o que usamos, estreitado. */
export interface CalendarEventCreated {
  id: string
  htmlLink?: string
  summary?: string
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** Extrai o evento criado da resposta do conector (formas variam por versão). */
function narrowEvent(data: unknown): CalendarEventCreated | null {
  if (!isRecord(data)) return null
  const candidate = isRecord(data.response_data) ? data.response_data : data
  const id = candidate.id ?? candidate.event_id
  if (typeof id !== 'string' || !id) return null
  return {
    id,
    htmlLink: typeof candidate.htmlLink === 'string' ? candidate.htmlLink : undefined,
    summary: typeof candidate.summary === 'string' ? candidate.summary : undefined,
  }
}

export interface CreateLessonEventInput {
  /** Título do evento, ex.: "Curso X — Aula 3: Montagem". */
  summary: string
  /** Descrição com contexto (curso, aula, link). */
  description?: string
  /** Data do evento (yyyy-mm-dd, dia inteiro) — prazo ou data escolhida. */
  date: string
}

/**
 * Cria um evento de dia inteiro no calendário principal do usuário conectado.
 * `successful: false` é a resposta do provedor (erro tratável); um throw é
 * resultado desconhecido — quem chama não deve repetir a escrita às cegas.
 */
export async function createCalendarEvent(
  input: CreateLessonEventInput,
): Promise<CalendarEventCreated> {
  const res = await execute('GOOGLECALENDAR_CREATE_EVENT', {
    summary: input.summary,
    description: input.description,
    start_date: input.date,
    end_date: input.date,
    timezone: 'America/Sao_Paulo',
  })
  if (!res.successful) {
    throw new Error(res.error || 'O Google Calendar recusou a criação do evento.')
  }
  const event = narrowEvent(res.data)
  if (!event) throw new Error('Resposta inesperada do Google Calendar ao criar o evento.')
  return event
}
