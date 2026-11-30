import pb from '@/lib/pocketbase/client'

/**
 * Serviço do catálogo de cursos do Labs (coleção ctlabs_courses, migration 0151).
 * Escopo: /ctlabs — CRUD completo dos cards exibidos no hub de cursos, com
 * duplicação, reordenação persistida (sort_order) e visibilidade/publicação.
 */

export type CtLabsCourseCategory = 'design' | 'marketing' | 'video' | 'ia' | 'geral'

export interface CtLabsCourse {
  id: string
  user: string
  title: string
  slug: string
  description: string
  category: CtLabsCourseCategory | ''
  thumb_url: string
  link_url: string
  featured: boolean
  is_published: boolean
  sort_order: number
  created?: string
  updated?: string
}

const COLLECTION = 'ctlabs_courses'

export const COURSE_CATEGORIES: { value: CtLabsCourseCategory; label: string }[] = [
  { value: 'design', label: 'Design' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'video', label: 'Vídeo' },
  { value: 'ia', label: 'IA' },
  { value: 'geral', label: 'Geral' },
]

/** Gera um slug estável a partir do título (fallback "curso"). */
export function slugify(text: string): string {
  const base = (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180)
  return base || 'curso'
}

function mapCourse(rec: Record<string, unknown>): CtLabsCourse {
  const category = String(rec.category || '')
  return {
    id: String(rec.id || ''),
    user: String(rec.user || ''),
    title: String(rec.title || ''),
    slug: String(rec.slug || ''),
    description: String(rec.description || ''),
    category: (COURSE_CATEGORIES.some((c) => c.value === category) ? category : '') as
      | CtLabsCourseCategory
      | '',
    thumb_url: String(rec.thumb_url || ''),
    link_url: String(rec.link_url || ''),
    featured: rec.featured === true,
    is_published: rec.is_published === true,
    sort_order: Number(rec.sort_order || 0),
    created: String(rec.created || ''),
    updated: String(rec.updated || ''),
  }
}

/** Lista todos os cursos do catálogo (admin), ordenados por sort_order + título. */
export async function listCourses(userId: string): Promise<CtLabsCourse[]> {
  const recs = await pb.collection(COLLECTION).getFullList({
    filter: `user = "${userId}"`,
    sort: 'sort_order, title',
  })
  return recs.map(mapCourse)
}

export interface CoursePayload {
  title: string
  slug: string
  description: string
  category: CtLabsCourseCategory | ''
  thumb_url: string
  link_url: string
  featured: boolean
  is_published: boolean
}

/** Cria um curso novo (slug único por usuário é garantido pelo índice). */
export async function createCourse(
  userId: string,
  data: CoursePayload,
  sortOrder = 0,
): Promise<CtLabsCourse> {
  const rec = await pb.collection(COLLECTION).create({
    user: userId,
    title: data.title.trim().slice(0, 200),
    slug: data.slug.trim().slice(0, 220),
    description: (data.description || '').slice(0, 2000),
    category: data.category || 'geral',
    thumb_url: (data.thumb_url || '').slice(0, 1000),
    link_url: (data.link_url || '').slice(0, 1000),
    featured: data.featured === true,
    is_published: data.is_published === true,
    sort_order: sortOrder,
  })
  return mapCourse(rec)
}

export async function updateCourse(
  id: string,
  data: Partial<CoursePayload> & { sort_order?: number },
): Promise<CtLabsCourse> {
  const payload: Record<string, unknown> = {}
  if (data.title !== undefined) payload.title = data.title.trim().slice(0, 200)
  if (data.slug !== undefined) payload.slug = data.slug.trim().slice(0, 220)
  if (data.description !== undefined) payload.description = (data.description || '').slice(0, 2000)
  if (data.category !== undefined) payload.category = data.category || 'geral'
  if (data.thumb_url !== undefined) payload.thumb_url = (data.thumb_url || '').slice(0, 1000)
  if (data.link_url !== undefined) payload.link_url = (data.link_url || '').slice(0, 1000)
  if (data.featured !== undefined) payload.featured = data.featured === true
  if (data.is_published !== undefined) payload.is_published = data.is_published === true
  if (data.sort_order !== undefined) payload.sort_order = Math.round(data.sort_order)
  const rec = await pb.collection(COLLECTION).update(id, payload)
  return mapCourse(rec)
}

/** Duplica um curso: título + " (cópia)", slug com sufixo numérico. */
export async function duplicateCourse(userId: string, course: CtLabsCourse): Promise<CtLabsCourse> {
  let slug = `${course.slug}-copia`
  let n = 2
  // Confirma slug livre (conflito → sufixo -2, -3, …)
  for (;;) {
    try {
      await pb.collection(COLLECTION).getFirstListItem(`user = "${userId}" && slug = "${slug}"`)
      slug = `${course.slug}-copia-${n}`
      n += 1
      if (n > 50) break
    } catch (_) {
      break
    }
  }
  return createCourse(
    userId,
    {
      title: `${course.title} (cópia)`.slice(0, 200),
      slug,
      description: course.description,
      category: course.category,
      thumb_url: course.thumb_url,
      link_url: course.link_url,
      featured: false,
      is_published: false,
    },
    course.sort_order + 1,
  )
}

/**
 * Exclusão: sem coluna deleted_at no schema (spec do usuário antecipou que pode
 * não existir), soft-delete = is_published=false é opcional aqui — o painel usa
 * delete REAL com confirmação obrigatória no client.
 */
export async function deleteCourse(id: string): Promise<void> {
  await pb.collection(COLLECTION).delete(id)
}

/** Reordenação persistida: grava sort_order de cada curso na ordem informada. */
export async function reorderCourses(orderedIds: string[]): Promise<void> {
  await Promise.all(
    orderedIds.map((id, index) => pb.collection(COLLECTION).update(id, { sort_order: index + 1 })),
  )
}

// ---------------------------------------------------------------------------
// Listagem pública (/app/cursos) — qualquer usuário autenticado pode ler
// (listRule da 0151); aqui só cursos PUBLICADOS, destaque primeiro.
// ---------------------------------------------------------------------------

export async function listPublishedCourses(): Promise<CtLabsCourse[]> {
  const recs = await pb.collection(COLLECTION).getFullList({
    filter: 'is_published = true',
    sort: '-featured, sort_order, title',
  })
  return recs.map(mapCourse)
}

export async function getPublishedCourseBySlug(slug: string): Promise<CtLabsCourse | null> {
  const safe = String(slug || '').replace(/"/g, '\\"')
  try {
    const rec = await pb
      .collection(COLLECTION)
      .getFirstListItem(`slug = "${safe}" && is_published = true`)
    return mapCourse(rec)
  } catch {
    return null
  }
}
