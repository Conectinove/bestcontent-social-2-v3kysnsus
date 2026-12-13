// Serviço de visitas/SEO das landings públicas (rodada 0.0.505+).
// Registra visita via rota PÚBLICA do hook landing_visits.js
// (POST /backend/v1/landing/visits/{pageId}, dedupe por session_id)
// e carrega métricas do dono/admin via GET /backend/v1/landing/visits-metrics/{pageId}.
import pb, { pb as pbNamed } from '@/lib/pocketbase/client'
// GUARDA: manter o duplo export (default + nomeado pb) — regressão recorrente.
void pbNamed

const VISIT_SESSION_KEY = 'mv_landing_visit_session'

/** Session id estável por aba (sessionStorage) para o dedupe do hook. */
export function landingVisitSessionId(): string {
  try {
    let sid = window.sessionStorage.getItem(VISIT_SESSION_KEY)
    if (!sid) {
      sid =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
      window.sessionStorage.setItem(VISIT_SESSION_KEY, sid)
    }
    return sid
  } catch {
    return `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  }
}

/** Registro de visita — fire-and-forget; erro é silencioso (nunca bloqueia a página). */
export function recordLandingVisit(pageId: string): void {
  if (!pageId) return
  try {
    void pb
      .send(`/backend/v1/landing/visits/${encodeURIComponent(pageId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: landingVisitSessionId() }),
      })
      .catch(() => {
        /* silencioso por design */
      })
  } catch {
    /* silencioso por design */
  }
}

export interface LandingVisitsRecent {
  id: string
  created: string
  session_id: string
  page_id?: string
}

export interface LandingVisitsMetrics {
  total: number
  unique: number
  leads: number
  last24h: number
  last7d: number
  last30d: number
  daily: { date: string; count: number }[]
  /** Visitas mais recentes (quando o hook as devolve). */
  recent?: LandingVisitsRecent[]
  /** Leads mais recentes (quando o hook os devolve). */
  recent_leads?: { id: string; created: string; name?: string; email?: string }[]
}

const EMPTY_METRICS: LandingVisitsMetrics = {
  total: 0,
  unique: 0,
  leads: 0,
  last24h: 0,
  last7d: 0,
  last30d: 0,
  daily: [],
}

/** Métricas de visitas de uma landing (rota autenticada do dono/admin). */
export async function fetchLandingVisitsMetrics(pageId: string): Promise<LandingVisitsMetrics> {
  try {
    const res = await pb.send<Record<string, unknown>>(
      `/backend/v1/landing/visits-metrics/${encodeURIComponent(pageId)}`,
      { method: 'GET' },
    )
    const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0)
    let daily: { date: string; count: number }[] = []
    const rawDaily = (res as { daily?: unknown }).daily
    if (Array.isArray(rawDaily)) {
      daily = rawDaily
        .map((d) => {
          const row = d as Record<string, unknown>
          return {
            date: String(row.date || row.day || ''),
            count: num(row.count ?? row.visits ?? row.total),
          }
        })
        .filter((d) => d.date)
    }
    const rawRecent = (res as { recent?: unknown }).recent
    const recent: LandingVisitsRecent[] = Array.isArray(rawRecent)
      ? rawRecent
          .map((r) => {
            const row = r as Record<string, unknown>
            return {
              id: String(row.id || ''),
              created: String(row.created || ''),
              session_id: String(row.session_id || ''),
              page_id: row.page_id ? String(row.page_id) : undefined,
            }
          })
          .filter((r) => r.id)
      : []
    const rawRecentLeads = (res as { recent_leads?: unknown }).recent_leads
    const recent_leads: LandingVisitsMetrics['recent_leads'] = Array.isArray(rawRecentLeads)
      ? rawRecentLeads
          .map((r) => {
            const row = r as Record<string, unknown>
            return {
              id: String(row.id || ''),
              created: String(row.created || ''),
              name: row.name ? String(row.name) : undefined,
              email: row.email ? String(row.email) : undefined,
            }
          })
          .filter((r) => r.id)
      : []
    return {
      total: num(res.total ?? res.total_visits),
      unique: num(res.unique ?? res.unique_visits),
      leads: num(res.leads ?? res.leads_count),
      last24h: num(res.last24h ?? res.last_24h),
      last7d: num(res.last7d ?? res.last_7d),
      last30d: num(res.last30d ?? res.last_30d),
      daily,
      ...(recent.length ? { recent } : {}),
      ...(recent_leads.length ? { recent_leads } : {}),
    }
  } catch {
    return { ...EMPTY_METRICS, daily: [] }
  }
}
