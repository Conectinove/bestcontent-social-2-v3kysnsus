/// <reference path="../pb_data/types.d.ts" />
/**
 * Hook — Notificação de novo comentário em criação do Studio.
 *
 * Quando um comentário é criado em studio_creation_comments (migration 0186),
 * notifica o DONO da criação via notifications (tipo 'studio_comment', migration
 * 0130 — mesmo tipo usado pelo hook studio_edit_comments, que cobre
 * studio_edit_comments/posts; este cobre as criações da galeria).
 *
 * A coleção notifications tem createRule '@request.auth.id = user' — criação
 * cross-user pelo cliente é bloqueada, por isso a notificação é server-side.
 *
 * ATENÇÃO (limitação do JSVM — erro 'Hook scoping error' na v0.0.188):
 * callbacks de hook NÃO enxergam funções/const de nível superior — toda a
 * lógica vive inline dentro do corpo do callback.
 *
 * Regra: nunca notifica o próprio autor do comentário (auto-notificação).
 * O comentário tem a regra de leitura por dono da criação OU colaborador —
 * quem comenta sempre é um usuário autenticado distinto do dono na prática.
 */
onRecordAfterCreateSuccess((e) => {
  try {
    const creationId = String(e.record.getString('creation') || '')
    const authorId = String(e.record.getString('user') || '')
    if (!creationId || !authorId) {
      return e.next()
    }

    // Nome do autor: do expand se vier, senão do users.
    let authorName = ''
    try {
      const author = $app.findRecordById('users', authorId)
      authorName = author.getString('name')
    } catch (_) {
      authorName = ''
    }

    let ownerUserId = ''
    let creationTitle = ''
    try {
      const creation = $app.findRecordById('studio_creations', creationId)
      ownerUserId = String(creation.getString('user') || '')
      creationTitle = String(creation.getString('title') || '')
    } catch (_) {
      ownerUserId = ''
    }

    // Sem dono identificável, ou o comentário é do próprio dono: nada a fazer.
    if (!ownerUserId || ownerUserId === authorId) {
      return e.next()
    }

    const content = String(e.record.getString('content') || '').slice(0, 120)
    const notifCol = $app.findCollectionByNameOrId('notifications')
    const notif = new Record(notifCol)
    notif.set('user', ownerUserId)
    notif.set('type', 'studio_comment')
    notif.set('actor_name', authorName || 'Um colaborador')
    notif.set(
      'message',
      'novo comentário em "' +
        (creationTitle || 'sua criação') +
        '": ' +
        (content || '(sem texto)'),
    )
    notif.set('is_read', false)
    $app.save(notif)
  } catch (err) {
    $app.logger().error('studio_creation_comment_notify falhou: ' + String(err))
  }

  return e.next()
}, 'studio_creation_comments')
