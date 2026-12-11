import pb from '@/lib/pocketbase/client'

// ============================================================
// Notificações persistidas do fluxo de aprovação (migration 0073).
// Coleção `notifications`: user (relation), type (select:
// review_assigned | change_requested | approval_flow), post (relation
// opcional), message, actor_name, is_read.
// Sempre tolerante a falhas: nenhuma função deve quebrar o header.
// ============================================================

export type AppNotificationType = 'review_assigned' | 'change_requested' | 'approval_flow'

export interface AppNotification {
  id: string
  user?: string
  type?: AppNotificationType | string
  post?: string
  title?: string
  message?: string
  actor_name?: string
  is_read?: boolean
  network?: string
  link?: string
  created?: string
  updated?: string
  expand?: {
    post?: { id: string; caption?: string; content?: string; platform?: string }
  }
}

export interface CreateNotificationInput {
  user: string
  type?: AppNotificationType | string
  post?: string
  message: string
  actor_name?: string
}

const COLLECTION = 'notifications'

export async function createNotification(
  input: CreateNotificationInput,
): Promise<AppNotification | null> {
  if (!input.user || !input.message) return null
  try {
    const payload: Record<string, unknown> = {
      user: input.user,
      type: input.type || 'approval_flow',
      message: (input.message || '').slice(0, 600),
      actor_name: (input.actor_name || 'Equipe').slice(0, 120),
      is_read: false,
    }
    // Relation só quando há id de post válido — relação vazia quebra o create.
    if (input.post) payload.post = input.post
    const record = await pb.collection(COLLECTION).create(payload)
    return record as unknown as AppNotification
  } catch (err) {
    console.warn('Falha ao criar notificação:', err)
    return null
  }
}

/** Lista as notificações do usuário, mais recentes primeiro. */
export async function getMyNotifications(userId?: string, limit = 30): Promise<AppNotification[]> {
  if (!userId) return []
  try {
    const records = await pb.collection(COLLECTION).getList(1, limit, {
      filter: `user = "${userId}"`,
      sort: '-created',
      expand: 'post',
      requestKey: null,
    })
    return (records?.items || []) as unknown as AppNotification[]
  } catch (err) {
    console.warn('Falha ao listar notificações:', err)
    return []
  }
}

/** Lista paginada (com filtro opcional de não lidas) para a página /app/notificacoes. */
export async function getMyNotificationsPaged(
  userId?: string,
  page = 1,
  perPage = 20,
  onlyUnread = false,
): Promise<{ items: AppNotification[]; totalItems: number }> {
  if (!userId) return { items: [], totalItems: 0 }
  try {
    const filter = onlyUnread ? `user = "${userId}" && is_read = false` : `user = "${userId}"`
    const records = await pb.collection(COLLECTION).getList(page, perPage, {
      filter,
      sort: '-created',
      expand: 'post',
      requestKey: null,
    })
    return {
      items: (records?.items || []) as unknown as AppNotification[],
      totalItems: records?.totalItems || 0,
    }
  } catch (err) {
    console.warn('Falha ao listar notificações (paginado):', err)
    return { items: [], totalItems: 0 }
  }
}

export async function getUnreadNotificationsCount(userId?: string): Promise<number> {
  if (!userId) return 0
  try {
    const res = await pb.collection(COLLECTION).getList(1, 1, {
      filter: `user = "${userId}" && is_read = false`,
      requestKey: null,
    })
    return res?.totalItems || 0
  } catch {
    return 0
  }
}

export async function markNotificationRead(id: string): Promise<boolean> {
  if (!id) return false
  try {
    await pb.collection(COLLECTION).update(id, { is_read: true })
    return true
  } catch (err) {
    console.warn('Falha ao marcar notificação como lida:', err)
    return false
  }
}

export async function markAllNotificationsRead(userId?: string): Promise<boolean> {
  if (!userId) return false
  try {
    const unread = await getMyNotifications(userId, 60)
    const pendentes = (unread || []).filter((n) => !n.is_read)
    await Promise.all(
      pendentes.map((n) => pb.collection(COLLECTION).update(n.id, { is_read: true })),
    )
    return true
  } catch (err) {
    console.warn('Falha ao marcar todas as notificações como lidas:', err)
    return false
  }
}

/** Rótulo da rede guardada em notifications.network (migration 0281). */
export function notificationNetworkLabel(network?: string): string {
  switch (network) {
    case 'instagram':
      return 'Instagram'
    case 'tiktok':
      return 'TikTok'
    case 'facebook':
      return 'Facebook'
    case 'linkedin':
      return 'LinkedIn'
    case 'x':
      return 'X / Twitter'
    case 'whatsapp':
      return 'WhatsApp'
    case 'youtube':
      return 'YouTube'
    case 'threads':
      return 'Threads'
    case 'pinterest':
      return 'Pinterest'
    default:
      return ''
  }
}

/** Rótulo amigável do tipo de notificação (padrão da casa, pt-BR). */
export function notificationTypeLabel(type?: string): string {
  switch (type) {
    case 'review_assigned':
      return 'Revisor atribuído'
    case 'change_requested':
      return 'Mudança solicitada'
    case 'page_published':
      return 'Página publicada'
    case 'approval_flow':
      return 'Fluxo de aprovação'
    case 'studio_comment':
      return 'Novo comentário'
    case 'module_access':
      return 'Acesso a módulo'
    case 'module_change':
      return 'Alteração de módulo'
    case 'plan_change':
      return 'Alteração de plano'
    case 'plan_applied':
      return 'Plano aplicado'
    case 'permission_change':
      return 'Alteração de permissão'
    case 'new_lesson':
      return 'Nova aula'
    case 'new_news':
      return 'Nova notícia'
    case 'new_course':
      return 'Novo curso'
    case 'course_certificate':
      return 'Certificado emitido'
    case 'course_completed':
      return 'Curso concluído'
    case 'new_follower':
      return 'Novo seguidor'
    default:
      return 'Aviso'
  }
}
