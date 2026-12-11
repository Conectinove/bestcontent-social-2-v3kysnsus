// Migration 0281 — notificações de novo conteúdo: e-mail + digest diário + rede.
//   1) users.notify_email_digest (bool): quando true, o usuário NÃO recebe o
//      e-mail instantâneo de cada conteúdo novo (o aviso no app continua) —
//      em vez disso, recebe um resumo diário (cron do community_news_notify).
//      Ausente = false (e-mail instantâneo, comportamento atual).
//   2) users.notify_digest_last_sent (date): marca o último digest enviado,
//      para o cron diário não reenviar em reexecução.
//   3) notifications.network (text, opcional): rede social de origem do
//      conteúdo que gerou a notificação (preenchida na criação do new_news,
//      inferida do título/descrição do tópico) — permite o filtro por rede
//      na central de notificações, client-side.
// Idempotente (guard por campo), down reversível. Objetos planos {name, type}.

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')

    const digestField = users.fields.getByName('notify_email_digest')
    if (!digestField) {
      users.fields.add(new BoolField({ name: 'notify_email_digest' }))
    }

    const lastSentField = users.fields.getByName('notify_digest_last_sent')
    if (!lastSentField) {
      users.fields.add(new DateField({ name: 'notify_digest_last_sent' }))
    }
    app.save(users)

    const notifications = app.findCollectionByNameOrId('notifications')
    const networkField = notifications.fields.getByName('network')
    if (!networkField) {
      notifications.fields.add(
        new TextField({
          name: 'network',
        }),
      )
      app.save(notifications)
    }
  },
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    const digestField = users.fields.getByName('notify_email_digest')
    if (digestField) users.fields.removeByName('notify_email_digest')
    const lastSentField = users.fields.getByName('notify_digest_last_sent')
    if (lastSentField) users.fields.removeByName('notify_digest_last_sent')
    app.save(users)

    const notifications = app.findCollectionByNameOrId('notifications')
    const networkField = notifications.fields.getByName('network')
    if (networkField) notifications.fields.removeByName('network')
    app.save(notifications)
  },
)
