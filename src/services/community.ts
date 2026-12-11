import pb from '@/lib/pocketbase/client'
import {
  CommunityCategory,
  CommunityTopic,
  CommunityReply,
  CommunityMetrics,
} from '@/types/community'

export async function getCommunityCategories(): Promise<CommunityCategory[]> {
  try {
    return await pb.collection('community_categories').getFullList<CommunityCategory>({
      sort: 'name',
    })
  } catch {
    return []
  }
}

// ---------- Gestão de categorias (admin) ----------

export async function createCommunityCategory(name: string): Promise<CommunityCategory> {
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
  return await pb.collection('community_categories').create<CommunityCategory>({
    name: name.trim(),
    slug,
  })
}

export async function renameCommunityCategory(id: string, name: string): Promise<void> {
  await pb.collection('community_categories').update(id, { name: name.trim() })
}

export async function deleteCommunityCategory(id: string): Promise<void> {
  await pb.collection('community_categories').delete(id)
}

// ---------- Métricas (admin) ----------

export async function getCommunityMetrics(): Promise<CommunityMetrics> {
  const res = await pb.send('/backend/v1/community/metrics', { method: 'GET' })
  return {
    totals: res?.totals ?? {
      topics: 0,
      published: 0,
      scheduled: 0,
      inactive: 0,
      likes: 0,
      replies: 0,
      scheduled_replies: 0,
      views: 0,
    },
    per_topic: res?.per_topic ?? [],
  }
}

/**
 * Filtro público padrão: só notícias JÁ publicadas — sem agendamento ou com
 * scheduled_at <= agora. Admin bypassa via getCommunityTopicsAdmin.
 */
export const PUBLIC_NEWS_FILTER = "(scheduled_at = '' || scheduled_at <= @now)"

export async function getCommunityTopics(
  filter?: string,
  sort = '-created',
): Promise<CommunityTopic[]> {
  try {
    const records = await pb.collection('community_topics').getFullList<CommunityTopic>({
      filter: filter
        ? `(${PUBLIC_NEWS_FILTER}) && (${filter})`
        : `${PUBLIC_NEWS_FILTER} && is_active != false`,
      sort,
      expand: 'user,category',
    })

    // Enrich with replies count
    const topicsWithReplies = await Promise.all(
      records.map(async (topic) => {
        try {
          const replies = await pb.collection('community_replies').getList(1, 1, {
            filter: `topic = "${topic.id}"`,
          })
          return { ...topic, replies_count: replies.totalItems }
        } catch {
          return { ...topic, replies_count: 0 }
        }
      }),
    )

    return topicsWithReplies
  } catch {
    return []
  }
}

/**
 * Página de posts do feed com paginação real no servidor (getList).
 * Enriquece replies_count com UMA query agregada (count) em vez de N+1.
 */
export async function getCommunityTopicsPaged(
  page: number,
  pageSize = 12,
  filter?: string,
  sort = '-created',
): Promise<{ items: CommunityTopic[]; totalItems: number; totalPages: number; page: number }> {
  try {
    const res = await pb.collection('community_topics').getList<CommunityTopic>(page, pageSize, {
      filter,
      sort,
      expand: 'user,category',
    })

    const topicIds = res.items.map((t) => t.id)
    let countsByTopic: Record<string, number> = {}
    if (topicIds.length > 0) {
      try {
        // 1 requisição para toda a página: pega só o campo topic e conta localmente
        const replyRecords = await pb.collection('community_replies').getFullList<{
          topic: string
        }>({
          filter: `topic ?= "${topicIds.join('" || topic ?= "')}"`,
          fields: 'topic',
        })
        countsByTopic = replyRecords.reduce<Record<string, number>>((acc, r) => {
          acc[r.topic] = (acc[r.topic] || 0) + 1
          return acc
        }, {})
      } catch {
        countsByTopic = {}
      }
    }

    return {
      items: res.items.map((t) => ({ ...t, replies_count: countsByTopic[t.id] || 0 })),
      totalItems: res.totalItems,
      totalPages: res.totalPages,
      page: res.page,
    }
  } catch {
    return { items: [], totalItems: 0, totalPages: 0, page }
  }
}

export async function getUserLikedTopicIds(): Promise<string[]> {
  try {
    const currentUserId = pb.authStore.record?.id
    if (!currentUserId) return []
    const records = await pb.collection('community_likes').getFullList<{ topic: string }>({
      filter: `user = "${currentUserId}"`,
      fields: 'topic',
    })
    return records.map((r) => r.topic)
  } catch {
    return []
  }
}

export async function toggleTopicLike(
  topicId: string,
  currentLikes: number,
): Promise<{ liked: boolean; newLikes: number }> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) {
    throw new Error('Usuário não autenticado')
  }

  try {
    const existing = await pb
      .collection('community_likes')
      .getFirstListItem(`user = "${currentUserId}" && topic = "${topicId}"`)
    if (existing) {
      await pb.collection('community_likes').delete(existing.id)
      const newLikes = Math.max(0, currentLikes - 1)
      await pb.collection('community_topics').update(topicId, { likes_count: newLikes })
      return { liked: false, newLikes }
    }
  } catch {
    // Record not found -> proceed to like
  }

  try {
    await pb.collection('community_likes').create({
      user: currentUserId,
      topic: topicId,
    })
    const newLikes = (currentLikes || 0) + 1
    await pb.collection('community_topics').update(topicId, { likes_count: newLikes })
    return { liked: true, newLikes }
  } catch {
    // In case of conflict, re-fetch
    return { liked: true, newLikes: (currentLikes || 0) + 1 }
  }
}

/**
 * Curtida de COMENTÁRIO (community_reply_likes) — 1 por usuário por resposta,
 * com contagem persistente em replies.likes_count. Retorna o registro atualizado
 * para atualizar a árvore (ReplyTree) sem refetch.
 */
export async function toggleReplyLike(
  replyId: string,
  currentLikes: number,
): Promise<{ liked: boolean; newLikes: number }> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) throw new Error('Usuário não autenticado')

  try {
    const existing = await pb
      .collection('community_reply_likes')
      .getFirstListItem(`user = "${currentUserId}" && reply = "${replyId}"`)
    if (existing) {
      await pb.collection('community_reply_likes').delete(existing.id)
      const newLikes = Math.max(0, (currentLikes || 0) - 1)
      const updated = await pb
        .collection('community_replies')
        .update<CommunityReply>(replyId, { likes_count: newLikes }, { expand: 'user' })
      return { liked: false, newLikes: updated.likes_count ?? newLikes }
    }
  } catch {
    // Registro não encontrado -> seguir para curtir
  }

  try {
    await pb.collection('community_reply_likes').create({
      user: currentUserId,
      reply: replyId,
    })
    const newLikes = (currentLikes || 0) + 1
    const updated = await pb
      .collection('community_replies')
      .update<CommunityReply>(replyId, { likes_count: newLikes }, { expand: 'user' })
    return { liked: true, newLikes: updated.likes_count ?? newLikes }
  } catch {
    // Conflito (índice único) -> re-busca o estado real do comentário
    const rec = await pb
      .collection('community_replies')
      .getOne<CommunityReply>(replyId, { expand: 'user' })
    return { liked: true, newLikes: rec.likes_count ?? (currentLikes || 0) + 1 }
  }
}

/** IDs dos comentários curtidos pelo usuário atual (para estado inicial da árvore). */
export async function getUserLikedReplyIds(): Promise<string[]> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) return []
  try {
    const likes = await pb.collection('community_reply_likes').getFullList<{ reply: string }>({
      filter: `user = "${currentUserId}"`,
      fields: 'reply',
    })
    return likes.map((l) => l.reply)
  } catch {
    return []
  }
}

export async function getCommunityTopic(id: string): Promise<CommunityTopic | null> {
  try {
    const topic = await pb.collection('community_topics').getOne<CommunityTopic>(id, {
      expand: 'user,category',
    })
    const replies = await pb.collection('community_replies').getList(1, 1, {
      filter: `topic = "${topic.id}"`,
    })
    return { ...topic, replies_count: replies.totalItems }
  } catch {
    return null
  }
}

export async function createCommunityTopic(data: {
  title: string
  content: string
  category: string
  tags?: string[]
  is_pinned?: boolean
  image_url?: string
  scheduled_at?: string
  /** Rede escolhida no formulário de publicação (migration 0282). */
  network?: string
}): Promise<CommunityTopic> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) throw new Error('Usuário não autenticado')

  const payload: Record<string, any> = {
    user: currentUserId,
    category: data.category,
    title: data.title,
    content: data.content,
    tags: data.tags || ['Feed'],
    views_count: 1,
    likes_count: 0,
    is_pinned: !!data.is_pinned,
    is_active: true,
  }
  if (data.image_url) {
    payload.image_url = data.image_url
  }
  if (data.scheduled_at) {
    payload.scheduled_at = data.scheduled_at
  }
  if (data.network) {
    payload.network = data.network
  }

  return await pb.collection('community_topics').create<CommunityTopic>(payload)
}

/**
 * Edição avançada (admin): atualiza título, conteúdo, categoria, tags e fixação
 * de uma notícia/tópico existente.
 */
export async function updateCommunityTopic(
  topicId: string,
  data: {
    title: string
    content: string
    category: string
    tags?: string[]
    is_pinned?: boolean
    image_url?: string
    scheduled_at?: string
  },
): Promise<CommunityTopic> {
  const payload: Record<string, any> = {
    title: data.title,
    content: data.content,
    category: data.category,
    is_pinned: !!data.is_pinned,
  }
  if (data.tags) payload.tags = data.tags
  if (data.image_url !== undefined) payload.image_url = data.image_url
  if (data.scheduled_at !== undefined) payload.scheduled_at = data.scheduled_at

  return await pb.collection('community_topics').update<CommunityTopic>(topicId, payload, {
    expand: 'user,category',
  })
}

/**
 * Importação server-side de notícia por link (rota pb_hooks com extração de
 * título/conteúdo — o navegador não consegue baixar a página por CORS).
 */
export async function importNewsFromLink(url: string): Promise<{ title: string; content: string }> {
  try {
    const res = await pb.send('/backend/v1/community/import-news', {
      method: 'POST',
      body: JSON.stringify({ url }),
    })
    return {
      title: String(res?.title || ''),
      content: String(res?.content || ''),
    }
  } catch (err: any) {
    // Recusa do servidor (SSRF, domínio bloqueado...) chega com o motivo em response.message.
    const reason = err?.response?.message
    if (typeof reason === 'string' && reason) throw new Error(reason)
    throw err
  }
}

export interface CommunityImportRejection {
  id: string
  url: string
  host: string
  reason: string
  user_name: string
  created: string
}

export interface CommunityBlockedDomain {
  id: string
  domain: string
  note: string
  /** Quando o bloqueio passa a valer (ISO). Vazio/legado = já vale. */
  start_at: string
  /** Quando o bloqueio deixa de valer (ISO). Vazio = sem prazo. */
  end_at: string
  created: string
}

/** Histórico de importações recusadas (somente admin; rota fail-closed no servidor). */
export async function listImportRejections(): Promise<CommunityImportRejection[]> {
  const res = await pb.send('/backend/v1/community/import-rejections', { method: 'GET' })
  return Array.isArray(res?.items) ? res.items : []
}

/** Domínios bloqueados para importação de notícias (somente admin). */
export async function listBlockedDomains(): Promise<CommunityBlockedDomain[]> {
  const res = await pb.send('/backend/v1/community/blocked-domains', { method: 'GET' })
  return Array.isArray(res?.items) ? res.items : []
}

export async function addBlockedDomain(
  domain: string,
  note: string,
  startAt?: string,
  endAt?: string,
): Promise<void> {
  await pb.send('/backend/v1/community/blocked-domains', {
    method: 'POST',
    body: JSON.stringify({ domain, note, start_at: startAt, end_at: endAt }),
  })
}

/** Resultado do bloqueio EM LOTE (rota aceita array em `domains`). */
export interface BlockedDomainsBatchResult {
  added: string[]
  existing: string[]
  invalid: string[]
}

/** Bloqueia VÁRIOS domínios de uma vez, todos com as mesmas datas/observação. */
export async function addBlockedDomainsBatch(
  domains: string[],
  note: string,
  startAt?: string,
  endAt?: string,
): Promise<BlockedDomainsBatchResult> {
  const res = await pb.send('/backend/v1/community/blocked-domains', {
    method: 'POST',
    body: JSON.stringify({ domains, note, start_at: startAt, end_at: endAt }),
  })
  return {
    added: Array.isArray(res?.added) ? res.added : [],
    existing: Array.isArray(res?.existing) ? res.existing : [],
    invalid: Array.isArray(res?.invalid) ? res.invalid : [],
  }
}

/** Edita início/fim/observação de um bloqueio existente (agendado, ativo ou expirado). */
export async function updateBlockedDomain(
  id: string,
  data: { startAt?: string; endAt?: string; note?: string },
): Promise<void> {
  const payload: Record<string, string> = { id }
  if (data.startAt !== undefined) payload.start_at = data.startAt
  if (data.endAt !== undefined) payload.end_at = data.endAt
  if (data.note !== undefined) payload.note = data.note
  await pb.send('/backend/v1/community/blocked-domains/update', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function removeBlockedDomain(id: string): Promise<void> {
  await pb.send('/backend/v1/community/blocked-domains/delete', {
    method: 'POST',
    body: JSON.stringify({ id }),
  })
}

/**
 * Atualiza a imagem de um tópico (inclusive a saída rasterizada
 * da Edição Avançada — data URL grande demais para URL curta).
 */
export async function updateTopicImage(topicId: string, imageUrl: string): Promise<void> {
  await pb.collection('community_topics').update(topicId, { image_url: imageUrl })
}

export async function setTopicActive(topicId: string, isActive: boolean): Promise<boolean> {
  await pb.collection('community_topics').update(topicId, {
    is_active: isActive,
  })
  return isActive
}

export async function deleteCommunityTopic(topicId: string): Promise<void> {
  await pb.collection('community_topics').delete(topicId)
}

export async function incrementTopicViews(id: string, currentViews: number): Promise<void> {
  try {
    await pb.collection('community_topics').update(id, {
      views_count: (currentViews || 0) + 1,
    })
  } catch {
    // ignore non-critical metric errors
  }
}

export async function likeTopic(id: string, currentLikes: number): Promise<number> {
  const newLikes = currentLikes + 1
  try {
    await pb.collection('community_topics').update(id, {
      likes_count: newLikes,
    })
    return newLikes
  } catch {
    return currentLikes
  }
}

export async function getTopicReplies(topicId: string): Promise<CommunityReply[]> {
  try {
    const currentUserId = pb.authStore.record?.id
    const isAdminUser = Boolean(
      (pb.authStore.record as any)?.role === 'admin' ||
      (pb.authStore.record as any)?.isAdmin === true,
    )
    // Comentário agendado só aparece na listagem para o AUTOR (e admin) até a hora chegar.
    let visFilter = ''
    if (!isAdminUser) {
      visFilter = currentUserId
        ? ` && (scheduled_at = '' || scheduled_at <= @now || user = "${currentUserId}")`
        : ` && (scheduled_at = '' || scheduled_at <= @now)`
    }
    return await pb.collection('community_replies').getFullList<CommunityReply>({
      filter: `topic = "${topicId}"${visFilter}`,
      sort: 'created',
      expand: 'user',
    })
  } catch {
    return []
  }
}

/** Edita a própria resposta (conteúdo e, opcionalmente, a mídia). */
export async function updateReply(
  replyId: string,
  content: string,
  imageUrl?: string | null,
): Promise<CommunityReply> {
  const payload: Record<string, any> = { content }
  if (imageUrl !== undefined) payload.image_url = imageUrl

  return await pb.collection('community_replies').update<CommunityReply>(replyId, payload, {
    expand: 'user',
  })
}

export async function deleteReply(replyId: string): Promise<void> {
  await pb.collection('community_replies').delete(replyId)
}

export async function toggleTopicPin(topicId: string, currentPinned: boolean): Promise<boolean> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) throw new Error('Usuário não autenticado')

  const newPinned = !currentPinned
  await pb.collection('community_topics').update(topicId, {
    is_pinned: newPinned,
  })
  return newPinned
}

export async function createReply(
  topicId: string,
  content: string,
  imageUrl?: string | null,
  scheduledAt?: string | null,
  parentReplyId?: string | null,
): Promise<CommunityReply> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) throw new Error('Usuário não autenticado')

  const payload: Record<string, any> = {
    user: currentUserId,
    topic: topicId,
    content,
  }
  // Thread: resposta a outro comentário (parent_reply; reply_path é montado
  // server-side no hook community_replies_thread.js).
  if (parentReplyId) {
    payload.parent_reply = parentReplyId
  }
  if (imageUrl) {
    payload.image_url = imageUrl
  }
  if (scheduledAt) {
    payload.scheduled_at = scheduledAt
  }

  return await pb.collection('community_replies').create<CommunityReply>(payload, {
    expand: 'user',
  })
}

/**
 * Busca/filtro por AUTOR: combina com o filtro de categoria e com a busca por
 * título já existentes. Filtra pelo nome expandido do relation user.
 */
export async function getCommunityTopicsByAuthor(
  authorQuery: string,
  filter?: string,
  sort = '-created',
): Promise<CommunityTopic[]> {
  const q = authorQuery.trim()
  if (!q) return getCommunityTopics(filter, sort)
  try {
    const authorIds = await pb
      .collection('users')
      .getFullList<{ id: string }>({ filter: `name ~ "${q}"`, fields: 'id' })
    const ids = authorIds.map((u) => u.id)
    if (ids.length === 0) return []
    const authorFilter = `(${ids.map((id) => `user = "${id}"`).join(' || ')})`
    return getCommunityTopics(filter ? `${filter} && ${authorFilter}` : authorFilter, sort)
  } catch {
    return []
  }
}

// ---------- Follows (user_follows, migration 0192) -------------------------

/**
 * Segue um usuário: grava em user_follows (o lado do SEGUIDOR é o logado).
 * O hook community_follow_notify.js cria a notificação in-app + e-mail.
 * Retorna false se já seguia (índice único follower+following).
 */
export async function followUser(followingUserId: string): Promise<boolean> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) throw new Error('Usuário não autenticado')
  if (currentUserId === followingUserId) return false // auto-follow: ignora
  try {
    await pb.collection('user_follows').create({
      follower: currentUserId,
      following: followingUserId,
    })
    return true
  } catch {
    return false // já segue (conflito de índice único) ou falha de regra
  }
}

/** Deixa de seguir um usuário: apaga o registro em user_follows. */
export async function unfollowUser(followingUserId: string): Promise<void> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId) throw new Error('Usuário não autenticado')
  try {
    const existing = await pb
      .collection('user_follows')
      .getFirstListItem(`follower = "${currentUserId}" && following = "${followingUserId}"`)
    if (existing) {
      await pb.collection('user_follows').delete(existing.id)
    }
  } catch {
    // não seguia — nada a fazer
  }
}

/** O usuário logado já segue `targetUserId`? */
export async function isFollowingUser(targetUserId: string): Promise<boolean> {
  const currentUserId = pb.authStore.record?.id
  if (!currentUserId || currentUserId === targetUserId) return false
  try {
    await pb
      .collection('user_follows')
      .getFirstListItem(`follower = "${currentUserId}" && following = "${targetUserId}"`)
    return true
  } catch {
    return false
  }
}

export async function searchCommunityTopics(query: string): Promise<CommunityTopic[]> {
  try {
    const res = await pb.send('/backend/v1/community/search', {
      method: 'POST',
      body: JSON.stringify({ query }),
    })
    const items = res.items || []
    return items.map((item: any) => ({
      ...item,
      expand: item.expand || {},
      replies_count: item.replies_count || 0,
    }))
  } catch {
    // Fallback to title search if backend vector service fails
    return await getCommunityTopics(`title ~ "${query}" || content ~ "${query}"`)
  }
}
