// 0164 — Agendamento de comentários + endurecimento das regras de community_topics.
//
// 1) community_replies.scheduled_at (date, opcional): comentário agendado só
//    aparece na notícia a partir da data/hora (leitura filtrada + cron 0162).
// 2) community_topics: create/update/delete SOMENTE admin (a UI de notícias já é
//    toda admin; leitura continua como está). Regra idempotente: reaproveita a
//    lista de regras de leitura que já existe e substitui só as de escrita.
//
// Padrões da casa: objetos planos {name, type}, record.id, sem try/catch que
// engula erro — deixar falhar para o apply reportar.

migrate(
  (app) => {
    // ---------- 1) scheduled_at em community_replies ----------
    const replies = app.findCollectionByNameOrId('community_replies')
    const hasScheduled = (replies.fields || []).some((f) => f.name === 'scheduled_at')
    if (!hasScheduled) {
      replies.fields.add(new Field({ name: 'scheduled_at', type: 'date' }))
      replies.save()
    }

    // ---------- 2) Regras admin-only de escrita em community_topics ----------
    const topics = app.findCollectionByNameOrId('community_topics')
    const adminOnly = '@request.auth.id != "" && @request.auth.role = "admin"'
    // Regras de leitura existentes são preservadas; só escrita muda.
    const listRule = topics.listRule
    const viewRule = topics.viewRule

    topics.createRule = adminOnly
    topics.updateRule = adminOnly
    topics.deleteRule = adminOnly
    topics.listRule = listRule
    topics.viewRule = viewRule
    topics.save()
  },
  (app) => {
    // Reversão: devolve as regras de escrita para autenticados e remove o campo.
    const topics = app.findCollectionByNameOrId('community_topics')
    const authed = '@request.auth.id != ""'
    topics.createRule = authed
    topics.updateRule = authed
    topics.deleteRule = authed
    topics.save()

    const replies = app.findCollectionByNameOrId('community_replies')
    const field = (replies.fields || []).find((f) => f.name === 'scheduled_at')
    if (field) {
      replies.fields.removeByName('scheduled_at')
      replies.save()
    }
  },
)
