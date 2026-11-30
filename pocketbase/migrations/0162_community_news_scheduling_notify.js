/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0162 — Comunidade: agendamento de notícias + notificação new_news.
 *
 * Padrões comprovados do projeto (0161/0130/0146/0148):
 *   - Campos novos com objetos planos { name, type };
 *   - Existência verificada por TRUTHY (loop nos fields), não getByName+catch;
 *   - notifications.type mutado IN-PLACE com values.push(...);
 *   - NENHUM try/catch engolindo erro — se falhar, o apply falha e aparece.
 * Idempotente: roda de novo sem efeito.
 */
migrate(
  (app) => {
    // 1. community_topics.scheduled_at (date, opcional) + news_notified (bool)
    const topics = app.findCollectionByNameOrId('community_topics')
    let hasScheduledAt = false
    let hasNewsNotified = false
    for (const f of topics.fields) {
      if (f.name === 'scheduled_at') hasScheduledAt = true
      if (f.name === 'news_notified') hasNewsNotified = true
    }
    if (!hasScheduledAt) topics.fields.add(new DateField({ name: 'scheduled_at' }))
    if (!hasNewsNotified) topics.fields.add(new BoolField({ name: 'news_notified' }))
    app.save(topics)

    // 2. notifications.type — novo valor 'new_news' (push in-place, padrão 0161)
    const notif = app.findCollectionByNameOrId('notifications')
    const typeField = notif.fields.getByName('type')
    if (!typeField) {
      throw new Error('0162: campo notifications.type não encontrado')
    }
    // NÃO comparar typeField.type === 'select' (.type não é string no JSVM)
    if (typeField.values.indexOf('new_news') === -1) {
      typeField.values.push('new_news')
      app.save(notif)
    }

    // 3. Curtidas/comentários: cada usuário grava só o próprio registro
    //    (curtida e comentário têm índice/coleção próprios desde a 0056).
    const likes = app.findCollectionByNameOrId('community_likes')
    likes.createRule = "@request.auth.id != '' && @request.body.user = @request.auth.id"
    likes.updateRule = null
    likes.deleteRule = 'user = @request.auth.id'
    app.save(likes)

    const replies = app.findCollectionByNameOrId('community_replies')
    replies.createRule = "@request.auth.id != '' && @request.body.user = @request.auth.id"
    replies.updateRule = 'user = @request.auth.id'
    replies.deleteRule = 'user = @request.auth.id'
    app.save(replies)
  },
  (app) => {
    // down: remove os campos e o valor do enum adicionados (best effort)
    const topics = app.findCollectionByNameOrId('community_topics')
    const keep = []
    for (const f of topics.fields) {
      if (f.name !== 'scheduled_at' && f.name !== 'news_notified') keep.push(f)
    }
    topics.fields.splice(0, topics.fields.length, ...keep)
    app.save(topics)

    const notif = app.findCollectionByNameOrId('notifications')
    const typeField = notif.fields.getByName('type')
    if (typeField) {
      const vals = typeField.values.filter((v) => v !== 'new_news')
      typeField.values.splice(0, typeField.values.length, ...vals)
      app.save(notif)
    }
  },
)
