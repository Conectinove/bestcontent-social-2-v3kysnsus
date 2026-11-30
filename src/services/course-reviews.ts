import pb from '@/lib/pocketbase/client'

/**
 * Avaliações de cursos (coleção course_reviews, migration 0155).
 * Cada usuário logado dá/muda UMA avaliação por curso (índice único course+user):
 * rating 1-5 + comentário opcional. Leitura aberta para usuários autenticados
 * (regras da coleção); escrita sempre do próprio usuário (regra do backend).
 */

export interface CourseReview {
  id: string
  course: string
  user: string
  /** Nome do autor (expand de user) — apenas exibição. */
  user_name: string
  rating: number
  comment: string
  created?: string
  updated?: string
}

const COLLECTION = 'course_reviews'

function mapReview(rec: Record<string, unknown>): CourseReview {
  const expanded = rec.expand as Record<string, Record<string, unknown>> | undefined
  return {
    id: String(rec.id || ''),
    course: String(rec.course || ''),
    user: String(rec.user || ''),
    user_name: String(expanded?.user?.name || expanded?.user?.email || 'Aluno'),
    rating: Number(rec.rating || 0),
    comment: String(rec.comment || ''),
    created: String(rec.created || ''),
    updated: String(rec.updated || ''),
  }
}

/** Lista as avaliações de um curso (mais recentes primeiro, autor expandido). */
export async function listCourseReviews(courseId: string): Promise<CourseReview[]> {
  const recs = await pb.collection(COLLECTION).getFullList({
    filter: `course = "${courseId}"`,
    sort: '-created',
    expand: 'user',
  })
  return recs.map((r) => mapReview(r as unknown as Record<string, unknown>))
}

/** A avaliação do usuário logado em um curso (null quando ainda não avaliou). */
export async function getMyCourseReview(
  courseId: string,
  userId: string,
): Promise<CourseReview | null> {
  try {
    const rec = await pb
      .collection(COLLECTION)
      .getFirstListItem(`course = "${courseId}" && user = "${userId}"`)
    return mapReview(rec as unknown as Record<string, unknown>)
  } catch {
    return null
  }
}

/** Resolve o nome de exibição de um usuário (usado no painel admin). */
export async function resolveUserName(userId: string): Promise<string> {
  if (!userId) return 'Aluno'
  try {
    const rec = await pb.collection('users').getOne(userId)
    const r = rec as unknown as Record<string, unknown>
    return String(r.name || r.email || 'Aluno')
  } catch {
    return 'Aluno'
  }
}

/** Cria ou atualiza a avaliação do usuário logado (upsert pelo índice único). */
export async function saveCourseReview(
  courseId: string,
  userId: string,
  rating: number,
  comment: string,
): Promise<CourseReview> {
  const clamped = Math.min(5, Math.max(1, Math.round(rating)))
  const payload = {
    course: courseId,
    user: userId,
    rating: clamped,
    comment: String(comment || '').slice(0, 2000),
  }
  const existing = await getMyCourseReview(courseId, userId)
  if (existing) {
    const rec = await pb.collection(COLLECTION).update(existing.id, payload)
    return mapReview(rec as unknown as Record<string, unknown>)
  }
  const rec = await pb.collection(COLLECTION).create(payload)
  return mapReview(rec as unknown as Record<string, unknown>)
}
