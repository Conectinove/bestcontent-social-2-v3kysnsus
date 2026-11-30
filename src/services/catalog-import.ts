// Rotas server-side do catálogo de cursos: importação admin do JSON
// (idempotente por slug) + inscrição gratuita (course_enrollments).
import pb from '@/lib/pocketbase/client'

export interface CatalogImportItem {
  title: string
  description?: string
  atividades?: string[]
  items?: string[]
  category?: string
}

export interface CatalogImportResult {
  created: number
  updated: number
  failed: number
  errors?: string[]
}

/** Importa o catálogo (admin-only no servidor). Idempotente por slug. */
export async function importCatalogCourses(courses: CatalogImportItem[]) {
  return pb.send<CatalogImportResult>('/backend/v1/courses/import', {
    method: 'POST',
    body: JSON.stringify({ courses }),
    headers: { 'Content-Type': 'application/json' },
  })
}

export interface EnrollResult {
  ok: boolean
  already: boolean
  enrollment_id: string
}

/** Inscrição gratuita (sem pagamento) do usuário logado em um curso. */
export async function enrollInCourse(courseId: string) {
  return pb.send<EnrollResult>('/backend/v1/courses/enroll', {
    method: 'POST',
    body: JSON.stringify({ course_id: courseId }),
    headers: { 'Content-Type': 'application/json' },
  })
}

/** A matrícula do usuário logado em um curso (null quando não inscrito). */
export async function getMyEnrollment(courseId: string): Promise<EnrollResult | null> {
  const safe = String(courseId || '').replace(/"/g, '\\"')
  try {
    const rec = await pb
      .collection('course_enrollments')
      .getFirstListItem(`course = "${safe}"`, { sort: '-created' })
    return {
      ok: true,
      already: true,
      enrollment_id: String((rec as Record<string, unknown>).id || ''),
    }
  } catch {
    return null
  }
}
