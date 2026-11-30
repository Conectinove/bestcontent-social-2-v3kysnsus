import pb from '@/lib/pocketbase/client'

/**
 * Progresso do aluno em um curso (coleção course_progress, migration 0155).
 * Cada usuário grava SOMENTE o seu progresso: completed_items (json — lista de
 * keys dos itens/aulas concluídos) + percent (0-100), recalculado no client a
 * partir da lista de itens do curso. 1 registro por (course, user) — índice
 * único; upsert manual (busca → update ou create).
 */

export interface CourseProgress {
  id: string
  course: string
  user: string
  completed_items: string[]
  percent: number
  completed_at?: string
  updated?: string
}

const COLLECTION = 'course_progress'

function mapProgress(rec: Record<string, unknown>): CourseProgress {
  const raw = Array.isArray(rec.completed_items) ? rec.completed_items : []
  return {
    id: String(rec.id || ''),
    course: String(rec.course || ''),
    user: String(rec.user || ''),
    completed_items: raw.map((k) => String(k)).filter(Boolean),
    percent: Number(rec.percent || 0),
    completed_at: rec.completed_at ? String(rec.completed_at) : undefined,
    updated: String(rec.updated || ''),
  }
}

/** Progresso do usuário logado em um curso (null quando nunca marcou nada). */
export async function getMyCourseProgress(
  courseId: string,
  userId: string,
): Promise<CourseProgress | null> {
  try {
    const rec = await pb
      .collection(COLLECTION)
      .getFirstListItem(`course = "${courseId}" && user = "${userId}"`)
    return mapProgress(rec as unknown as Record<string, unknown>)
  } catch {
    return null
  }
}

/** Lista os progressos de um curso (painel admin): todos os alunos inscritos. */
export async function listProgressByCourse(courseId: string): Promise<CourseProgress[]> {
  const recs = await pb.collection(COLLECTION).getFullList({
    filter: `course = "${courseId}"`,
    sort: '-updated',
  })
  return recs.map((r) => mapProgress(r as unknown as Record<string, unknown>))
}

/** Lista TODOS os progressos agrupados por curso (para o painel admin). */
export async function listProgressGroupedByCourse(): Promise<Map<string, CourseProgress[]>> {
  const recs = await pb.collection(COLLECTION).getFullList({ sort: '-updated' })
  const out = new Map<string, CourseProgress[]>()
  for (const rec of recs) {
    const p = mapProgress(rec as unknown as Record<string, unknown>)
    if (!p.course) continue
    const list = out.get(p.course) || []
    list.push(p)
    out.set(p.course, list)
  }
  return out
}

/**
 * Upsert do progresso do usuário logado. percent recalculado aqui a partir do
 * total de itens do curso (0 items → 0% ou 100% se marcado tudo que existe).
 */
export async function saveCourseProgress(
  courseId: string,
  userId: string,
  completedItems: string[],
  totalItems: number,
): Promise<CourseProgress> {
  const items = Array.from(new Set(completedItems.map((k) => String(k)))).filter(Boolean)
  const percent =
    totalItems > 0 ? Math.round((items.length / totalItems) * 100) : items.length > 0 ? 100 : 0
  const existing = await getMyCourseProgress(courseId, userId)
  // completed_at persiste a data da PRIMEIRA conclusão — o certificado (0156)
  // não pode mudar de data em re-marcadas/re-updates de progresso.
  const completedAt =
    percent >= 100 ? existing?.completed_at || new Date().toISOString().replace('T', ' ') : null
  const payload: Record<string, unknown> = {
    course: courseId,
    user: userId,
    completed_items: items,
    percent,
  }
  if (completedAt) payload.completed_at = completedAt
  if (existing) {
    const rec = await pb.collection(COLLECTION).update(existing.id, payload)
    return mapProgress(rec as unknown as Record<string, unknown>)
  }
  const rec = await pb.collection(COLLECTION).create(payload)
  return mapProgress(rec as unknown as Record<string, unknown>)
}
