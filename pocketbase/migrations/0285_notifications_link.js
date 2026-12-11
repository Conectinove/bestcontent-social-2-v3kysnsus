/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0285 — campo `link` (text, opcional) na coleção notifications.
 *
 * Hoje o roteamento do sino é feito só pelo campo `type` (ex. course_completed
 * leva a /app/meus-cursos). Com `link`, os hooks gravam o destino direto
 * (ex. /app/cursos/:slug) e o cliente navega por ele quando presente,
 * mantendo o roteamento por type como fallback para notificações antigas.
 *
 * Idempotente: só cria o campo quando ausente (padrão getByName da 0283).
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('notifications')

    let hasLink = true
    try {
      col.fields.getByName('link')
    } catch (_) {
      hasLink = false
    }
    if (!hasLink) {
      col.fields.add(new TextField({ name: 'link', required: false, max: 1000 }))
      app.save(col)
    }
  },
  (app) => {
    // Down: não remove o campo — notificações reais podem ter link gravado.
  },
)
