// 0164 — Agendamento de comentários + endurecimento das regras de community_topics.
//
// 1) community_replies.scheduled_at (date, opcional): comentário agendado só
//    aparece na notícia a partir da data/hora (leitura filtrada + cron 0162).
// 2) community_replies: rule de LIST/VIEW — comentário com agendamento futuro
//    invisível para outros usuários (só autor e admin veem antes da hora).
// 3) community_topics: create/update/delete SOMENTE admin (a UI de notícias já é
//    toda admin; leitura continua como está). Fecha a pendência de segurança:
//    escrita de notícia por qualquer autenticado via API direta.
//
// Padrões da casa (0162/0161/0128): objetos planos, record.id, sem
// record.save() — sempre $app.save(record) / app.save(collection). Idempotente.

migrate(
  (app) => {
    // ---------- 1) scheduled_at em community_replies ----------
    const replies = app.findCollectionByNameOrId('community_replies')
    let hasScheduled = false
    for (const f of replies.fields) {
      if (f.name === 'scheduled_at') hasScheduled = true
    }
    if (!hasScheduled) {
      replies.fields.add(new DateField({ name: 'scheduled_at' }))
    }
    // ---------- 2) rule de LIST/VIEW: agendado invisível até a hora ----------
    const scheduledVisibility =
      'scheduled_at = "" || scheduled_at <= @now || user = @request.auth.id || @request.auth.role = "admin"'
    replies.listRule = scheduledVisibility
    replies.viewRule = scheduledVisibility
    app.save(replies)

    // ---------- 3) Regras admin-only de escrita em community_topics ----------
    const topics = app.findCollectionByNameOrId('community_topics')
    const adminOnly = '@request.auth.id != "" && @request.auth.role = "admin"'
    topics.createRule = adminOnly
    topics.updateRule = adminOnly
    topics.deleteRule = adminOnly
    app.save(topics)
  },
  (app) => {
    // Reversão: devolve as regras de escrita para autenticados e remove o campo.
    const topics = app.findCollectionByNameOrId('community_topics')
    const authed = '@request.auth.id != ""'
    topics.createRule = authed
    topics.updateRule = authed
    topics.deleteRule = authed
    app.save(topics)

    const replies = app.findCollectionByNameOrId('community_replies')
    replies.listRule = null
    replies.viewRule = null
    const keep = []
    for (const f of replies.fields) {
      if (f.name !== 'scheduled_at') keep.push(f)
    }
    replies.fields.splice(0, replies.fields.length, ...keep)
    app.save(replies)
  },
)
