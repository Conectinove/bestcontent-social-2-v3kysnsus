// Migration 0282 — alertas de novo conteúdo: seletor de rede no tópico,
// horário do resumo diário, redes de e-mail e modo diário/semanal.
//   1) community_topics.network (text, opcional): rede escolhida explicitamente
//      no formulário de publicação (Instagram, TikTok, ...). O hook de
//      notificação usa esta rede em notifications.network quando presente,
//      mantendo a inferência heurística como fallback.
//   2) users.notify_digest_hour (number, 0–23): hora do dia em que o usuário
//      quer receber o resumo por e-mail. Ausente = 11 (horário atual do cron).
//   3) users.notify_email_networks (json, array de strings): redes de que o
//      usuário quer receber E-MAIL (instantâneo e digest). Vazio/ausente =
//      todas as redes.
//   4) users.notify_digest_mode (text: 'daily' | 'weekly'): modo do resumo.
//      'weekly' envia um e-mail por semana (segunda-feira, na hora escolhida).
//      Vazio/ausente = 'daily'.
// Idempotente (guard por campo), down reversível. Objetos planos {name, type}.

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')

    if (!users.fields.getByName('notify_digest_hour')) {
      users.fields.add(
        new NumberField({ name: 'notify_digest_hour', min: 0, max: 23, onlyInt: true }),
      )
    }

    if (!users.fields.getByName('notify_email_networks')) {
      users.fields.add(new JSONField({ name: 'notify_email_networks', maxSize: 2000 }))
    }

    if (!users.fields.getByName('notify_digest_mode')) {
      users.fields.add(new TextField({ name: 'notify_digest_mode' }))
    }
    app.save(users)

    const topics = app.findCollectionByNameOrId('community_topics')
    if (!topics.fields.getByName('network')) {
      topics.fields.add(new TextField({ name: 'network' }))
      app.save(topics)
    }
  },
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    const hourField = users.fields.getByName('notify_digest_hour')
    if (hourField) users.fields.removeByName('notify_digest_hour')
    const networksField = users.fields.getByName('notify_email_networks')
    if (networksField) users.fields.removeByName('notify_email_networks')
    const modeField = users.fields.getByName('notify_digest_mode')
    if (modeField) users.fields.removeByName('notify_digest_mode')
    app.save(users)

    const topics = app.findCollectionByNameOrId('community_topics')
    const networkField = topics.fields.getByName('network')
    if (networkField) topics.fields.removeByName('network')
    app.save(topics)
  },
)
