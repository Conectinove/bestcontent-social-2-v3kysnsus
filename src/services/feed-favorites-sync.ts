import pb from '@/lib/pocketbase/client'
import {
  DEFAULT_FEED_COMBO,
  isValidFeedCombo,
  type FeedFavoriteFilter,
  type FeedFilterCombo,
} from '@/lib/feed-filter-favorites'

/**
 * Sincronização dos favoritos de filtros do Feed com o backend (coleção
 * feed_filter_favorites, migration 0209). Cada registro é uma combinação
 * salva do usuário logado (user = auth.id), então o mesmo conjunto aparece
 * em qualquer dispositivo/navegador. Toda operação devolve a lista completa
 * atualizada; falha de rede/backend devolve null para o chamador manter o
 * estado atual (e o fallback localStorage da lib).
 */

export const FEED_FAVORITES_COLLECTION = 'feed_filter_favorites'

interface FeedFavoriteRecord {
  id: string
  name: string
  combo: unknown
  created: string
}

function recordToFavorite(r: FeedFavoriteRecord): FeedFavoriteFilter | null {
  if (typeof r?.id !== 'string' || typeof r?.name !== 'string') return null
  if (!isValidFeedCombo(r.combo)) return null
  return { id: r.id, name: r.name, combo: r.combo as FeedFilterCombo }
}

/** Lista os favoritos do usuário logado (ordenados do mais recente ao mais antigo). */
export async function fetchFeedFavorites(): Promise<FeedFavoriteFilter[]> {
  if (!pb.authStore.record?.id) return []
  const res = await pb.collection(FEED_FAVORITES_COLLECTION).getFullList<FeedFavoriteRecord>({
    filter: pb.filter('user = {:user}', { user: pb.authStore.record.id }),
    sort: '-created',
  })
  return res.map(recordToFavorite).filter((f): f is FeedFavoriteFilter => f !== null)
}

/** Salva um novo favorito e devolve a lista completa atualizada. */
export async function createFeedFavorite(
  name: string,
  combo: FeedFilterCombo,
): Promise<FeedFavoriteFilter[]> {
  if (!pb.authStore.record?.id) throw new Error('Faça login para salvar favoritos.')
  await pb.collection(FEED_FAVORITES_COLLECTION).create({
    user: pb.authStore.record.id,
    name,
    combo: combo ?? DEFAULT_FEED_COMBO,
  })
  return fetchFeedFavorites()
}

/** Remove um favorito pelo id do registro e devolve a lista completa atualizada. */
export async function deleteFeedFavorite(recordId: string): Promise<FeedFavoriteFilter[]> {
  await pb.collection(FEED_FAVORITES_COLLECTION).delete(recordId)
  return fetchFeedFavorites()
}

/**
 * Migra favoritos que viviam só no localStorage para o backend (primeira
 * carga após a sincronização): cria no servidor os que ainda não existem lá
 * (dedupe por nome + combo) e devolve a lista final consolidada.
 */
export async function syncLocalFeedFavorites(
  local: FeedFavoriteFilter[],
): Promise<FeedFavoriteFilter[]> {
  if (!pb.authStore.record?.id) return local
  const keyOf = (f: FeedFavoriteFilter) => `${f.name.toLowerCase()}|${JSON.stringify(f.combo)}`
  const server = await fetchFeedFavorites()
  const serverKeys = new Set(server.map(keyOf))
  let created = false
  for (let i = 0; i < local.length; i++) {
    const f = local[i]
    if (serverKeys.has(keyOf(f))) continue
    try {
      await pb.collection(FEED_FAVORITES_COLLECTION).create({
        user: pb.authStore.record.id,
        name: f.name,
        combo: f.combo,
      })
      created = true
    } catch {
      // item individual falhou (validação/rede): segue com os demais
    }
  }
  return created ? fetchFeedFavorites() : server
}
