import pb from '@/lib/pocketbase/client'

/**
 * Serviço de ideias salvas da Explorar (coleção discover_saved_ideas,
 * migration 0172). Cada registro pertence ao usuário (user = auth.id) e
 * carrega um snapshot da ideia (idea_key = título normalizado) para casar
 * com o acervo estático/tendências sem precisar de relação.
 */

export interface SavedIdeaRecord {
  id: string
  user: string
  idea_key: string
  title: string
  description: string
  category: string
  format: string
  funnel_objective: string
  badge: string
  cover_image: string
  target_theme: string
  hashtags: string[] | null
  idea_kind: string
  brand: string
  created: string
  updated: string
}

export const SAVED_IDEAS_COLLECTION = 'discover_saved_ideas'

/** Chave estável de dedupe da ideia (título normalizado, sem acentos). */
export const ideaKey = (title: string): string => {
  const base = (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
  return base.slice(0, 300) || 'ideia'
}

export async function listSavedDiscoverIdeas(userId?: string): Promise<SavedIdeaRecord[]> {
  if (!userId) return []
  try {
    const res = await pb.collection(SAVED_IDEAS_COLLECTION).getFullList({
      filter: `user = "${userId}"`,
      sort: '-created',
    })
    return res as unknown as SavedIdeaRecord[]
  } catch (err) {
    console.warn('Erro ao listar discover_saved_ideas:', err)
    return []
  }
}

export async function saveDiscoverIdea(
  data: Omit<SavedIdeaRecord, 'id' | 'user' | 'created' | 'updated' | 'brand'>,
  userId?: string,
  brandId?: string,
): Promise<SavedIdeaRecord> {
  if (!userId) throw new Error('Faça login para salvar ideias.')
  return (await pb.collection(SAVED_IDEAS_COLLECTION).create({
    user: userId,
    brand: brandId || undefined,
    ...data,
  })) as unknown as SavedIdeaRecord
}

export async function removeSavedDiscoverIdea(recordId: string): Promise<void> {
  await pb.collection(SAVED_IDEAS_COLLECTION).delete(recordId)
}
