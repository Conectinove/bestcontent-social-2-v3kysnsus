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
  items: CourseItem[]
  /** Nome do instrutor do curso (opcional, migration 0169). */
  instrutor?: string
  created?: string
  updated?: string
}

/** Um item/aula do curso (campo json `items`), com metadados do editor (0.0.488). */
export interface CourseItem {
  key: string
  title: string
  prerequisite?: boolean

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'
=======
  prerequisite?: boolean
}

const COLLECTION = 'ctlabs_courses'
=======

const COLLECTION = 'ctlabs_courses'

export const COURSE_CATEGORIES: { value: CtLabsCourseCategory; label: string }[] = [
  { value: 'design', label: 'Design' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'video', label: 'Vídeo' },
  { value: 'ia', label: 'IA' },
  { value: 'geral', label: 'Geral' },
]

/** Normaliza a lista de itens/aulas enviada pelo admin (chave única por título). */
function sanitizeItems(items?: CourseItem[]): CourseItem[] {
  if (!Array.isArray(items)) return []
  const seen = new Set<string>()
  const out: CourseItem[] = []
  for (const raw of items) {
    const title = String(raw?.title || '').trim()
    if (!title) continue
    let key = String(raw?.key || slugify(title)).slice(0, 200) || `item-${out.length + 1}`
    while (seen.has(key)) key = `${key}-2`
    seen.add(key)
    const status: 'rascunho' | 'publicada' | undefined =
      raw?.status === 'publicada' || raw?.status === 'rascunho' ? raw.status : undefined
    out.push({
      key,
      title: title.slice(0, 200),
      ...(status ? { status } : {}),
      ...(raw?.prerequisite === true ? { prerequisite: true } : {}),
    })
  }
  return out
}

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
  // items (json): lista de aulas/itens [{key, title}] — tolerante a lixo de dados
  const rawItems = Array.isArray(rec.items) ? rec.items : []
  const items: CourseItem[] = rawItems
    .map((it) => {
      const obj = (it || {}) as Record<string, unknown>
      const title = String(obj.title || '').trim()
      if (!title) return null
      const status =
        obj.status === 'publicada' || obj.status === 'rascunho'
          ? (obj.status as 'rascunho' | 'publicada')
          : undefined
      return {
        key: String(obj.key || slugify(title)),
        title: title.slice(0, 200),
        ...(status ? { status } : {}),
        ...(obj.prerequisite === true ? { prerequisite: true } : {}),
      }
    })
    .filter((it): it is CourseItem => it !== null)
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
    instrutor: String(rec.instrutor || ''),
    featured: rec.featured === true,
    is_published: rec.is_published === true,
    sort_order: Number(rec.sort_order || 0),
    items,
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
  items?: CourseItem[]
  instrutor?: string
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
    instrutor: (data.instrutor || '').slice(0, 200),
    featured: data.featured === true,
    is_published: data.is_published === true,
    sort_order: sortOrder,
    items: sanitizeItems(data.items),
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
  if (data.instrutor !== undefined) payload.instrutor = (data.instrutor || '').slice(0, 200)
  if (data.featured !== undefined) payload.featured = data.featured === true
  if (data.is_published !== undefined) payload.is_published = data.is_published === true
  if (data.sort_order !== undefined) payload.sort_order = Math.round(data.sort_order)
  if (data.items !== undefined) payload.items = sanitizeItems(data.items)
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
      instrutor: course.instrutor || '',
      featured: false,
      is_published: false,
      items: course.items,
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

// ---------------------------------------------------------------------------
// Estatísticas de avaliações (média/contagem) por curso — usadas no catálogo,
// no detalhe e no painel admin. Uma consulta agregada de course_reviews.
// ---------------------------------------------------------------------------

export interface CourseRatingStats {
  /** Média de estrelas (0 quando sem avaliações), com 1 casa decimal. */
  average: number
  /** Número de avaliações recebidas. */
  count: number
}

/** Busca TODAS as avaliações e agrega por curso (catálogos são pequenos). */
export async function listRatingStatsByCourse(): Promise<Map<string, CourseRatingStats>> {
  const recs = await pb.collection('course_reviews').getFullList({
    fields: 'id,course,rating',
    sort: '-created',
  })
  const acc = new Map<string, { sum: number; count: number }>()
  for (const rec of recs) {
    const courseId = String((rec as Record<string, unknown>).course || '')
    const rating = Number((rec as Record<string, unknown>).rating || 0)
    if (!courseId || !rating) continue
    const cur = acc.get(courseId) || { sum: 0, count: 0 }
    cur.sum += rating
    cur.count += 1
    acc.set(courseId, cur)
  }
  const out = new Map<string, CourseRatingStats>()
  for (const [courseId, { sum, count }] of acc) {
    out.set(courseId, { average: Math.round((sum / count) * 10) / 10, count })
  }
  return out
}
