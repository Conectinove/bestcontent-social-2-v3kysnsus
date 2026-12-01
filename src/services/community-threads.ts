import pb from '@/lib/pocketbase/client'
import { CommunityReply, CommunityTopic } from '@/types/community'

/** Nível máximo de aninhamento de respostas renderizado na UI. */
export const MAX_REPLY_DEPTH = 3

/** Retorna a raiz da thread (parent_reply vazio ou apontando pra si mesmo). */
export function replyRootId(r: CommunityReply): string {
  const pr = (r as any).parent_reply as string | undefined
  return !pr || pr === r.id ? r.id : pr
}

/** Nível de aninhamento calculado a partir do caminho de parents (ex.: '0001.0002.'). */
export function replyDepth(r: CommunityReply): number {
  const path = (r as any).reply_path as string | undefined
  if (path) return path.split('.').filter(Boolean).length
  return replyRootId(r) === r.id ? 0 : 1
}

/**
 * Ordena e aninha as respostas de um post:
 * - raiz (parent_reply vazio) no nível 0; respostas agrupadas sob a raiz.
 * - ordem: recentes (created desc) ou mais curtidos (likes desc, empate por created desc).
 */
export function organizeReplies(
  replies: CommunityReply[],
  sortMode: 'recentes' | 'curtidos',
): CommunityReply[] {
  const roots: CommunityReply[] = []
  const childrenByRoot = new Map<string, CommunityReply[]>()

  for (const r of replies) {
    const root = replyRootId(r)
    if (root === r.id) {
      roots.push(r)
    } else {
      const arr = childrenByRoot.get(root)
      if (arr) arr.push(r)
      else childrenByRoot.set(root, [r])
    }
  }

  const cmp = (a: CommunityReply, b: CommunityReply) => {
    if (sortMode === 'curtidos') {
      const la = (a as any).likes_count || 0
      const lb = (b as any).likes_count || 0
      if (lb !== la) return lb - la
    }
    return new Date(b.created).getTime() - new Date(a.created).getTime()
  }

  roots.sort(cmp)
  for (const arr of childrenByRoot.values()) arr.sort(cmp)

  // Raízes órfãs de respostas (resposta cuja raiz sumiu) vão para o fim.
  const out: CommunityReply[] = []
  for (const root of roots) {
    out.push(root)
    const kids = childrenByRoot.get(root.id) || []
    out.push(...kids.slice(0, MAX_REPLY_DEPTH * 2))
  }
  return out
}

/** Conta curtidas por comentário (1 requisição) e devolve o mapa reply->likes. */
export async function fetchReplyLikesCounts(replyIds: string[]): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  if (replyIds.length === 0) return counts
  try {
    const records = await pb.collection('community_reply_likes').getFullList<{
      reply: string
    }>({
      filter: `reply ?= "${replyIds.join('" || reply ?= "')}"`,
      fields: 'reply',
    })
    for (const rec of records) {
      counts[rec.reply] = (counts[rec.reply] || 0) + 1
    }
  } catch {
    // coleção pode ainda não existir em algum ambiente — degrada para zero
  }
  return counts
}

/** IDs dos comentários que o usuário atual curtiu. */
export async function fetchMyReplyLikes(): Promise<Set<string>> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) return new Set()
  try {
    const records = await pb.collection('community_reply_likes').getFullList<{
      reply: string
    }>({
      filter: `user = "${currentUserId}"`,
      fields: 'reply',
    })
    return new Set(records.map((r) => r.reply))
  } catch {
    return new Set()
  }
}

/** Curtir/remover curtida de um comentário (idempotente no servidor via índice único). */
export async function toggleReplyLike(replyId: string): Promise<{ liked: boolean; likes: number }> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) throw new Error('Usuário não autenticado')

  let liked = false
  try {
    const existing = await pb
      .collection('community_reply_likes')
      .getFirstListItem(`user = "${currentUserId}" && reply = "${replyId}"`)
    await pb.collection('community_reply_likes').delete(existing.id)
    liked = false
  } catch {
    liked = true
    try {
      await pb.collection('community_reply_likes').create({
        user: currentUserId,
        reply: replyId,
      })
    } catch {
      // concorrência: já curtido — trata como liked
      liked = true
    }
  }

  const counts = await fetchReplyLikesCounts([replyId])
  return { liked, likes: counts[replyId] || 0 }
}

/** Salva/dessalva um post (community_saved_posts, índice único user+topic). */
export async function toggleSavedPost(topicId: string): Promise<{ saved: boolean }> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) throw new Error('Usuário não autenticado')

  try {
    const existing = await pb
      .collection('community_saved_posts')
      .getFirstListItem(`user = "${currentUserId}" && topic = "${topicId}"`)
    await pb.collection('community_saved_posts').delete(existing.id)
    return { saved: false }
  } catch {
    await pb.collection('community_saved_posts').create({
      user: currentUserId,
      topic: topicId,
    })
    return { saved: true }
  }
}

/** IDs dos posts salvos pelo usuário atual. */
export async function fetchMySavedPostIds(): Promise<Set<string>> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) return new Set()
  try {
    const records = await pb.collection('community_saved_posts').getFullList<{
      topic: string
    }>({
      filter: `user = "${currentUserId}"`,
      fields: 'topic',
    })
    return new Set(records.map((r) => r.topic))
  } catch {
    return new Set()
  }
}
