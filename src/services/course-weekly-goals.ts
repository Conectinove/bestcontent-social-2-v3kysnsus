import pb from '@/lib/pocketbase/client'

/**
 * META SEMANAL DE ESTUDO (coleção course_weekly_goals, migration 0171).
 * 1 registro por usuário (índice único em user). O log semanal (week_log)
 * grava quantas aulas foram concluídas por semana — a chave é a data da
 * SEGUNDA-FEIRA da semana (yyyy-mm-dd), calculada no client.
 */

export interface WeeklyGoal {
  id: string
  user: string
  target: number
  week_log: Record<string, number>
  updated?: string
}

export interface WeekStatus {
  /** Chave da semana corrente (data da segunda-feira). */
  key: string
  /** Aulas concluídas nesta semana (soma dos cursos). */
  done: number
  /** Meta semanal do aluno. */
  target: number
  /** Quanto falta para bater a meta (0 quando atingiu). */
  remaining: number
}

const COLLECTION = 'course_weekly_goals'

/** Segunda-feira da semana de `d` (ou da semana corrente). */
export function currentMondayKey(d = new Date()): string {
  const date = new Date(d)
  const dow = (date.getDay() + 6) % 7 // 0 = segunda
  date.setDate(date.getDate() - dow)
  return date.toISOString().slice(0, 10)
}

function mapGoal(rec: Record<string, unknown>): WeeklyGoal {
  const raw = rec.week_log
  const log: Record<string, number> = {}
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      log[k] = Number(v) || 0
    }
  }
  return {
    id: String(rec.id || ''),
    user: String(rec.user || ''),
    target: Math.round(Number(rec.target || 0)),
    week_log: log,
    updated: rec.updated ? String(rec.updated) : undefined,
  }
}

/**
 * Meta do usuário logado + status da semana corrente. `completedThisWeek`
 * = nº de aulas concluídas desde a segunda-feira (soma dos cursos do aluno,
 * via course_progress.updated >= segunda 00:00 e item presente).
 */
export async function getMyWeeklyGoal(
  userId: string,
): Promise<{ goal: WeeklyGoal; status: WeekStatus } | null> {
  let rec: Record<string, unknown> | null = null
  try {
    const fetched = await pb.collection(COLLECTION).getFirstListItem(`user = "${userId}"`)
    rec = fetched as unknown as Record<string, unknown>
  } catch {
    return null // sem meta definida ainda
  }

  const goal = mapGoal(rec)
  const status = await computeWeekStatus(userId, goal)
  return { goal, status }
}

/** Soma as aulas concluídas pelo aluno desde a segunda 00:00 local. */
export async function countLessonsThisWeek(userId: string): Promise<number> {
  const monday = currentMondayKey()
  const weekLog: Record<string, number> = {}
  try {
    const progresses = await pb.collection('course_progress').getFullList({
      filter: `user = "${userId}" && updated >= "${monday} 00:00:00"`,
    })
    for (const p of progresses) {
      const updated = String((p as unknown as Record<string, unknown>).updated || '')
      if (updated.slice(0, 10) < monday) continue
      // Cada progresso atualizado nesta semana soma 1 aula concluída na
      // semana (aproximação do "ritmo" — o course_progress não guarda a
      // data por item, só completed_at final e updated).
      weekLog[monday] = (weekLog[monday] || 0) + 1
    }
  } catch {
    return 0
  }
  return weekLog[monday] || 0
}

async function computeWeekStatus(userId: string, goal: WeeklyGoal): Promise<WeekStatus> {
  const key = currentMondayKey()
  const done = await countLessonsThisWeek(userId)
  return {
    key,
    done,
    target: goal.target,
    remaining: Math.max(0, goal.target - done),
  }
}

/** Cria ou atualiza a meta do usuário logado. */
export async function saveMyWeeklyGoal(
  userId: string,
  target: number,
): Promise<{ goal: WeeklyGoal; status: WeekStatus }> {
  const clean = Math.max(1, Math.min(70, Math.round(Number(target) || 1)))
  let existing: WeeklyGoal | null = null
  try {
    const fetched = await pb.collection(COLLECTION).getFirstListItem(`user = "${userId}"`)
    existing = mapGoal(fetched as unknown as Record<string, unknown>)
  } catch {
    existing = null
  }

  const payload: Record<string, unknown> = { user: userId, target: clean }
  const rec = existing
    ? await pb.collection(COLLECTION).update(existing.id, payload)
    : await pb.collection(COLLECTION).create(payload)
  const goal = mapGoal(rec as unknown as Record<string, unknown>)
  const status = await computeWeekStatus(userId, goal)
  return { goal, status }
}
